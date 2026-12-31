import { ConflictException, HttpStatus, Injectable } from '@nestjs/common';
import {
  PrismaService,
  type TxClient,
} from '../../../prisma/prisma.service.js';
import {
  LEVEL_LIMIT,
  OrganizationTreeService,
} from './organization-tree.service.js';

const TREE_LOCK = 'organization-tree';

@Injectable()
export class OrganizationPlacementService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly tree: OrganizationTreeService,
  ) {}

  async changeTree<Result>(change: (tx: TxClient) => Promise<Result>) {
    return this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${TREE_LOCK}))`;
      return change(tx);
    });
  }

  async check(
    parentId: string,
    dependentId: string,
    client: TxClient = this.prisma,
  ) {
    const select = {
      id: true,
      name: true,
      parentId: true,
      suspendedAt: true,
    } as const;
    const [parent, dependent] = [
      await client.organization.findUniqueOrThrow({
        where: { id: parentId },
        select,
      }),
      await client.organization.findUniqueOrThrow({
        where: { id: dependentId },
        select,
      }),
    ];

    if (parentId === dependentId) {
      throw this.refuse(
        'SAME_ORGANIZATION',
        'An organization can’t be its own dependent.',
      );
    }
    if (dependent.parentId === parentId) {
      throw this.refuse(
        'ALREADY_A_DEPENDENT',
        `${dependent.name} is already a dependent of ${parent.name}.`,
      );
    }

    const ancestors = await this.tree.getAncestors(parentId, client);
    if (ancestors.some(({ id }) => id === dependentId)) {
      throw this.refuse(
        'ABOVE_PARENT',
        `${dependent.name} is above ${parent.name}, so it can’t also be its dependent.`,
      );
    }
    if (dependent.parentId) {
      throw this.refuse(
        'HAS_PARENT',
        `${dependent.name} already has a parent organization. It has to leave that one first.`,
      );
    }
    for (const { name, suspendedAt } of [parent, dependent]) {
      if (suspendedAt) {
        throw this.refuse(
          'ORGANIZATION_SUSPENDED',
          `${name} is suspended, so this can’t be done right now.`,
        );
      }
    }

    const level = ancestors.length + 2;
    if (level > LEVEL_LIMIT) {
      throw this.refuse(
        'LEVEL_LIMIT',
        `${parent.name} is level ${LEVEL_LIMIT}, the lowest level, so it can’t have dependents.`,
      );
    }

    const descendants = await this.tree.getDescendants(
      dependentId,
      level,
      client,
    );
    const lowestLevel = Math.max(
      level,
      ...descendants.map((descendant) => descendant.level),
    );
    if (lowestLevel > LEVEL_LIMIT) {
      throw this.refuse(
        'LEVEL_LIMIT',
        `${dependent.name} has ${lowestLevel - level + 1} levels of its own. Under ${parent.name} it would reach level ${lowestLevel}, and the limit is ${LEVEL_LIMIT}.`,
      );
    }

    return { level, lowestLevel, descendants };
  }

  private refuse(code: string, message: string) {
    return new ConflictException({
      statusCode: HttpStatus.CONFLICT,
      code,
      message,
    });
  }
}
