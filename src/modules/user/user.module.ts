import { Module } from '@nestjs/common';
import { UserController } from './user.controller.js';
import { UserService } from './user.service.js';
import { OrganizationOwnershipModule } from '../organization/organization-ownership.module.js';
import { EventService } from '../auth/services/event.service.js';
import { UserAdminService } from './user-admin/user-admin.service.js';
import { UserAdminController } from './user-admin/user-admin.controller.js';

@Module({
  imports: [OrganizationOwnershipModule],
  providers: [UserService, UserAdminService, EventService],
  controllers: [UserController, UserAdminController],
  exports: [UserService],
})
export class UserModule {}
