import { Injectable, Logger } from '@nestjs/common';
import { Cron, CronExpression } from '@nestjs/schedule';
import { UserRole } from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

@Injectable()
export class AccountErasureService {
  private readonly logger = new Logger(AccountErasureService.name);

  constructor(private readonly prisma: PrismaService) {}

  @Cron(CronExpression.EVERY_HOUR)
  async eraseDueAccounts() {
    const due = await this.prisma.user.findMany({
      where: this.isDue(),
      select: { id: true },
    });

    for (const { id } of due) {
      try {
        await this.erase(id);
      } catch (error) {
        this.logger.error(`Failed to erase account ${id}`, error);
      }
    }
  }

  private isDue() {
    return {
      role: UserRole.USER,
      isActive: false,
      deletedAt: null,
      deletionScheduledAt: { lte: new Date() },
    };
  }

  private async erase(userId: string) {
    const erased = await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.user.updateMany({
        where: { id: userId, ...this.isDue() },
        data: {
          email: `deleted-${userId}@deleted.invalid`,
          username: `deleted-${userId}`,
          displayName: 'Deleted user',
          locale: 'en-US',
          timezone: 'UTC',
          emailVerifiedAt: null,
          lastLoginAt: null,
          deactivatedAt: null,
          deletionScheduledAt: null,
          deletedAt: new Date(),
        },
      });
      if (count === 0) return false;

      const where = { userId };
      await tx.organizationMember.deleteMany({ where });
      await tx.organizationJoinRequest.deleteMany({ where });
      await tx.session.deleteMany({ where });
      await tx.userIdentity.deleteMany({ where });
      await tx.userCredential.deleteMany({ where });
      await tx.userCredentialWebAuthn.deleteMany({ where });
      await tx.userMFA.deleteMany({ where });
      await tx.recoveryCode.deleteMany({ where });
      await tx.emailVerification.deleteMany({ where });
      await tx.passwordReset.deleteMany({ where });
      await tx.privacySettings.deleteMany({ where });
      await tx.notificationPreference.deleteMany({ where });
      await tx.promotionalPreference.deleteMany({ where });
      await tx.insightsPreference.deleteMany({ where });
      await tx.dataRequest.deleteMany({ where });
      await tx.authEvent.deleteMany({ where });

      return true;
    });

    if (erased) this.logger.log(`Erased account ${userId}`);
  }
}
