import { Injectable } from '@nestjs/common';
import { DataSection } from '../../generated/prisma/enums.js';
import { PrismaService } from '../../prisma/prisma.service.js';

@Injectable()
export class DataExportService {
  constructor(private readonly prisma: PrismaService) {}

  async build(userId: string, sections: DataSection[]) {
    const include = (section: DataSection) => sections.includes(section);

    return {
      exportedAt: new Date(),
      ...(include(DataSection.ACCOUNT)
        ? { account: await this.getAccount(userId) }
        : {}),
      ...(include(DataSection.SETTINGS)
        ? { settings: await this.getSettings(userId) }
        : {}),
      ...(include(DataSection.LOGINS)
        ? { logins: await this.getLogins(userId) }
        : {}),
      ...(include(DataSection.BILLING)
        ? { billing: { subscriptions: [], invoices: [] } }
        : {}),
    };
  }

  private async getAccount(userId: string) {
    const { identities, passkeys, userMFAs, organizations, ...profile } =
      await this.prisma.user.findUniqueOrThrow({
        where: { id: userId },
        select: {
          email: true,
          emailVerifiedAt: true,
          username: true,
          displayName: true,
          locale: true,
          timezone: true,
          createdAt: true,
          lastLoginAt: true,
          identities: {
            select: {
              emailAtProvider: true,
              createdAt: true,
              provider: { select: { displayName: true } },
            },
          },
          passkeys: {
            select: {
              name: true,
              deviceType: true,
              createdAt: true,
              lastUsedAt: true,
              lastUsedOn: true,
            },
          },
          userMFAs: { select: { method: true, enabledAt: true } },
          organizations: {
            select: {
              role: true,
              joinedAt: true,
              organization: { select: { name: true, username: true } },
            },
          },
        },
      });

    return {
      ...profile,
      linkedAccounts: identities.map(({ provider, ...identity }) => ({
        provider: provider.displayName,
        ...identity,
      })),
      passkeys,
      organizations: organizations.map(({ organization, ...membership }) => ({
        ...organization,
        ...membership,
      })),
      twoFactor: userMFAs.filter(({ enabledAt }) => enabledAt),
    };
  }

  private async getSettings(userId: string) {
    const withoutIds = { id: true, userId: true } as const;
    const {
      notification,
      promotionalNotification,
      insightsNotification,
      privacy,
    } = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: {
        notification: { omit: withoutIds },
        promotionalNotification: { omit: withoutIds },
        insightsNotification: { omit: withoutIds },
        privacy: { omit: withoutIds },
      },
    });

    return {
      notifications: notification,
      promotionalUpdates: promotionalNotification,
      insightNotifications: insightsNotification,
      cookies: privacy,
    };
  }

  private async getLogins(userId: string) {
    const [activeSessions, history] = await Promise.all([
      this.prisma.session.findMany({
        where: { userId, expiresAt: { gt: new Date() } },
        orderBy: { createdAt: 'desc' },
        select: {
          createdAt: true,
          lastActiveAt: true,
          ipAddress: true,
          userAgent: true,
          signInMethod: true,
        },
      }),
      this.prisma.authEvent.findMany({
        where: { userId },
        orderBy: { occurredAt: 'desc' },
        select: {
          eventType: true,
          occurredAt: true,
          ipAddress: true,
          userAgent: true,
        },
      }),
    ]);

    return { activeSessions, history };
  }
}
