import {
  BadRequestException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { AuthenticationResponseJSON } from '@simplewebauthn/server';
import {
  AuthEventType,
  SignInMethod,
  UserRole,
} from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { AuthService } from '../auth.service.js';
import type { RequestContext } from '../request-context.js';
import { AccountStatusService } from './account-status.service.js';
import { EventService } from './event.service.js';
import { PasskeyService } from './passkey.service.js';
import { RegistrationService } from './registration.service.js';
import { TwoFactorService } from './two-factor.service.js';

const CODE_PURPOSE = 'two-factor';
const CODE_LIFETIME_MS = 10 * 60 * 1000;
const TRUST_PURPOSE = 'trusted-device';
const TRUST_LIFETIME_MS = 30 * 24 * 60 * 60 * 1000;

type CodeToken = {
  sub: string;
  purpose: string;
  signInMethod: SignInMethod;
  passwordVersion: number;
};

type TrustToken = {
  sub: string;
  purpose: string;
  passwordVersion: number;
  enabledAt: number;
};

type CookieToken = { token: string; expiresAt: Date };

export type SignInResult =
  | ({ next: 'TWO_FACTOR' } & CookieToken)
  | ({ next: 'REACTIVATE' } & CookieToken)
  | ({ next: 'VERIFY_EMAIL'; email: string } & CookieToken)
  | {
      next: 'DONE';
      session: Awaited<ReturnType<AuthService['login']>>;
    };

@Injectable()
export class SignInService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly authService: AuthService,
    private readonly twoFactorService: TwoFactorService,
    private readonly accountStatusService: AccountStatusService,
    private readonly registrationService: RegistrationService,
    private readonly eventService: EventService,
    private readonly passkeyService: PasskeyService,
  ) {}

  async start(
    userId: string,
    signInMethod: SignInMethod,
    trustedToken: string | undefined,
    context: RequestContext,
  ): Promise<SignInResult> {
    const { enabledAt } = await this.twoFactorService.getStatus(userId);
    if (
      !enabledAt ||
      (await this.isTrustedDevice(userId, enabledAt, trustedToken))
    ) {
      return this.finish(userId, signInMethod, context);
    }

    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.LOGIN_2FA_REQUIRED,
      context.ipAddress,
      context.userAgent,
    );

    return {
      next: 'TWO_FACTOR',
      ...this.signToken(
        {
          sub: userId,
          purpose: CODE_PURPOSE,
          signInMethod,
          passwordVersion: await this.getPasswordVersion(userId),
        } satisfies CodeToken,
        CODE_LIFETIME_MS,
      ),
    };
  }

  async finishWithCode(
    token: string | undefined,
    code: string,
    trustDevice: boolean,
    context: RequestContext,
  ) {
    const { userId, signInMethod } = await this.readCodeToken(token);

    if (!(await this.twoFactorService.useCode(userId, code))) {
      await this.failCode(userId, context);
    }
    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.LOGIN_2FA_SUCCESS,
      context.ipAddress,
      context.userAgent,
    );

    return {
      result: await this.finish(userId, signInMethod, context),
      trustedDevice: trustDevice
        ? await this.createTrustToken(userId)
        : undefined,
    };
  }

  async finishWithRecoveryCode(
    token: string | undefined,
    code: string,
    context: RequestContext,
  ) {
    const { userId, signInMethod } = await this.readCodeToken(token);

    if (!(await this.twoFactorService.useRecoveryCode(userId, code))) {
      await this.failCode(userId, context);
    }
    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.RECOVERY_CODE_USED,
      context.ipAddress,
      context.userAgent,
    );

    return this.finish(userId, signInMethod, context);
  }

  async finishWithPasskey(
    token: string | undefined,
    credential: AuthenticationResponseJSON,
    context: RequestContext,
  ) {
    const userId = await this.passkeyService.verifySignIn(
      token,
      credential,
      context,
    );
    return this.finish(userId, SignInMethod.PASSKEY, context);
  }

  private async finish(
    userId: string,
    signInMethod: SignInMethod,
    context: RequestContext,
  ): Promise<SignInResult> {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });

    if (this.authService.canReactivate(user)) {
      return {
        next: 'REACTIVATE',
        ...this.accountStatusService.createReactivationToken(
          userId,
          signInMethod,
        ),
      };
    }

    if (user.role === UserRole.USER && !user.emailVerifiedAt) {
      return {
        next: 'VERIFY_EMAIL',
        ...(await this.registrationService.startVerification(userId, context)),
      };
    }

    return {
      next: 'DONE',
      session: await this.authService.login(userId, signInMethod, context),
    };
  }

  private async failCode(userId: string, context: RequestContext) {
    await this.authService.recordFailedLogin(
      userId,
      AuthEventType.LOGIN_2FA_FAILED,
      context,
    );
    throw new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'INVALID_CODE',
      message: "That code isn't right. Try again",
    });
  }

  private async readCodeToken(token: string | undefined) {
    const payload = await this.jwtService
      .verifyAsync<CodeToken>(token ?? '')
      .catch(() => null);

    if (
      payload?.purpose !== CODE_PURPOSE ||
      payload.passwordVersion !== (await this.getPasswordVersion(payload.sub))
    ) {
      throw new UnauthorizedException({
        statusCode: HttpStatus.UNAUTHORIZED,
        code: 'SIGN_IN_EXPIRED',
        message: 'That took too long. Sign in again',
      });
    }

    await this.authService.assertNotLocked(payload.sub);

    return { userId: payload.sub, signInMethod: payload.signInMethod };
  }

  private async isTrustedDevice(
    userId: string,
    enabledAt: Date,
    token: string | undefined,
  ) {
    const payload = await this.jwtService
      .verifyAsync<TrustToken>(token ?? '')
      .catch(() => null);

    return (
      payload?.purpose === TRUST_PURPOSE &&
      payload.sub === userId &&
      payload.enabledAt === enabledAt.getTime() &&
      payload.passwordVersion === (await this.getPasswordVersion(userId))
    );
  }

  private async createTrustToken(userId: string) {
    const { enabledAt } = await this.twoFactorService.getStatus(userId);

    return this.signToken(
      {
        sub: userId,
        purpose: TRUST_PURPOSE,
        passwordVersion: await this.getPasswordVersion(userId),
        enabledAt: enabledAt?.getTime() ?? 0,
      } satisfies TrustToken,
      TRUST_LIFETIME_MS,
    );
  }

  private async getPasswordVersion(userId: string) {
    const credential = await this.prisma.userCredential.findUnique({
      where: { userId },
      select: { passwordVersion: true },
    });
    return credential?.passwordVersion ?? 0;
  }

  private signToken(payload: CodeToken | TrustToken, lifetimeMs: number) {
    return {
      token: this.jwtService.sign(payload, { expiresIn: lifetimeMs / 1000 }),
      expiresAt: new Date(Date.now() + lifetimeMs),
    };
  }
}
