import {
  ForbiddenException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import {
  AuthEventType,
  SignInMethod,
  UserRole,
} from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';
import type { RequestContext } from '../request-context.js';
import { EventService } from './event.service.js';

const TOKEN_PURPOSE = 'reactivate-account';
const TOKEN_LIFETIME_MS = 15 * 60 * 1000;

type ReactivationToken = {
  sub: string;
  purpose: string;
  signInMethod: SignInMethod;
};

@Injectable()
export class AccountStatusService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly userService: UserService,
    private readonly eventService: EventService,
  ) {}

  async deactivate(
    userId: string,
    currentPassword: string,
    context: RequestContext,
  ) {
    const { role } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (role !== UserRole.USER) {
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        code: 'STAFF_ACCOUNT',
        message: 'Staff accounts can only be deactivated by an admin.',
      });
    }

    await this.userService.assertPassword(userId, currentPassword);

    await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { isActive: false, deactivatedAt: new Date() },
      }),
      this.prisma.session.deleteMany({ where: { userId } }),
    ]);
    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.ACCOUNT_DISABLED,
      context.ipAddress,
      context.userAgent,
      { by: userId },
    );
  }

  createReactivationToken(userId: string, signInMethod: SignInMethod) {
    return {
      token: this.jwtService.sign(
        {
          sub: userId,
          purpose: TOKEN_PURPOSE,
          signInMethod,
        } satisfies ReactivationToken,
        { expiresIn: TOKEN_LIFETIME_MS / 1000 },
      ),
      expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
    };
  }

  async getDeactivatedUser(token: string | undefined) {
    const payload = await this.jwtService
      .verifyAsync<ReactivationToken>(token ?? '')
      .catch(() => null);
    if (payload?.purpose !== TOKEN_PURPOSE) throw this.signInAgain();

    const user = await this.prisma.user.findFirst({
      where: {
        id: payload.sub,
        isActive: false,
        isLocked: false,
        deactivatedAt: { not: null },
        deletedAt: null,
      },
    });
    if (!user) throw this.signInAgain();

    return {
      id: user.id,
      displayName: user.displayName,
      signInMethod: payload.signInMethod,
    };
  }

  async reactivate(token: string | undefined, context: RequestContext) {
    const { id, signInMethod } = await this.getDeactivatedUser(token);

    const { count } = await this.prisma.user.updateMany({
      where: { id, isActive: false, deactivatedAt: { not: null } },
      data: { isActive: true, deactivatedAt: null },
    });
    if (count === 0) throw this.signInAgain();

    await this.eventService.createAuthEvent(
      id,
      AuthEventType.ACCOUNT_ENABLED,
      context.ipAddress,
      context.userAgent,
      { by: id },
    );

    return { id, signInMethod };
  }

  private signInAgain() {
    return new UnauthorizedException({
      statusCode: HttpStatus.UNAUTHORIZED,
      code: 'REACTIVATION_EXPIRED',
      message: 'Sign in again to reactivate your account',
    });
  }
}
