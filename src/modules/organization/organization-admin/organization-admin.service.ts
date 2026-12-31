import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  OrganizationEventType,
  OrganizationJoinRequestStatus,
  OrganizationRole,
} from '../../../generated/prisma/enums.js';
import { EmailService } from '../../../infrastructure/email/email.service.js';
import {
  organizationOwnerChangedEmail,
  organizationReactivatedEmail,
  organizationSuspendedEmail,
  type EmailContent,
} from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type {
  ListOrganizationsQueryDto,
  OrganizationFilter,
} from '../dto/organization-admin.dto.js';
import { OrganizationTreeService } from '../services/organization-tree.service.js';
import { OrganizationEventService } from '../services/organization-event.service.js';

const LIST_LIMIT = 500;
const MEMBER_LIMIT = 500;
const EVENT_LIMIT = 20;

const FILTERS: Record<OrganizationFilter, Prisma.OrganizationWhereInput> = {
  all: {},
  independent: { parentId: null },
  dependents: { parentId: { not: null } },
  suspended: { suspendedAt: { not: null } },
};

const PERSON = {
  id: true,
  displayName: true,
  email: true,
  isActive: true,
} as const;

const SUMMARY = {
  id: true,
  name: true,
  username: true,
  logo: true,
  suspendedAt: true,
  createdAt: true,
  parent: { select: { id: true, name: true } },
  members: {
    where: { role: OrganizationRole.OWNER },
    select: { user: { select: PERSON } },
  },
  _count: { select: { members: true } },
} satisfies Prisma.OrganizationSelect;

type Actor = { id: string };

@Injectable()
export class OrganizationAdminService {
  private readonly logger = new Logger(OrganizationAdminService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly tree: OrganizationTreeService,
    private readonly events: OrganizationEventService,
    private readonly emailService: EmailService,
  ) {}

  async list({ filter = 'all', q }: ListOrganizationsQueryDto) {
    const search = q?.trim();
    const contains = { contains: search, mode: 'insensitive' } as const;

    const [organizations, all, independent, dependents, suspended] =
      await Promise.all([
        this.prisma.organization.findMany({
          where: {
            ...FILTERS[filter],
            ...(search
              ? {
                  OR: [
                    { name: contains },
                    { username: contains },
                    {
                      members: {
                        some: {
                          role: OrganizationRole.OWNER,
                          user: {
                            OR: [
                              { displayName: contains },
                              { email: contains },
                            ],
                          },
                        },
                      },
                    },
                  ],
                }
              : {}),
          },
          select: SUMMARY,
          orderBy: { name: 'asc' },
          take: LIST_LIMIT,
        }),
        this.prisma.organization.count({ where: FILTERS.all }),
        this.prisma.organization.count({ where: FILTERS.independent }),
        this.prisma.organization.count({ where: FILTERS.dependents }),
        this.prisma.organization.count({ where: FILTERS.suspended }),
      ]);
    const levels = await this.tree.getLevels(organizations.map(({ id }) => id));

    return {
      organizations: organizations.map((organization) => ({
        ...this.shape(organization),
        level: levels.get(organization.id) ?? 1,
      })),
      counts: { all, independent, dependents, suspended },
    };
  }

