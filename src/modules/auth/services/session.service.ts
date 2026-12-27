import {
  BadRequestException,
  Inject,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import type { ConfigType } from '@nestjs/config';
import { createHash, randomUUID, timingSafeEqual } from 'node:crypto';
import { PrismaService } from '../../../prisma/prisma.service.js';
import {
  AuthEventType,
  SignInMethod,
  UserRole,
} from '../../../generated/prisma/enums.js';
import refreshJwtConfig from '../config/refresh-jwt.config.js';
import { describeDevice, type RequestContext } from '../request-context.js';

const RECENT_LOGINS_LIMIT = 20;

type SessionRecord = {
  id: string;
  createdAt: Date;
  lastActiveAt: Date;
  ipAddress: string | null;
  userAgent: string | null;
  signInMethod: SignInMethod | null;
};

@Injectable()
export class SessionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    @Inject(refreshJwtConfig.KEY)
    private readonly refreshTokenConfig: ConfigType<typeof refreshJwtConfig>,
  ) {}

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private shape(session: SessionRecord, currentSessionId: string) {
    return {
      id: session.id,
      device: describeDevice(session.userAgent),
      ipAddress: session.ipAddress,
      signInMethod: session.signInMethod,
      signedInAt: session.createdAt,
      lastActiveAt: session.lastActiveAt,
      isCurrent: session.id === currentSessionId,
    };
  }

  async createLoginSession(
    userId: string,
    role: UserRole,
    signInMethod: SignInMethod,
    context: RequestContext,
  ) {
    const sessionId = randomUUID();
    const payload = { sub: userId, role, sessionId };

    const accessToken = this.jwtService.sign(payload);
    const refreshToken = this.jwtService.sign(payload, this.refreshTokenConfig);
    const { exp } = this.jwtService.decode<{ exp: number }>(refreshToken);
    const expiresAt = new Date(exp * 1000);

    await this.prisma.session.create({
      data: {
        id: sessionId,
        userId,
        tokenHash: this.hashToken(refreshToken),
        expiresAt,
        signInMethod,
        ...context,
      },
    });

    return { accessToken, refreshToken, expiresAt };
  }

  async refreshAccessToken(sessionId: string, refreshToken: string) {
    const session = await this.prisma.session.findUnique({
      where: { id: sessionId },
      include: { user: true },
    });

    const received = Buffer.from(this.hashToken(refreshToken));
    const stored = Buffer.from(session?.tokenHash ?? '');

    if (
      !session ||
      received.length !== stored.length ||
      !timingSafeEqual(received, stored) ||
      session.expiresAt < new Date() ||
      !session.user.isActive ||
      session.user.isLocked ||
      session.user.deletedAt
    ) {
      throw new UnauthorizedException('Invalid session');
    }

    await this.prisma.session.updateMany({
      where: { id: sessionId },
      data: { lastActiveAt: new Date() },
    });

    return {
      userId: session.userId,
      accessToken: this.jwtService.sign({
        sub: session.userId,
        role: session.user.role,
        sessionId,
      }),
      expiresAt: session.expiresAt,
    };
  }

  async listSessions(userId: string, currentSessionId: string) {
    const sessions = await this.prisma.session.findMany({
      where: { userId, expiresAt: { gt: new Date() } },
      orderBy: { lastActiveAt: 'desc' },
    });

    return sessions
      .map((session) => this.shape(session, currentSessionId))
      .sort((a, b) => Number(b.isCurrent) - Number(a.isCurrent));
  }

  async getSession(
    userId: string,
    sessionId: string,
    currentSessionId: string,
  ) {
    const session = await this.prisma.session.findFirst({
      where: { id: sessionId, userId, expiresAt: { gt: new Date() } },
    });
    if (!session) throw new NotFoundException('Session not found');

    return this.shape(session, currentSessionId);
  }

  async revokeSession(
    userId: string,
    sessionId: string,
    currentSessionId: string,
  ) {
    if (sessionId === currentSessionId) {
      throw new BadRequestException('Use logout to sign out of this device');
    }

    const { count } = await this.prisma.session.deleteMany({
      where: { id: sessionId, userId },
    });
    if (count === 0) throw new NotFoundException('Session not found');
  }

  async revokeOtherSessions(userId: string, currentSessionId: string) {
    const { count } = await this.prisma.session.deleteMany({
      where: { userId, id: { not: currentSessionId } },
    });
    return count;
  }

  async listRecentLogins(userId: string) {
    const events = await this.prisma.authEvent.findMany({
      where: {
        userId,
        eventType: {
          in: [AuthEventType.LOGIN_SUCCESS, AuthEventType.LOGIN_FAILED],
        },
      },
      orderBy: { occurredAt: 'desc' },
      take: RECENT_LOGINS_LIMIT,
    });

    return events.map((event) => ({
      id: event.id,
      occurredAt: event.occurredAt,
      device: describeDevice(event.userAgent),
      result:
        event.eventType === AuthEventType.LOGIN_SUCCESS
          ? 'SIGNED_IN'
          : 'WRONG_PASSWORD',
    }));
  }
}
