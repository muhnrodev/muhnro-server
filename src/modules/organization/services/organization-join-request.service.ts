import { ConflictException, HttpStatus, Injectable } from '@nestjs/common';
import {
  OrganizationEventType,
  OrganizationJoinRequestStatus,
} from '../../../generated/prisma/enums.js';
import {
  organizationJoinApprovedEmail,
  organizationJoinDeclinedEmail,
} from '../../../infrastructure/email/email.template.js';
import {
  PrismaService,
  type TxClient,
} from '../../../prisma/prisma.service.js';
import { OrganizationAccessService } from './organization-access.service.js';
import { OrganizationEventService } from './organization-event.service.js';
import { OrganizationNoticeService } from './organization-notice.service.js';

@Injectable()
export class OrganizationJoinRequestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: OrganizationAccessService,
    private readonly events: OrganizationEventService,
    private readonly notices: OrganizationNoticeService,
  ) {}

  async list(username: string, managerId: string) {
    const organization = await this.access.getManaged(username, managerId);

    return this.prisma.organizationJoinRequest.findMany({
      where: {
        organizationId: organization.id,
        status: OrganizationJoinRequestStatus.PENDING,
      },
      select: {
        id: true,
        joinedVia: true,
        requestedAt: true,
        user: {
          select: { id: true, displayName: true, username: true, email: true },
        },
      },
      orderBy: { requestedAt: 'asc' },
    });
  }

  async approve(username: string, id: string, managerId: string) {
    const organization = await this.access.getOpenManaged(username, managerId);

    const email = await this.prisma.$transaction(async (tx) => {
      const request = await this.answer(tx, id, organization.id, managerId, {
        status: OrganizationJoinRequestStatus.APPROVED,
        eventType: OrganizationEventType.JOIN_REQUEST_APPROVED,
      });
      await tx.organizationMember.create({
        data: {
          organizationId: organization.id,
          userId: request.userId,
          joinedVia: request.joinedVia,
        },
      });
      return request.user.email;
    });

    this.notices.send(
      email,
      organizationJoinApprovedEmail({
        organization: organization.name,
        organizationUsername: organization.username,
      }),
    );
  }

  async decline(username: string, id: string, managerId: string) {
    const organization = await this.access.getManaged(username, managerId);

    const { user } = await this.prisma.$transaction((tx) =>
      this.answer(tx, id, organization.id, managerId, {
        status: OrganizationJoinRequestStatus.DECLINED,
        eventType: OrganizationEventType.JOIN_REQUEST_DECLINED,
      }),
    );

    this.notices.send(
      user.email,
      organizationJoinDeclinedEmail({ organization: organization.name }),
    );
  }

  private async answer(
    tx: TxClient,
    id: string,
    organizationId: string,
    managerId: string,
    {
      status,
      eventType,
    }: {
      status: OrganizationJoinRequestStatus;
      eventType: OrganizationEventType;
    },
  ) {
    const { count } = await tx.organizationJoinRequest.updateMany({
      where: {
        id,
        organizationId,
        status: OrganizationJoinRequestStatus.PENDING,
      },
      data: { status, decidedAt: new Date(), decidedById: managerId },
    });
    if (count === 0) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'REQUEST_ANSWERED',
        message: 'Someone already answered this request, or it was cancelled.',
      });
    }

    const request = await tx.organizationJoinRequest.findUniqueOrThrow({
      where: { id },
      select: {
        userId: true,
        joinedVia: true,
        user: { select: { email: true } },
      },
    });
    await this.events.record(
      {
        organizationId,
        actorId: managerId,
        eventType,
        details: { userId: request.userId },
      },
      tx,
    );
    return request;
  }
}
