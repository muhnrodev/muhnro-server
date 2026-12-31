import {
  ForbiddenException,
  HttpStatus,
  Injectable,
  Logger,
} from '@nestjs/common';
import { UserRole } from '../../generated/prisma/enums.js';
import { EmailService } from '../../infrastructure/email/email.service.js';
import { dataDeletedEmail } from '../../infrastructure/email/email.template.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { UserService } from '../user/user.service.js';

@Injectable()
export class DataDeletionService {
  private readonly logger = new Logger(DataDeletionService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly userService: UserService,
    private readonly emailService: EmailService,
  ) {}

  async deleteData(userId: string, currentPassword: string) {
    const { role, email } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
    });
    if (role !== UserRole.USER) {
      throw new ForbiddenException({
        statusCode: HttpStatus.FORBIDDEN,
        code: 'STAFF_ACCOUNT',
        message: 'Staff login history has to be kept.',
      });
    }
    await this.userService.assertPassword(userId, currentPassword);

    const where = { userId };
    await this.prisma.$transaction([
      this.prisma.dataRequest.deleteMany({ where }),
      this.prisma.authEvent.deleteMany({ where }),
      this.prisma.notificationPreference.deleteMany({ where }),
      this.prisma.promotionalPreference.deleteMany({ where }),
      this.prisma.insightsPreference.deleteMany({ where }),
      this.prisma.privacySettings.deleteMany({ where }),
    ]);

    this.emailService
      .send(email, dataDeletedEmail({ email }))
      .catch((error) =>
        this.logger.error('Failed to send data deleted notice', error),
      );
  }
}
