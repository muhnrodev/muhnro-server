import {
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrganizationEventType,
  OrganizationJoinMethod,
  OrganizationJoinRequestStatus,
} from '../../../generated/prisma/enums.js';
import { organizationJoinRequestedEmail } from '../../../infrastructure/email/email.template.js';
import {
  PrismaService,
  type TxClient,
} from '../../../prisma/prisma.service.js';
import { OrganizationEventService } from './organization-event.service.js';
import { normalizeJoinCode } from '../organization-join-code.js';
import { OrganizationNoticeService } from './organization-notice.service.js';
import { OrganizationTreeService } from './organization-tree.service.js';

const NOTICE_GAP_MS = 24 * 60 * 60 * 1000;

const TARGET = {
  id: true,
  name: true,
  username: true,
  logo: true,
  isJoiningEnabled: true,
  requiresApproval: true,
  suspendedAt: true,
} as const;

export type JoinStatus = 'NONE' | 'PENDING' | 'JOINED';

@Injectable()
export class OrganizationJoinService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tree: OrganizationTreeService,
    private readonly events: OrganizationEventService,
    private readonly notices: OrganizationNoticeService,
  ) {}

  async preview(code: string, userId?: string) {
    const organization = await this.findOpen(code);
    const [ancestors, status] = await Promise.all([
      this.tree.getAncestors(organization.id),
      userId ? this.getStatus(organization.id, userId) : 'NONE',
    ]);

    return {
      name: organization.name,
      username: organization.username,
      logo: organization.logo,
      requiresApproval: organization.requiresApproval,
      parentNames: ancestors.map(({ name }) => name).reverse(),
      status,
    };
  }

  async join(
    code: string,
    joinedVia: OrganizationJoinMethod,
    userId: string,
  ): Promise<{ status: JoinStatus; name: string; username: string }> {
    const { organization, status, shouldNotify } =
      await this.prisma.$transaction(async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "joinCode" = ${normalizeJoinCode(code)} FOR UPDATE`;

        const organization = await this.findOpen(code, tx);
        const organizationId = organization.id;
        const current = await this.getStatus(organizationId, userId, tx);

        if (current === 'JOINED') {
          throw new ConflictException({
            statusCode: HttpStatus.CONFLICT,
            code: 'ALREADY_A_MEMBER',
            message: `You’re already in ${organization.name}.`,
          });
        }

        if (!organization.requiresApproval) {
          await tx.organizationJoinRequest.updateMany({
            where: {
              organizationId,
              userId,
              status: OrganizationJoinRequestStatus.PENDING,
            },
            data: {
              status: OrganizationJoinRequestStatus.APPROVED,
              decidedAt: new Date(),
            },
          });
          await tx.organizationMember.create({
            data: { organizationId, userId, joinedVia },
          });
          await this.events.record(
            {
              organizationId,
              actorId: userId,
              eventType: OrganizationEventType.MEMBER_JOINED,
              details: { userId },
            },
            tx,
          );
          return {
            organization,
            status: 'JOINED' as const,
            shouldNotify: false,
          };
        }

        if (current === 'PENDING') {
          return { organization, status: current, shouldNotify: false };
        }

        const recentRequests = await tx.organizationJoinRequest.count({
          where: {
            organizationId,
            userId,
            requestedAt: { gt: new Date(Date.now() - NOTICE_GAP_MS) },
          },
        });
        await tx.organizationJoinRequest.create({
          data: { organizationId, userId, joinedVia },
        });
        await this.events.record(
          {
            organizationId,
            actorId: userId,
            eventType: OrganizationEventType.JOIN_REQUESTED,
            details: { userId },
          },
          tx,
        );
        return {
          organization,
          status: 'PENDING' as const,
          shouldNotify: recentRequests === 0,
        };
      });

    if (shouldNotify) await this.notifyManagers(organization, userId);

    return {
      status,
      name: organization.name,
      username: organization.username,
    };
  }

  async cancelRequest(id: string, userId: string) {
    const { count } = await this.prisma.organizationJoinRequest.updateMany({
      where: { id, userId, status: OrganizationJoinRequestStatus.PENDING },
      data: {
        status: OrganizationJoinRequestStatus.CANCELLED,
        decidedAt: new Date(),
      },
    });
    if (count === 0) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'REQUEST_ANSWERED',
        message: 'This request isn’t waiting any more.',
      });
    }
  }

  private async findOpen(code: string, client: TxClient = this.prisma) {
    const organization = await client.organization.findUnique({
      where: { joinCode: normalizeJoinCode(code) },
      select: TARGET,
    });
    if (!organization) {
      throw new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        code: 'JOIN_CODE_NOT_FOUND',
        message:
          'No organization uses this code. Check it, or ask for a new one.',
      });
    }
    if (!organization.isJoiningEnabled || organization.suspendedAt) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'JOINING_CLOSED',
        message: 'This organization isn’t taking new members right now.',
      });
    }
    return organization;
  }

  private async getStatus(
    organizationId: string,
    userId: string,
    client: TxClient = this.prisma,
  ): Promise<JoinStatus> {
    const members = await client.organizationMember.count({
      where: { organizationId, userId },
    });
    if (members > 0) return 'JOINED';

    const requests = await client.organizationJoinRequest.count({
      where: {
        organizationId,
        userId,
        status: OrganizationJoinRequestStatus.PENDING,
      },
    });
    return requests > 0 ? 'PENDING' : 'NONE';
  }

  private async notifyManagers(
    organization: { id: string; name: string; username: string },
    userId: string,
  ) {
    const user = await this.prisma.user.findUniqueOrThrow({
      where: { id: userId },
      select: { displayName: true, email: true },
    });
    await this.notices.sendToManagers(
      organization.id,
      organizationJoinRequestedEmail({
        organization: organization.name,
        organizationUsername: organization.username,
        name: user.displayName,
        email: user.email,
      }),
    );
  }
}
