import { Injectable, Logger, UnauthorizedException } from '@nestjs/common';
import { compare } from 'bcrypt';
import { CreateUserDto } from '../user/dto/create-user.dto.js';
import { UserService } from '../user/user.service.js';
import { AuthEventType, SignInMethod } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { EventService } from './services/event.service.js';
import { SessionService } from './services/session.service.js';
import type { RequestContext } from './request-context.js';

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
      throw new UnauthorizedException({
        statusCode: 401,
        code: 'ACCOUNT_LOCKED',
        message: 'This account is locked',
      });
    }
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

    if (!(await compare(password, credential.passwordHash))) {
      this.logger.warn(`Invalid password for userId: ${user.id}`);
      await this.eventService.createAuthEvent(
        user.id,
        AuthEventType.LOGIN_FAILED,
        context.ipAddress,
        context.userAgent,
      );
      throw this.invalidCredentials();
    }

    this.assertCanSignIn(user);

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
    const existing = await this.userService.findByEmail(googleUser.email);
    if (existing) return existing;

    await this.userService.createUser(googleUser);
    return this.userService.findByEmail(googleUser.email);
  }
}
