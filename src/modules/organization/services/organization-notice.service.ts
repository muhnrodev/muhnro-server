import { Injectable, Logger } from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import { OrganizationRole } from '../../../generated/prisma/enums.js';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import type { EmailContent } from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { MANAGER_ROLES } from './organization-access.service.js';

@Injectable()
export class OrganizationNoticeService {
  private readonly logger = new Logger(OrganizationNoticeService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly emailService: EmailService,
  ) {}

  send(to: string, content: EmailContent) {
    this.emailService
      .send(to, content)
      .catch((error) =>
        this.logger.error('Failed to send organization notice', error),
      );
  }

  async sendToManagers(organizationId: string, content: EmailContent) {
    await this.sendToAll(
      { organizationId, role: { in: MANAGER_ROLES } },
      content,
    );
  }

  async sendToMembers(organizationId: string, content: EmailContent) {
    await this.sendToAll({ organizationId }, content);
  }

  async sendToOwners(organizationIds: string[], content: EmailContent) {
    await this.sendToAll(
      {
        organizationId: { in: organizationIds },
        role: OrganizationRole.OWNER,
      },
      content,
    );
  }

  private async sendToAll(
    where: Prisma.OrganizationMemberWhereInput,
    content: EmailContent,
  ) {
    const members = await this.prisma.organizationMember.findMany({
      where: { ...where, user: { isActive: true } },
      select: { user: { select: { email: true } } },
    });
    const emails = new Set(members.map(({ user }) => user.email));

    void this.sendInTurn([...emails], content);
  }

  private async sendInTurn(emails: string[], content: EmailContent) {
    for (const email of emails) {
      try {
        await this.emailService.send(email, content);
      } catch (error) {
        this.logger.error('Failed to send organization notice', error);
      }
    }
  }
}
