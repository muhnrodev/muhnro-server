import {
  Injectable,
  InternalServerErrorException,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Cron, CronExpression } from '@nestjs/schedule';
import type { DataRequest } from '../../generated/prisma/client.js';
import {
  DataRequestStatus,
  DataSection,
} from '../../generated/prisma/enums.js';
import { EmailService } from '../../infrastructure/email/email.service.js';
import { dataReadyEmail } from '../../infrastructure/email/email.template.js';
import { PrismaService } from '../../prisma/prisma.service.js';
import { DataExportService } from './data-export.service.js';

const AVAILABLE_FOR_MS = 7 * 24 * 60 * 60 * 1000;

@Injectable()
export class DataRequestService {
  private readonly logger = new Logger(DataRequestService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly dataExport: DataExportService,
    private readonly emailService: EmailService,
    private readonly config: ConfigService,
  ) {}

  async getCurrent(userId: string) {
    const request = await this.prisma.dataRequest.findUnique({
      where: { userId },
    });
    return request && !this.hasExpired(request) ? request : null;
  }

  async create(userId: string, sections: DataSection[]) {
    const uniqueSections = [...new Set(sections)];

    await this.prisma.dataRequest.createMany({
      data: { userId, sections: uniqueSections },
      skipDuplicates: true,
    });
    await this.prisma.dataRequest.updateMany({
      where: { userId, status: DataRequestStatus.READY },
      data: {
        sections: uniqueSections,
        status: DataRequestStatus.PENDING,
        requestedAt: new Date(),
        availableUntil: null,
      },
    });

    const request = await this.getCurrent(userId);
    if (!request) throw new InternalServerErrorException();
    return request;
  }

  async cancel(userId: string) {
    await this.prisma.dataRequest.deleteMany({
      where: { userId, status: DataRequestStatus.PENDING },
    });
  }

  async download(userId: string) {
    const request = await this.getCurrent(userId);
    if (request?.status !== DataRequestStatus.READY) {
      throw new NotFoundException('There is no data ready to download');
    }
    return this.dataExport.build(userId, request.sections);
  }

  @Cron(CronExpression.EVERY_HOUR)
  async completePending() {
    const pending = await this.prisma.dataRequest.findMany({
      where: {
        status: DataRequestStatus.PENDING,
        user: { isActive: true, deletedAt: null },
      },
      include: { user: { select: { email: true } } },
    });

    for (const { id, user } of pending) {
      const availableUntil = new Date(Date.now() + AVAILABLE_FOR_MS);
      const { count } = await this.prisma.dataRequest.updateMany({
        where: { id, status: DataRequestStatus.PENDING },
        data: { status: DataRequestStatus.READY, availableUntil },
      });
      if (count === 0) continue;

      await this.emailService
        .send(
          user.email,
          dataReadyEmail({
            email: user.email,
            availableUntil,
            link: `${this.config.getOrThrow<string>('FRONTEND_URL')}/app/privacy/request-data`,
          }),
        )
        .catch((error) =>
          this.logger.error('Failed to send data ready notice', error),
        );
    }
  }

  private hasExpired({ availableUntil }: DataRequest) {
    return availableUntil !== null && availableUntil < new Date();
  }
}
