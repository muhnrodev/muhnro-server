import { Module } from '@nestjs/common';
import { OrganizationAdminController } from './organization-admin/organization-admin.controller.js';
import { OrganizationAdminService } from './organization-admin/organization-admin.service.js';
import { OrganizationEventService } from './organization-event.service.js';
import { OrganizationOwnershipService } from './organization-ownership.service.js';
import { OrganizationTreeService } from './organization-tree.service.js';

@Module({
  controllers: [OrganizationAdminController],
  providers: [
    OrganizationAdminService,
    OrganizationEventService,
    OrganizationOwnershipService,
    OrganizationTreeService,
  ],
  exports: [OrganizationOwnershipService],
})
export class OrganizationModule {}
