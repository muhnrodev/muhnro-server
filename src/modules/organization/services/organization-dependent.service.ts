import {
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import {
  OrganizationEventType,
  OrganizationInviteStatus,
  OrganizationJoinRequestStatus,
  OrganizationRole,
} from '../../../generated/prisma/enums.js';
import {
  dependentInvitedEmail,
  dependentRemovedEmail,
} from '../../../infrastructure/email/email.template.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { InviteDependentDto } from '../dto/organization.dto.js';
import { OrganizationAccessService } from './organization-access.service.js';
import { OrganizationEventService } from './organization-event.service.js';
import { OrganizationNoticeService } from './organization-notice.service.js';
import { OrganizationPlacementService } from './organization-placement.service.js';
import {
  LEVEL_LIMIT,
  OrganizationTreeService,
} from './organization-tree.service.js';

const NOTICE_GAP_MS = 24 * 60 * 60 * 1000;
const EVENT_LIMIT = 10;
const SUMMARY = { id: true, name: true, username: true, logo: true } as const;

@Injectable()
export class OrganizationDependentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: OrganizationAccessService,
    private readonly tree: OrganizationTreeService,
    private readonly placement: OrganizationPlacementService,
    private readonly events: OrganizationEventService,
    private readonly notices: OrganizationNoticeService,
  ) {}

  async list(username: string, userId: string) {
    const { id } = await this.access.getManaged(username, userId);
    const ancestors = await this.tree.getAncestors(id);
    const level = ancestors.length + 1;
    const dependents = await this.tree.getDescendants(id, level);

    const [members, invites] = await Promise.all([
      this.prisma.organizationMember.groupBy({
        by: ['organizationId'],
        where: {
          organizationId: { in: dependents.map((dependent) => dependent.id) },
        },
        _count: true,
      }),
      this.prisma.dependentInvite.findMany({
        where: { parentId: id, status: OrganizationInviteStatus.PENDING },
        select: { id: true, sentAt: true, dependent: { select: SUMMARY } },
        orderBy: { sentAt: 'desc' },
      }),
    ]);
    const memberCounts = new Map(
      members.map(({ organizationId, _count }) => [organizationId, _count]),
    );

    return {
      level,
      levelLimit: LEVEL_LIMIT,
      dependents: dependents.map((dependent) => ({
        ...dependent,
        memberCount: memberCounts.get(dependent.id) ?? 0,
      })),
      invites: invites.map(({ dependent, ...invite }) => ({
        ...invite,
        organization: dependent,
      })),
    };
  }

  async get(username: string, dependentUsername: string, userId: string) {
    const organization = await this.access.getManaged(username, userId);
    const dependent = await this.prisma.organization.findUnique({
      where: { username: dependentUsername.toLowerCase() },
      select: {
        ...SUMMARY,
        parentId: true,
        parentJoinedAt: true,
        suspendedAt: true,
        members: {
          where: { role: OrganizationRole.OWNER },
          select: { user: { select: { displayName: true } } },
        },
        _count: {
          select: {
            members: true,
            joinRequests: {
              where: { status: OrganizationJoinRequestStatus.PENDING },
            },
          },
        },
      },
    });
    const ancestors = dependent
      ? await this.tree.getAncestors(dependent.id)
      : [];
    if (!dependent || !ancestors.some(({ id }) => id === organization.id)) {
      throw this.notFound();
    }

    const level = ancestors.length + 1;
    const [descendants, events] = await Promise.all([
      this.tree.getDescendants(dependent.id, level),
      this.events.list(dependent.id, EVENT_LIMIT),
    ]);

    return {
      id: dependent.id,
      name: dependent.name,
      username: dependent.username,
      logo: dependent.logo,
      isSuspended: dependent.suspendedAt !== null,
      isDirect: dependent.parentId === organization.id,
      joinedParentAt: dependent.parentJoinedAt,
      ownerName: dependent.members[0]?.user.displayName ?? null,
      memberCount: dependent._count.members,
      pendingRequests: dependent._count.joinRequests,
      level,
      levelLimit: LEVEL_LIMIT,
      ancestors,
      dependentCount: descendants.length,
      lowestLevel: Math.max(level, ...descendants.map((item) => item.level)),
      events,
    };
  }

  async previewInvite(username: string, target: string, userId: string) {
    const parent = await this.access.getDirectlyManaged(username, userId);
    const dependent = await this.findTarget(target);
    const { level, lowestLevel, descendants } = await this.placement.check(
      parent.id,
      dependent.id,
    );

    return {
      ...dependent,
      level,
      lowestLevel,
      dependentCount: descendants.length,
    };
  }

  async invite(
    username: string,
    { username: target, message }: InviteDependentDto,
    userId: string,
  ) {
    const parent = await this.access.getDirectlyManaged(username, userId);
    const dependent = await this.findTarget(target);
    const pair = { parentId: parent.id, dependentId: dependent.id };

    const { invite, shouldNotify } = await this.placement.changeTree(
      async (tx) => {
        await this.placement.check(parent.id, dependent.id, tx);

        const [pending, recent] = [
          await tx.dependentInvite.count({
            where: { ...pair, status: OrganizationInviteStatus.PENDING },
          }),
          await tx.dependentInvite.count({
            where: {
              ...pair,
              sentAt: { gt: new Date(Date.now() - NOTICE_GAP_MS) },
            },
          }),
        ];
        if (pending > 0) {
          throw new ConflictException({
            statusCode: HttpStatus.CONFLICT,
            code: 'ALREADY_INVITED',
            message: `You already invited ${dependent.name}. Its owner hasn’t answered yet.`,
          });
        }

        const invite = await tx.dependentInvite.create({
          data: { ...pair, message: message || null, invitedById: userId },
          select: {
            id: true,
            invitedBy: { select: { displayName: true } },
          },
        });
        await this.events.record(
          {
            organizationId: parent.id,
            actorId: userId,
            eventType: OrganizationEventType.DEPENDENT_INVITED,
            details: { organizationId: dependent.id },
          },
          tx,
        );
        return { invite, shouldNotify: recent === 0 };
      },
    );

    if (shouldNotify) {
      await this.notices.sendToOwners(
        [dependent.id],
        dependentInvitedEmail({
          parent: parent.name,
          dependent: dependent.name,
          dependentUsername: dependent.username,
          invitedBy: invite.invitedBy?.displayName ?? parent.name,
          message,
        }),
      );
    }

    return { id: invite.id };
  }

  async cancelInvite(username: string, id: string, userId: string) {
    const parent = await this.access.getDirectlyManaged(username, userId);
    const { count } = await this.prisma.dependentInvite.updateMany({
      where: {
        id,
        parentId: parent.id,
        status: OrganizationInviteStatus.PENDING,
      },
      data: {
        status: OrganizationInviteStatus.CANCELLED,
        respondedAt: new Date(),
        respondedById: userId,
      },
    });
    if (count === 0) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'INVITE_ANSWERED',
        message: 'This invitation isn’t waiting any more.',
      });
    }
  }

  async remove(username: string, dependentUsername: string, userId: string) {
    const parent = await this.access.getDirectlyManaged(username, userId);

    const dependent = await this.placement.changeTree(async (tx) => {
      const dependent = await tx.organization.findFirst({
        where: {
          username: dependentUsername.toLowerCase(),
          parentId: parent.id,
        },
        select: { id: true, name: true },
      });
      if (!dependent) throw this.notFound();

      await tx.organization.update({
        where: { id: dependent.id },
        data: { parentId: null, parentJoinedAt: null },
      });
      await this.events.recordSplit(parent.id, dependent.id, userId, tx);
      return dependent;
    });

    await this.notices.sendToManagers(
      dependent.id,
      dependentRemovedEmail({ parent: parent.name, dependent: dependent.name }),
    );
  }

  private async findTarget(username: string) {
    const organization = await this.prisma.organization.findUnique({
      where: { username: username.toLowerCase() },
      select: SUMMARY,
    });
    if (!organization) {
      throw new NotFoundException({
        statusCode: HttpStatus.NOT_FOUND,
        code: 'USERNAME_NOT_FOUND',
        message: 'No organization uses this username. Check it with its owner.',
      });
    }
    return organization;
  }

  private notFound() {
    return new NotFoundException('Dependent not found');
  }
}
