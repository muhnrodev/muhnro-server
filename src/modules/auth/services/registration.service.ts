import {
  ConflictException,
  HttpException,
  HttpStatus,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { randomBytes } from 'node:crypto';
import { AuthEventType, UserRole } from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';
import type { RegisterDto } from '../dto/registration.dto.js';
import type { RequestContext } from '../request-context.js';
import { EmailCodeService } from './email-code.service.js';
import { EventService } from './event.service.js';

const TOKEN_PURPOSE = 'verify-email';
const TOKEN_LIFETIME_MS = 60 * 60 * 1000;

type VerificationToken = {
  sub: string;
  purpose: string;
  passwordVersion: number;
};

@Injectable()
export class RegistrationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly userService: UserService,
    private readonly emailCodeService: EmailCodeService,
    private readonly eventService: EventService,
  ) {}

  async register({ email, password }: RegisterDto, context: RequestContext) {
    const existing = await this.userService.findByEmail(email);
    const isUnfinished =
      existing?.role === UserRole.USER &&
      existing.isActive &&
      !existing.isLocked &&
      !existing.deletedAt &&
      !existing.emailVerifiedAt &&
      !existing.lastLoginAt;

    if (existing && !isUnfinished) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'EMAIL_IN_USE',
        message: 'An account already uses this e-mail',
      });
    }

    const passwordHash = await this.userService.hashPassword(password);

    if (existing) {
      await this.prisma.userCredential.upsert({
        where: { userId: existing.id },
        update: {
          passwordHash,
          passwordAlgo: 'bcrypt',
          passwordUpdatedAt: new Date(),
          passwordVersion: { increment: 1 },
        },
        create: { userId: existing.id, passwordHash, passwordAlgo: 'bcrypt' },
      });
      return this.startVerification(existing.id, context);
    }

    const user = await this.prisma.user.create({
      data: {
        email,
        username: `user_${randomBytes(6).toString('hex')}`,
        displayName: 'Muhnro user',
        credential: { create: { passwordHash, passwordAlgo: 'bcrypt' } },
      },
    });
    await this.eventService.createAuthEvent(
      user.id,
      AuthEventType.ACCOUNT_CREATED,
      context.ipAddress,
      context.userAgent,
    );

    return this.startVerification(user.id, context);
  }

  async startVerification(userId: string, context: RequestContext) {
    const { email, credential } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        email: true,
        credential: { select: { passwordVersion: true } },
      },
    });

    try {
      await this.sendCode(userId, email, context);
    } catch (error) {
      const alreadySent =
        error instanceof HttpException &&
        error.getStatus() === Number(HttpStatus.TOO_MANY_REQUESTS);
      if (!alreadySent) throw error;
    }

    return {
      email,
      token: this.jwtService.sign(
        {
          sub: userId,
          purpose: TOKEN_PURPOSE,
          passwordVersion: credential?.passwordVersion ?? 0,
        } satisfies VerificationToken,
        { expiresIn: TOKEN_LIFETIME_MS / 1000 },
      ),
      expiresAt: new Date(Date.now() + TOKEN_LIFETIME_MS),
    };
  }

  async resendCode(token: string | undefined, context: RequestContext) {
    const user = await this.getPendingUser(token);
    await this.sendCode(user.id, user.email, context);
  }

  async verify(
    token: string | undefined,
    code: string,
    context: RequestContext,
  ) {
    const user = await this.getPendingUser(token);
    const { email } = await this.emailCodeService.verify(user.id, code);

    const { count } = await this.prisma.user.updateMany({
      where: { id: user.id, email },
      data: { emailVerifiedAt: new Date() },
    });
    if (count === 0) throw this.startAgain();

    await this.eventService.createAuthEvent(
      user.id,
      AuthEventType.EMAIL_VERIFIED,
      context.ipAddress,
      context.userAgent,
    );

    return user.id;
  }

  private async sendCode(
    userId: string,
    email: string,
    context: RequestContext,
  ) {
    await this.emailCodeService.send(userId, email);
    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.EMAIL_VERIFICATION_SENT,
      context.ipAddress,
      context.userAgent,
    );
  }

  private async getPendingUser(token: string | undefined) {
    const payload = await this.jwtService
      .verifyAsync<VerificationToken>(token ?? '')
      .catch(() => null);
    if (payload?.purpose !== TOKEN_PURPOSE) throw this.startAgain();

    const user = await this.prisma.user.findUnique({
      where: { id: payload.sub },
      include: { credential: { select: { passwordVersion: true } } },
    });

    if (
      !user ||
      user.emailVerifiedAt ||
      (user.credential?.passwordVersion ?? 0) !== payload.passwordVersion
    ) {
      throw this.startAgain();
    }

    return user;
  }

  private startAgain() {
    return new UnauthorizedException({
      statusCode: HttpStatus.UNAUTHORIZED,
      code: 'VERIFICATION_EXPIRED',
      message: 'Sign in again to verify your e-mail',
    });
  }
}
