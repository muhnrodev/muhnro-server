import {
  ConflictException,
  ForbiddenException,
  HttpStatus,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { OrganizationRole } from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import { OrganizationTreeService } from './organization-tree.service.js';

export const MANAGER_ROLES: OrganizationRole[] = [
  OrganizationRole.OWNER,
  OrganizationRole.ADMIN,
];

@Injectable()
export class OrganizationAccessService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tree: OrganizationTreeService,
  ) {}

  async getAccess(username: string, userId: string) {
    const found = await this.prisma.organization.findUnique({
      where: { username: username.toLowerCase() },
      select: {
        id: true,
        name: true,
        username: true,
        logo: true,
        joinCode: true,
        isJoiningEnabled: true,
        requiresApproval: true,
        suspendedAt: true,
        parentId: true,
        parentJoinedAt: true,
        members: {
          where: { userId },
          select: { id: true, role: true, joinedAt: true },
        },
      },
    });
    if (!found) throw this.notFound();

    const { members, ...organization } = found;
    const membership = members[0] ?? null;
    const isDirectManager =
      membership !== null && MANAGER_ROLES.includes(membership.role);
    const ancestors = await this.tree.getAncestors(organization.id);
    const managedThrough = isDirectManager
      ? null
      : await this.findManagedAncestor(
          ancestors.map(({ id }) => id),
          userId,
        );
    if (!membership && !managedThrough) throw this.notFound();

    return {
      organization,
      membership,
      ancestors,
      managedThrough,
      isDirectManager,
      canManage: isDirectManager || managedThrough !== null,
    };
  }

  async getManaged(username: string, userId: string) {
    const { organization, canManage } = await this.getAccess(username, userId);
    if (!canManage) {
      throw this.notAllowed(
        `Only ${organization.name}’s owner and admins can do that.`,
      );
    }
    return organization;
  }

  async getOpenManaged(username: string, userId: string) {
    const organization = await this.getManaged(username, userId);
    if (organization.suspendedAt) throw this.suspended(organization.name);
    return organization;
  }

  async getDirectlyManaged(username: string, userId: string) {
    const { organization, isDirectManager } = await this.getAccess(
      username,
      userId,
    );
    if (!isDirectManager) {
      throw this.notAllowed(
        `Only ${organization.name}’s own owner and admins can do that.`,
      );
    }
    return organization;
  }

  async getOwned(username: string, userId: string) {
    const { organization, membership } = await this.getAccess(username, userId);
    if (membership?.role !== OrganizationRole.OWNER) {
      throw this.notAllowed(`Only ${organization.name}’s owner can do that.`);
    }
    return organization;
  }

  private async findManagedAncestor(ancestorIds: string[], userId: string) {
    if (ancestorIds.length === 0) return null;

    const memberships = await this.prisma.organizationMember.findMany({
      where: {
        userId,
        organizationId: { in: ancestorIds },
        role: { in: MANAGER_ROLES },
      },
      select: { organization: { select: { id: true, name: true } } },
    });

    return (
      memberships
        .map(({ organization }) => organization)
        .sort((a, b) => ancestorIds.indexOf(b.id) - ancestorIds.indexOf(a.id))
        .at(0)?.name ?? null
    );
  }

  private notFound() {
    return new NotFoundException('Organization not found');
  }

  private notAllowed(message: string) {
    return new ForbiddenException({
      statusCode: HttpStatus.FORBIDDEN,
      code: 'NOT_ALLOWED',
      message,
    });
  }

  private suspended(name: string) {
    return new ConflictException({
      statusCode: HttpStatus.CONFLICT,
      code: 'ORGANIZATION_SUSPENDED',
      message: `${name} is suspended, so nobody new can join.`,
    });
  }
}
