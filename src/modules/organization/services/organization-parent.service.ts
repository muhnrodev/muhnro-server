import { ConflictException, HttpStatus, Injectable } from '@nestjs/common';
import {
  OrganizationEventType,
  OrganizationInviteStatus,
  OrganizationRole,
} from '../../../generated/prisma/enums.js';
import {
  dependentInviteAcceptedEmail,
  dependentInviteDeclinedEmail,
  parentJoinedEmail,
  parentLeftEmail,
} from '../../../infrastructure/email/email.template.js';
import {
  PrismaService,
  type TxClient,
} from '../../../prisma/prisma.service.js';
import { UserService } from '../../user/user.service.js';
import { OrganizationAccessService } from './organization-access.service.js';
import { OrganizationEventService } from './organization-event.service.js';
import { OrganizationNoticeService } from './organization-notice.service.js';
import { OrganizationPlacementService } from './organization-placement.service.js';
import {
  LEVEL_LIMIT,
  OrganizationTreeService,
} from './organization-tree.service.js';

const PARENT = {
  id: true,
  name: true,
  username: true,
  logo: true,
  members: {
    where: { role: OrganizationRole.OWNER },
    select: { user: { select: { displayName: true } } },
  },
} as const;

@Injectable()
export class OrganizationParentService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: OrganizationAccessService,
    private readonly tree: OrganizationTreeService,
    private readonly placement: OrganizationPlacementService,
    private readonly events: OrganizationEventService,
    private readonly notices: OrganizationNoticeService,
    private readonly userService: UserService,
  ) {}

  async get(username: string, userId: string) {
    const organization = await this.access.getManaged(username, userId);
    const ancestors = await this.tree.getAncestors(organization.id);
    const level = ancestors.length + 1;

    const [descendants, parent, invites] = await Promise.all([
      this.tree.getDescendants(organization.id, level),
      organization.parentId
        ? this.prisma.organization.findUnique({
            where: { id: organization.parentId },
            select: PARENT,
          })
        : null,
      this.prisma.dependentInvite.findMany({
        where: {
          dependentId: organization.id,
          status: OrganizationInviteStatus.PENDING,
        },
        select: {
          id: true,
          message: true,
          sentAt: true,
          invitedBy: { select: { displayName: true } },
          parent: { select: PARENT },
        },
        orderBy: { sentAt: 'desc' },
      }),
    ]);
    const shape = ({ members, ...rest }: NonNullable<typeof parent>) => ({
      ...rest,
      ownerName: members[0]?.user.displayName ?? null,
    });

    return {
      level,
      levelLimit: LEVEL_LIMIT,
      parent: parent && shape(parent),
      parentJoinedAt: organization.parentJoinedAt,
      ancestors,
      dependentCount: descendants.length,
      lowestLevel: Math.max(level, ...descendants.map((item) => item.level)),
      invites: invites.map(({ parent, invitedBy, ...invite }) => ({
        ...invite,
        invitedByName: invitedBy?.displayName ?? null,
        parent: shape(parent),
      })),
    };
  }

  async accept(
    username: string,
    inviteId: string,
    currentPassword: string,
    userId: string,
  ) {
    const dependent = await this.access.getOwned(username, userId);
    await this.userService.assertPassword(userId, currentPassword);

    const { parent, descendants } = await this.placement.changeTree(
      async (tx) => {
        const parent = await this.answer(
          tx,
          inviteId,
          dependent.id,
          userId,
          OrganizationInviteStatus.ACCEPTED,
        );
        const { descendants } = await this.placement.check(
          parent.id,
          dependent.id,
          tx,
        );

        await tx.organization.update({
          where: { id: dependent.id },
          data: { parentId: parent.id, parentJoinedAt: new Date() },
        });
        await tx.dependentInvite.updateMany({
          where: {
            dependentId: dependent.id,
            status: OrganizationInviteStatus.PENDING,
          },
          data: {
            status: OrganizationInviteStatus.CANCELLED,
            respondedAt: new Date(),
          },
        });
        await this.events.record(
          {
            organizationId: dependent.id,
            actorId: userId,
            eventType: OrganizationEventType.PARENT_JOINED,
            details: { organizationId: parent.id },
          },
          tx,
        );
        await this.events.record(
          {
            organizationId: parent.id,
            actorId: userId,
            eventType: OrganizationEventType.DEPENDENT_ADDED,
            details: { organizationId: dependent.id },
          },
          tx,
        );
        return { parent, descendants };
      },
    );

    const names = { parent: parent.name, dependent: dependent.name };
    await this.notices.sendToManagers(
      parent.id,
      dependentInviteAcceptedEmail({
        ...names,
        parentUsername: parent.username,
      }),
    );
    await this.notices.sendToMembers(dependent.id, parentJoinedEmail(names));
    await this.notices.sendToOwners(
      descendants.map(({ id }) => id),
      parentJoinedEmail(names),
    );
  }

  async decline(username: string, inviteId: string, userId: string) {
    const dependent = await this.access.getOwned(username, userId);
    const parent = await this.prisma.$transaction((tx) =>
      this.answer(
        tx,
        inviteId,
        dependent.id,
        userId,
        OrganizationInviteStatus.DECLINED,
      ),
    );

    await this.notices.sendToManagers(
      parent.id,
      dependentInviteDeclinedEmail({
        parent: parent.name,
        dependent: dependent.name,
      }),
    );
  }

  async leave(username: string, userId: string) {
    const dependent = await this.access.getOwned(username, userId);

    const parent = await this.placement.changeTree(async (tx) => {
      const { parent } = await tx.organization.findUniqueOrThrow({
        where: { id: dependent.id },
        select: { parent: { select: { id: true, name: true } } },
      });
      if (!parent) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          code: 'NO_PARENT',
          message: `${dependent.name} doesn’t have a parent organization.`,
        });
      }

      await tx.organization.update({
        where: { id: dependent.id },
        data: { parentId: null, parentJoinedAt: null },
      });
      await this.events.recordSplit(parent.id, dependent.id, userId, tx);
      return parent;
    });

    await this.notices.sendToManagers(
      parent.id,
      parentLeftEmail({ parent: parent.name, dependent: dependent.name }),
    );
  }

  private async answer(
    tx: TxClient,
    id: string,
    dependentId: string,
    userId: string,
    status: OrganizationInviteStatus,
  ) {
    const { count } = await tx.dependentInvite.updateMany({
      where: { id, dependentId, status: OrganizationInviteStatus.PENDING },
      data: { status, respondedAt: new Date(), respondedById: userId },
    });
    if (count === 0) {
      throw new ConflictException({
        statusCode: HttpStatus.CONFLICT,
        code: 'INVITE_ANSWERED',
        message: 'This invitation was cancelled or already answered.',
      });
    }

    const { parent } = await tx.dependentInvite.findUniqueOrThrow({
      where: { id },
      select: { parent: { select: { id: true, name: true, username: true } } },
    });
    return parent;
  }
}