  async get(id: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { id },
      select: {
        ...SUMMARY,
        isJoiningEnabled: true,
        requiresApproval: true,
      },
    });
    if (!organization) throw this.notFound();

    const [ancestors, members, events, pendingRequests, suspension] =
      await Promise.all([
        this.tree.getAncestors(id),
        this.prisma.organizationMember.findMany({
          where: { organizationId: id },
          select: { role: true, joinedAt: true, user: { select: PERSON } },
          orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
          take: MEMBER_LIMIT,
        }),
        this.events.list(id, EVENT_LIMIT),
        this.prisma.organizationJoinRequest.count({
          where: {
            organizationId: id,
            status: OrganizationJoinRequestStatus.PENDING,
          },
        }),
        organization.suspendedAt ? this.getSuspension(id) : null,
      ]);
    const level = ancestors.length + 1;

    return {
      ...this.shape(organization),
      level,
      isJoiningEnabled: organization.isJoiningEnabled,
      requiresApproval: organization.requiresApproval,
      pendingRequests,
      suspension,
      ancestors,
      descendants: await this.tree.getDescendants(id, level),
      members: members.map(({ user, ...member }) => ({ ...user, ...member })),
      events,
    };
  }

  async changeOwner(id: string, userId: string, actor: Actor) {
    const { organization, previous, next } = await this.prisma.$transaction(
      async (tx) => {
        await tx.$queryRaw`SELECT "id" FROM "Organization" WHERE "id" = ${id} FOR UPDATE`;

        const organization = await tx.organization.findUnique({
          where: { id },
          select: {
            name: true,
            members: {
              where: { OR: [{ role: OrganizationRole.OWNER }, { userId }] },
              select: {
                id: true,
                role: true,
                user: { select: { ...PERSON, deletedAt: true } },
              },
            },
          },
        });
        if (!organization) throw this.notFound();

        const next = organization.members.find(
          ({ user }) => user.id === userId,
        );
        if (!next) {
          throw new BadRequestException(
            'The new owner has to be a member of the organization.',
          );
        }
        if (next.role === OrganizationRole.OWNER) {
          throw new BadRequestException('They already own this organization.');
        }
        if (!next.user.isActive || next.user.deletedAt) {
          throw new BadRequestException(
            'Their account is deactivated, so they can’t be the owner.',
          );
        }

        const previous = organization.members.find(
          ({ role }) => role === OrganizationRole.OWNER,
        );
        if (previous) {
          await tx.organizationMember.update({
            where: { id: previous.id },
            data: { role: OrganizationRole.ADMIN },
          });
        }
        await tx.organizationMember.update({
          where: { id: next.id },
          data: { role: OrganizationRole.OWNER },
        });
        await this.events.record(
          {
            organizationId: id,
            actorId: actor.id,
            eventType: OrganizationEventType.OWNER_CHANGED,
            details: { userId },
          },
          tx,
        );

        return { organization, previous: previous?.user, next: next.user };
      },
    );

    for (const person of [previous, next]) {
      if (!person?.isActive) continue;
      this.notify(
        person.email,
        organizationOwnerChangedEmail({
          organization: organization.name,
          newOwner: next.displayName,
          previousOwner: previous?.displayName,
        }),
      );
    }

    return this.get(id);
  }

  async suspend(id: string, reason: string, actor: Actor) {
    const { name, owner } = await this.setSuspended(id, actor, reason);
    if (owner) {
      this.notify(
        owner.email,
        organizationSuspendedEmail({ organization: name, reason }),
      );
    }
    return this.get(id);
  }

  async reactivate(id: string, actor: Actor) {
    const { name, owner } = await this.setSuspended(id, actor);
    if (owner) {
      this.notify(
        owner.email,
        organizationReactivatedEmail({ organization: name }),
      );
    }
    return this.get(id);
  }

  private async setSuspended(id: string, actor: Actor, reason?: string) {
    const suspend = reason !== undefined;

    return this.prisma.$transaction(async (tx) => {
      const { count } = await tx.organization.updateMany({
        where: { id, suspendedAt: suspend ? null : { not: null } },
        data: { suspendedAt: suspend ? new Date() : null },
      });
      const organization = await tx.organization.findUnique({
        where: { id },
        select: SUMMARY,
      });
      if (!organization) throw this.notFound();
      if (count === 0) {
        throw new ConflictException(
          suspend
            ? 'This organization is already suspended.'
            : 'This organization isn’t suspended.',
        );
      }

      await this.events.record(
        {
          organizationId: id,
          actorId: actor.id,
          eventType: suspend
            ? OrganizationEventType.SUSPENDED
            : OrganizationEventType.REINSTATED,
          details: suspend ? { reason } : undefined,
        },
        tx,
      );

      return this.shape(organization);
    });
  }

  private async getSuspension(organizationId: string) {
    const event = await this.prisma.organizationEvent.findFirst({
      where: { organizationId, eventType: OrganizationEventType.SUSPENDED },
      orderBy: { id: 'desc' },
      select: {
        metadata: true,
        actor: { select: { displayName: true } },
      },
    });

    return {
      byName: event?.actor?.displayName ?? null,
      reason: (event?.metadata as { reason?: string } | null)?.reason ?? null,
    };
  }

  private shape(
    organization: Prisma.OrganizationGetPayload<{ select: typeof SUMMARY }>,
  ) {
    return {
      id: organization.id,
      name: organization.name,
      username: organization.username,
      logo: organization.logo,
      suspendedAt: organization.suspendedAt,
      createdAt: organization.createdAt,
      parent: organization.parent,
      owner: organization.members[0]?.user ?? null,
      memberCount: organization._count.members,
    };
  }

  private notify(to: string, content: EmailContent) {
    this.emailService
      .send(to, content)
      .catch((error) =>
        this.logger.error('Failed to send organization notice', error),
      );
  }

  private notFound() {
    return new NotFoundException('Organization not found');
  }
}
