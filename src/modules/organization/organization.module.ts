import { Module } from '@nestjs/common';
import { MediaModule } from '../media/media.module.js';
import { UserModule } from '../user/user.module.js';
import { OrganizationAdminController } from './organization-admin/organization-admin.controller.js';
import { OrganizationAdminService } from './organization-admin/organization-admin.service.js';
import { OrganizationHierarchyController } from './organization-hierarchy.controller.js';
import { OrganizationController } from './organization.controller.js';
import { OrganizationAccessService } from './services/organization-access.service.js';
import { OrganizationDependentService } from './services/organization-dependent.service.js';
import { OrganizationDetailsService } from './services/organization-details.service.js';
import { OrganizationEventService } from './services/organization-event.service.js';
import { OrganizationJoinRequestService } from './services/organization-join-request.service.js';
import { OrganizationJoinSettingsService } from './services/organization-join-settings.service.js';
import { OrganizationJoinService } from './services/organization-join.service.js';
import { OrganizationNoticeService } from './services/organization-notice.service.js';
import { OrganizationParentService } from './services/organization-parent.service.js';
import { OrganizationPlacementService } from './services/organization-placement.service.js';
import { OrganizationTreeService } from './services/organization-tree.service.js';
import { OrganizationService } from './services/organization.service.js';

@Module({
  imports: [MediaModule, UserModule],
  controllers: [
    OrganizationAdminController,
    OrganizationController,
    OrganizationHierarchyController,
  ],
  providers: [
    OrganizationAdminService,
    OrganizationAccessService,
    OrganizationDependentService,
    OrganizationDetailsService,
    OrganizationEventService,
    OrganizationJoinRequestService,
    OrganizationJoinSettingsService,
    OrganizationJoinService,
    OrganizationNoticeService,
    OrganizationParentService,
    OrganizationPlacementService,
    OrganizationService,
    OrganizationTreeService,
  ],
})
export class OrganizationModule {}
