import {
  BadRequestException,
  ConflictException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { AuthEventType } from '../../../generated/prisma/enums.js';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import { emailChangedEmail } from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';
import type { ChangeEmailDto } from '../dto/email-change.dto.js';
import type { RequestContext } from '../request-context.js';
import { EmailCodeService } from './email-code.service.js';
import { EventService } from './event.service.js';

const RESEND_WINDOW_MS = 60 * 60 * 1000;

@Injectable()
export class EmailChangeService {
  private readonly logger = new Logger(EmailChangeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UserService,
    private readonly emailCodeService: EmailCodeService,
    private readonly emailService: EmailService,
    private readonly eventService: EventService,
  ) {}

  async request(userId: string, { email, currentPassword }: ChangeEmailDto) {
    await this.userService.assertPassword(userId, currentPassword);

    const existing = await this.userService.findByEmail(email);
    if (existing?.id === userId) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'SAME_EMAIL',
        message: 'That’s already your e-mail.',
      });
    }
    if (existing) throw this.emailInUse();

    await this.emailCodeService.send(userId, email);
  }

  async resend(userId: string) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const pending = await this.prisma.emailVerification.findFirst({
      where: {
        userId,
        consumedAt: null,
        email: { not: user.email },
        sentAt: { gt: new Date(Date.now() - RESEND_WINDOW_MS) },
      },
      orderBy: { sentAt: 'desc' },
    });

    if (!pending) {
      throw new BadRequestException({
        statusCode: HttpStatus.BAD_REQUEST,
        code: 'NO_PENDING_EMAIL',
        message: 'Go back and enter your new e-mail again.',
      });
    }

    await this.emailCodeService.send(userId, pending.email);
  }

  async confirm(userId: string, code: string, context: RequestContext) {
    const { email: oldEmail } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    const { email } = await this.emailCodeService.verify(userId, code);

    try {
      await this.prisma.$transaction([
        this.prisma.user.update({
          where: { id: userId },
          data: { email, emailVerifiedAt: new Date() },
        }),
        this.prisma.passwordReset.deleteMany({
          where: { userId, consumedAt: null },
        }),
      ]);
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw this.emailInUse();
      }
      throw error;
    }

    await this.eventService.createAuthEvent(
      userId,
      AuthEventType.EMAIL_CHANGED,
      context.ipAddress,
      context.userAgent,
      { from: oldEmail, to: email },
    );
    this.emailService
      .send(oldEmail, emailChangedEmail({ oldEmail, newEmail: email }))
      .catch((error) =>
        this.logger.error('Failed to send e-mail change notice', error),
      );

    return {
      message: 'E-mail updated',
      user: await this.userService.getUserById(userId),
    };
  }

  private emailInUse() {
    return new ConflictException({
      statusCode: HttpStatus.CONFLICT,
      code: 'EMAIL_IN_USE',
      message: 'Another account already uses that e-mail.',
    });
  }
}
