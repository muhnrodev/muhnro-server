import { Injectable } from '@nestjs/common';
import { OrganizationEventType } from '../../../generated/prisma/enums.js';
import {
  PrismaService,
  type TxClient,
} from '../../../prisma/prisma.service.js';

export type OrganizationEventDetails = {
  userId?: string;
  organizationId?: string;
  reason?: string;
};

type NewEvent = {
  organizationId: string;
  actorId: string;
  eventType: OrganizationEventType;
  details?: OrganizationEventDetails;
};

@Injectable()
export class OrganizationEventService {
  constructor(private readonly prisma: PrismaService) {}

  async record(
    { organizationId, actorId, eventType, details }: NewEvent,
    client: TxClient = this.prisma,
  ) {
    await client.organizationEvent.create({
      data: { organizationId, actorId, eventType, metadata: details },
    });
  }

  async recordSplit(
    parentId: string,
    dependentId: string,
    actorId: string,
    client: TxClient,
  ) {
    await this.record(
      {
        organizationId: parentId,
        actorId,
        eventType: OrganizationEventType.DEPENDENT_REMOVED,
        details: { organizationId: dependentId },
      },
      client,
    );
    await this.record(
      {
        organizationId: dependentId,
        actorId,
        eventType: OrganizationEventType.PARENT_LEFT,
        details: { organizationId: parentId },
      },
      client,
    );
  }

  async list(organizationId: string, take: number) {
    const events = await this.prisma.organizationEvent.findMany({
      where: { organizationId },
      orderBy: { id: 'desc' },
      take,
      select: {
        id: true,
        eventType: true,
        occurredAt: true,
        metadata: true,
        actor: { select: { displayName: true } },
      },
    });

    const details = events.map(
      ({ metadata }) => (metadata ?? {}) as OrganizationEventDetails,
    );
    const isId = (id: string | undefined): id is string => !!id;
    const [users, organizations] = await Promise.all([
      this.prisma.user.findMany({
        where: { id: { in: details.map((d) => d.userId).filter(isId) } },
        select: { id: true, displayName: true },
      }),
      this.prisma.organization.findMany({
        where: {
          id: { in: details.map((d) => d.organizationId).filter(isId) },
        },
        select: { id: true, name: true },
      }),
    ]);
    const userNames = new Map(users.map((u) => [u.id, u.displayName]));
    const organizationNames = new Map(organizations.map((o) => [o.id, o.name]));

    return events.map((event, index) => ({
      id: event.id,
      eventType: event.eventType,
      occurredAt: event.occurredAt,
      actorName: event.actor?.displayName ?? null,
      userName: userNames.get(details[index].userId ?? '') ?? null,
      organizationName:
        organizationNames.get(details[index].organizationId ?? '') ?? null,
      reason: details[index].reason ?? null,
    }));
  }
}
