import { ConflictException, HttpStatus, Injectable } from '@nestjs/common';
import { OrganizationRole } from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';

@Injectable()
export class OrganizationOwnershipService {
  constructor(private readonly prisma: PrismaService) {}

  async assertOwnsNone(userId: string, message: (names: string) => string) {
    const owned = await this.prisma.organization.findMany({
      where: { members: { some: { userId, role: OrganizationRole.OWNER } } },
      select: { id: true, name: true },
      orderBy: { name: 'asc' },
    });
    if (owned.length === 0) return;

    throw new ConflictException({
      statusCode: HttpStatus.CONFLICT,
      code: 'OWNS_ORGANIZATION',
      message: message(owned.map(({ name }) => name).join(', ')),
      organizations: owned,
    });
  }
}
