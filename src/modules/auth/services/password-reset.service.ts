import {
  BadRequestException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash, randomBytes } from 'node:crypto';
import { AuthEventType } from '../../../generated/prisma/enums.js';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import {
  passwordChangedEmail,
  passwordResetEmail,
} from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';
import type { RequestContext } from '../request-context.js';
import { EventService } from './event.service.js';

const MINUTE_MS = 60 * 1000;
const EXPIRES_IN_MINUTES = 30;
const RESEND_AFTER_MS = MINUTE_MS;
const MAX_LINKS_PER_HOUR = 5;

@Injectable()
export class PasswordResetService {
  private readonly logger = new Logger(PasswordResetService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UserService,
    private readonly emailService: EmailService,
    private readonly eventService: EventService,
    private readonly config: ConfigService,
  ) {}

  request(email: string, context: RequestContext) {
    this.sendLink(email, context).catch((error) =>
      this.logger.error('Failed to send password reset link', error),
    );
  }

  async check(token: string) {
    const reset = await this.prisma.passwordReset.findFirst({
      where: this.usable(token),
      select: { id: true },
    });
    if (!reset) throw this.linkExpired();
  }

  async complete(token: string, password: string, context: RequestContext) {
    await this.check(token);
    const passwordHash = await this.userService.hashPassword(password);
    const now = new Date();

    const user = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.passwordReset.updateMany({
        where: this.usable(token),
        data: { consumedAt: now },
      });
      if (count === 0) throw this.linkExpired();

      const reset = await tx.passwordReset.findUniqueOrThrow({
        where: { tokenHash: this.hashToken(token) },
        include: { user: true },
      });
      const { userId } = reset;

      await tx.passwordReset.updateMany({
        where: { userId, consumedAt: null },
        data: { consumedAt: now },
      });
      await tx.userCredential.upsert({
        where: { userId },
        update: {
          passwordHash,
          passwordAlgo: 'bcrypt',
          passwordUpdatedAt: now,
          passwordVersion: { increment: 1 },
          mustChangePassword: false,
        },
        create: { userId, passwordHash, passwordAlgo: 'bcrypt' },
      });
      await tx.user.update({
        where: { id: userId },
        data: {
          isLocked: false,
          emailVerifiedAt: reset.user.emailVerifiedAt ?? now,
        },
      });
      await tx.session.deleteMany({ where: { userId } });

      return reset.user;
    });

    await this.eventService.createAuthEvent(
      user.id,
      AuthEventType.PASSWORD_RESET_COMPLETED,
      context.ipAddress,
      context.userAgent,
      { unlocked: user.isLocked },
    );
    this.emailService
      .send(user.email, passwordChangedEmail({ email: user.email }))
      .catch((error) =>
        this.logger.error('Failed to send password change notice', error),
      );
  }

  private async sendLink(email: string, context: RequestContext) {
    const user = await this.userService.findByEmail(email);
    if (!user || user.deletedAt) return;
    if (!user.isActive && !user.deactivatedAt) return;
    if (await this.hasReachedLimit(user.id)) return;

    const token = randomBytes(32).toString('base64url');
    const { id } = await this.prisma.passwordReset.create({
      data: {
        userId: user.id,
        tokenHash: this.hashToken(token),
        expiresAt: new Date(Date.now() + EXPIRES_IN_MINUTES * MINUTE_MS),
      },
    });

    try {
      await this.emailService.send(
        user.email,
        passwordResetEmail({
          email: user.email,
          link: `${this.config.getOrThrow<string>('FRONTEND_URL')}/reset-password?token=${token}`,
          minutes: EXPIRES_IN_MINUTES,
        }),
      );
    } catch (error) {
      await this.prisma.passwordReset.deleteMany({ where: { id } });
      throw error;
    }

    await this.eventService.createAuthEvent(
      user.id,
      AuthEventType.PASSWORD_RESET_REQUESTED,
      context.ipAddress,
      context.userAgent,
    );
  }

  private async hasReachedLimit(userId: string) {
    const now = Date.now();
    const recent = await this.prisma.passwordReset.findMany({
      where: { userId, sentAt: { gt: new Date(now - 60 * MINUTE_MS) } },
      orderBy: { sentAt: 'desc' },
      select: { sentAt: true },
    });

    return (
      recent.length >= MAX_LINKS_PER_HOUR ||
      (recent.length > 0 && now - recent[0].sentAt.getTime() < RESEND_AFTER_MS)
    );
  }

  private hashToken(token: string) {
    return createHash('sha256').update(token).digest('hex');
  }

  private usable(token: string) {
    return {
      tokenHash: this.hashToken(token),
      consumedAt: null,
      expiresAt: { gt: new Date() },
      user: {
        deletedAt: null,
        OR: [{ isActive: true }, { deactivatedAt: { not: null } }],
      },
    };
  }

  private linkExpired() {
    return new BadRequestException({
      statusCode: HttpStatus.BAD_REQUEST,
      code: 'LINK_EXPIRED',
      message: 'This link has expired',
    });
  }
}
