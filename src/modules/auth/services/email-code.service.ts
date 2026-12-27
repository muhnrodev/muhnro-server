import {
  BadRequestException,
  HttpException,
  HttpStatus,
  Injectable,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import { verificationCodeEmail } from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

const MINUTE_MS = 60 * 1000;
const EXPIRES_IN_MINUTES = 10;
const MAX_ATTEMPTS = 5;
const RESEND_AFTER_MS = MINUTE_MS;
const MAX_CODES_PER_HOUR = 5;

@Injectable()
export class EmailCodeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}

  private hashCode(userId: string, email: string, code: string) {
    return createHmac('sha256', this.config.getOrThrow<string>('JWT_SECRET'))
      .update(`email-code:${userId}:${email}:${code}`)
      .digest('hex');
  }

  private async assertCanSend(userId: string) {
    const now = Date.now();
    const recent = await this.prisma.emailVerification.findMany({
      where: { userId, sentAt: { gt: new Date(now - 60 * MINUTE_MS) } },
      orderBy: { sentAt: 'desc' },
      select: { sentAt: true },
    });

    const sentTooRecently =
      recent.length > 0 && now - recent[0].sentAt.getTime() < RESEND_AFTER_MS;

    if (sentTooRecently || recent.length >= MAX_CODES_PER_HOUR) {
      throw new HttpException(
        {
          statusCode: HttpStatus.TOO_MANY_REQUESTS,
          code: 'TOO_MANY_CODES',
          message: sentTooRecently
            ? 'Wait a minute before asking for another code'
            : 'Too many codes sent. Try again in an hour',
        },
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }
  }

  async send(userId: string, email: string) {
    await this.assertCanSend(userId);

    const code = randomInt(1_000_000).toString().padStart(6, '0');
    const { id } = await this.prisma.emailVerification.create({
      data: {
        userId,
        email,
        codeHash: this.hashCode(userId, email, code),
        expiresAt: new Date(Date.now() + EXPIRES_IN_MINUTES * MINUTE_MS),
      },
    });

    try {
      await this.emailService.send(
        email,
        verificationCodeEmail({ email, code, minutes: EXPIRES_IN_MINUTES }),
      );
    } catch (error) {
      await this.prisma.emailVerification.deleteMany({ where: { id } });
      throw error;
    }
  }

  async verify(userId: string, code: string) {
    const latest = await this.prisma.emailVerification.findFirst({
      where: { userId },
      orderBy: { sentAt: 'desc' },
    });

    const { count: canTry } = await this.prisma.emailVerification.updateMany({
      where: {
        id: latest?.id ?? 0,
        consumedAt: null,
        expiresAt: { gt: new Date() },
        attempts: { lt: MAX_ATTEMPTS },
      },
      data: { attempts: { increment: 1 } },
    });

    if (!latest || canTry === 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'CODE_EXPIRED',
        message: 'This code no longer works. Ask for a new one',
      });
    }

    const received = Buffer.from(this.hashCode(userId, latest.email, code));
    const matches = timingSafeEqual(received, Buffer.from(latest.codeHash));

    const { count: consumed } = matches
      ? await this.prisma.emailVerification.updateMany({
          where: { id: latest.id, consumedAt: null },
          data: { consumedAt: new Date() },
        })
      : { count: 0 };

    if (consumed === 0) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'INVALID_CODE',
        message: "That code isn't right",
      });
    }

    return { email: latest.email };
  }
}
