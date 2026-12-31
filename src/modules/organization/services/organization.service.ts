import {
  ConflictException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '../../../generated/prisma/client.js';
import {
  OrganizationEventType,
  OrganizationInviteStatus,
  OrganizationJoinMethod,
  OrganizationJoinRequestStatus,
  OrganizationRole,
} from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { CreateOrganizationDto } from '../dto/organization.dto.js';
import {
  MANAGER_ROLES,
  OrganizationAccessService,
} from './organization-access.service.js';
import { OrganizationEventService } from './organization-event.service.js';
import { OrganizationTreeService } from './organization-tree.service.js';
import { createJoinCode } from '../organization-join-code.js';

const RESERVED_USERNAMES = [
  'admin',
  'help',
  'invite',
  'join',
  'muhnro',
  'new',
  'requests',
  'silban',
  'support',
  'usernames',
];

const SUMMARY = { id: true, name: true, username: true, logo: true } as const;

@Injectable()
export class OrganizationService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: OrganizationAccessService,
    private readonly tree: OrganizationTreeService,
    private readonly events: OrganizationEventService,
  ) {}

  async listMine(userId: string) {
    const [memberships, requests] = await Promise.all([
      this.prisma.organizationMember.findMany({
        where: { userId },
        select: { role: true, organization: { select: SUMMARY } },
        orderBy: { organization: { name: 'asc' } },
      }),
      this.prisma.organizationJoinRequest.findMany({
        where: { userId, status: OrganizationJoinRequestStatus.PENDING },
        select: {
          id: true,
          requestedAt: true,
          organization: { select: SUMMARY },
        },
        orderBy: { organization: { name: 'asc' } },
      }),
    ]);

    return {
      organizations: memberships.map(({ role, organization }) => ({
        ...organization,
        role,
      })),
      requests,
    };
  }

  async get(username: string, userId: string) {
    const { organization, membership, ancestors, managedThrough, canManage } =
      await this.access.getAccess(username, userId);
    const organizationId = organization.id;
    const level = ancestors.length + 1;

    const [memberCount, managers, descendants, pendingRequests, parentInvites] =
      await Promise.all([
        this.prisma.organizationMember.count({ where: { organizationId } }),
        this.prisma.organizationMember.findMany({
          where: {
            organizationId,
            role: { in: MANAGER_ROLES },
            user: { isActive: true },
          },
          select: {
            role: true,
            user: { select: { id: true, displayName: true } },
          },
          orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }],
        }),
        this.tree.getDescendants(organizationId, level),
        canManage
          ? this.prisma.organizationJoinRequest.count({
              where: {
                organizationId,
                status: OrganizationJoinRequestStatus.PENDING,
              },
            })
          : 0,
        canManage
          ? this.prisma.dependentInvite.count({
              where: {
                dependentId: organizationId,
                status: OrganizationInviteStatus.PENDING,
              },
            })
          : 0,
      ]);

    return {
      id: organizationId,
      name: organization.name,
      username: organization.username,
      logo: organization.logo,
      isSuspended: organization.suspendedAt !== null,
      role: membership?.role ?? null,
      joinedAt: membership?.joinedAt ?? null,
      canManage,
      managedThrough,
      level,
      parentName: ancestors.at(-1)?.name ?? null,
      dependentCount: descendants.length,
      memberCount,
      pendingRequests,
      parentInvites,
      managers: managers.map(({ role, user }) => ({ ...user, role })),
    };
  }

  async checkUsername(username: string) {
    return { isAvailable: !(await this.isTaken(username.toLowerCase())) };
  }

  async create({ name, username }: CreateOrganizationDto, userId: string) {
    if (await this.isTaken(username)) throw this.usernameTaken();

    try {
      return await this.prisma.$transaction(async (tx) => {
        const organization = await tx.organization.create({
          data: {
            name,
            username,
            joinCode: createJoinCode(),
            members: {
              create: {
                userId,
                role: OrganizationRole.OWNER,
                joinedVia: OrganizationJoinMethod.CREATED,
              },
            },
          },
          select: SUMMARY,
        });
        await this.events.record(
          {
            organizationId: organization.id,
            actorId: userId,
            eventType: OrganizationEventType.CREATED,
          },
          tx,
        );

        return { ...organization, role: OrganizationRole.OWNER };
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002' &&
        (await this.isTaken(username))
      ) {
        throw this.usernameTaken();
      }
      throw error;
    }
  }

  async leave(username: string, userId: string) {
    const { membership, organization } = await this.access.getAccess(
      username,
      userId,
    );
    if (!membership) throw new NotFoundException('Organization not found');

    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.organizationMember.deleteMany({
        where: { id: membership.id, role: { not: OrganizationRole.OWNER } },
      });
      if (count === 0) {
        throw new ConflictException({
          statusCode: HttpStatus.CONFLICT,
          code: 'OWNS_ORGANIZATION',
          message: `You own ${organization.name}. It needs a new owner before you can leave.`,
        });
      }
      await this.events.record(
        {
          organizationId: organization.id,
          actorId: userId,
          eventType: OrganizationEventType.MEMBER_LEFT,
          details: { userId },
        },
        tx,
      );
    });
  }

  async isTaken(username: string) {
    if (RESERVED_USERNAMES.includes(username)) return true;

    return (await this.prisma.organization.count({ where: { username } })) > 0;
  }

  private usernameTaken() {
    return new ConflictException({
      statusCode: HttpStatus.CONFLICT,
      code: 'USERNAME_TAKEN',
      message: 'That username is taken. Try another.',
    });
  }
}
