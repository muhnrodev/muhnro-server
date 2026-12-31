import { Module } from '@nestjs/common';
import { OrganizationOwnershipService } from './services/organization-ownership.service.js';

@Module({
  providers: [OrganizationOwnershipService],
  exports: [OrganizationOwnershipService],
})
export class OrganizationOwnershipModule {}
