import { Injectable } from '@nestjs/common';
import { OrganizationEventType } from '../../../generated/prisma/enums.js';
import { PrismaService } from '../../../prisma/prisma.service.js';
import type { UpdateJoinSettingsDto } from '../dto/organization.dto.js';
import { OrganizationAccessService } from './organization-access.service.js';
import { OrganizationEventService } from './organization-event.service.js';
import { createJoinCode } from '../organization-join-code.js';

const SETTINGS = {
  joinCode: true,
  isJoiningEnabled: true,
  requiresApproval: true,
} as const;

@Injectable()
export class OrganizationJoinSettingsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: OrganizationAccessService,
    private readonly events: OrganizationEventService,
  ) {}

  async get(username: string, managerId: string) {
    const { name, joinCode, isJoiningEnabled, requiresApproval } =
      await this.access.getManaged(username, managerId);

    return { name, joinCode, isJoiningEnabled, requiresApproval };
  }

  async update(
    username: string,
    { isJoiningEnabled, requiresApproval }: UpdateJoinSettingsDto,
    managerId: string,
  ) {
    return this.save(
      username,
      { isJoiningEnabled, requiresApproval },
      OrganizationEventType.JOIN_SETTINGS_CHANGED,
      managerId,
    );
  }

  async replaceCode(username: string, managerId: string) {
    return this.save(
      username,
      { joinCode: createJoinCode() },
      OrganizationEventType.JOIN_CODE_REPLACED,
      managerId,
    );
  }

  private async save(
    username: string,
    data: Partial<UpdateJoinSettingsDto> & { joinCode?: string },
    eventType: OrganizationEventType,
    managerId: string,
  ) {
    const { id, name } = await this.access.getManaged(username, managerId);

    const settings = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.organization.update({
        where: { id },
        data,
        select: SETTINGS,
      });
      await this.events.record(
        { organizationId: id, actorId: managerId, eventType },
        tx,
      );
      return updated;
    });

    return { name, ...settings };
  }
}
