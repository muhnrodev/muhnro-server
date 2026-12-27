import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { compare } from 'bcrypt';
import { CreateUserDto } from '../user/dto/create-user.dto.js';
import { UserService } from '../user/user.service.js';
import {
  AuthEventType,
  SignInMethod,
  UserRole,
} from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { EventService } from './services/event.service.js';
import { SessionService } from './services/session.service.js';
import type { RequestContext } from './request-context.js';

const MAX_FAILED_LOGINS = 10;
const FAILED_LOGIN_WINDOW_MS = 60 * 60 * 1000;

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    private readonly userService: UserService,
    private readonly prisma: PrismaService,
    private readonly sessionService: SessionService,
    private readonly eventService: EventService,
  ) {}

  private assertCanSignIn(user: {
    id: string;
    isActive: boolean;
    isLocked: boolean;
    deletedAt: Date | null;
  }) {
    if (user.deletedAt || !user.isActive) {
      this.logger.warn(`Login attempt on deactivated account: ${user.id}`);
      throw new UnauthorizedException({
        statusCode: 401,
        code: 'ACCOUNT_DEACTIVATED',
        message: 'This account has been deactivated',
      });
    }

    if (user.isLocked) {
      this.logger.warn(`Login attempt on locked account: ${user.id}`);
      throw this.accountLocked();
    }
  }

  private accountLocked() {
    return new UnauthorizedException({
      statusCode: 401,
      code: 'ACCOUNT_LOCKED',
      message: 'This account is locked',
    });
  }

  async assertNotLocked(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      select: { isLocked: true },
    });
    if (!user) throw this.invalidCredentials();
    if (user.isLocked) throw this.accountLocked();
  }

  async recordFailedLogin(
    userId: string,
    eventType: AuthEventType,
    context: RequestContext,
  ) {
    await this.eventService.createAuthEvent(
      userId,
      eventType,
      context.ipAddress,
      context.userAgent,
    );

    const windowStart = new Date(Date.now() - FAILED_LOGIN_WINDOW_MS);
    const lastReset = await this.prisma.authEvent.findFirst({
      where: {
        userId,
        occurredAt: { gt: windowStart },
        eventType: {
          in: [
            AuthEventType.LOGIN_SUCCESS,
            AuthEventType.PASSWORD_RESET_COMPLETED,
            AuthEventType.ACCOUNT_UNLOCKED,
          ],
        },
      },
      orderBy: { occurredAt: 'desc' },
    });
    const failedLogins = await this.prisma.authEvent.count({
      where: {
        userId,
        eventType: {
          in: [AuthEventType.LOGIN_FAILED, AuthEventType.LOGIN_2FA_FAILED],
        },
        occurredAt: { gt: lastReset?.occurredAt ?? windowStart },
      },
    });
    if (failedLogins < MAX_FAILED_LOGINS) return;

    const { count } = await this.prisma.user.updateMany({
      where: { id: userId, isLocked: false },
      data: { isLocked: true },
    });
    if (count > 0) {
      await this.eventService.createAuthEvent(
        userId,
        AuthEventType.ACCOUNT_LOCKED,
        context.ipAddress,
        context.userAgent,
      );
    }

    throw this.accountLocked();
  }

  canReactivate(user: {
    isActive: boolean;
    isLocked: boolean;
    deactivatedAt: Date | null;
    deletedAt: Date | null;
  }) {
    return (
      !user.isActive &&
      !user.isLocked &&
      !user.deletedAt &&
      Boolean(user.deactivatedAt)
    );
  }

  private invalidCredentials() {
    return new UnauthorizedException({
      statusCode: 401,
      code: 'INVALID_CREDENTIALS',
      message: 'Invalid credentials',
    });
  }

  async validateUser(email: string, password: string, context: RequestContext) {
    const user = await this.userService.findByEmail(email);
    if (!user) throw this.invalidCredentials();

    const credential = await this.userService.getUserCredentials(user.id);
    if (!credential) throw this.invalidCredentials();
    if (user.isLocked) throw this.accountLocked();

    if (!(await compare(password, credential.passwordHash))) {
      this.logger.warn(`Invalid password for userId: ${user.id}`);
      await this.recordFailedLogin(
        user.id,
        AuthEventType.LOGIN_FAILED,
        context,
      );
      throw this.invalidCredentials();
    }

    if (!this.canReactivate(user)) this.assertCanSignIn(user);

    return {
      id: user.id,
      role: user.role,
      email: user.email,
      username: user.username,
    };
  }

  async login(
    userId: string,
    signInMethod: SignInMethod,
    context: RequestContext,
  ) {
    const user = await this.userService.getUserById(userId);
    if (!user) throw this.invalidCredentials();
    this.assertCanSignIn(user);

    const session = await this.sessionService.createLoginSession(
      userId,
      user.role,
      signInMethod,
      context,
    );

    await this.prisma.user.update({
      where: { id: userId },
      data: { lastLoginAt: new Date() },
    });

    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.LOGIN_SUCCESS,
      context.ipAddress,
      context.userAgent,
      { signInMethod },
    );

    return { id: userId, user, ...session };
  }

  async logout(userId: string, sessionId: string, context: RequestContext) {
    await this.prisma.session.deleteMany({
      where: { id: sessionId, userId },
    });
    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.LOGOUT,
      context.ipAddress,
      context.userAgent,
    );
  }

  async refreshToken(
    sessionId: string,
    refreshToken: string,
    context: RequestContext,
  ) {
    const { userId, accessToken, expiresAt } =
      await this.sessionService.refreshAccessToken(sessionId, refreshToken);

    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.TOKEN_REFRESHED,
      context.ipAddress,
      context.userAgent,
    );

    return { accessToken, expiresAt };
  }

  async validateGoogleUser(googleUser: CreateUserDto) {
    let user = await this.userService.findByEmail(googleUser.email);

    if (!user) {
      await this.userService.createUser(googleUser);
      user = await this.userService.findByEmail(googleUser.email);
    }
    if (!user || user.emailVerifiedAt) return user;

    const userId = user.id;
    const [verifiedUser] = await this.prisma.$transaction([
      this.prisma.user.update({
        where: { id: userId },
        data: { emailVerifiedAt: new Date() },
      }),
      ...(user.role === UserRole.USER
        ? [
            this.prisma.userCredential.deleteMany({ where: { userId } }),
            this.prisma.session.deleteMany({ where: { userId } }),
          ]
        : []),
    ]);

    return verifiedUser;
  }
}
