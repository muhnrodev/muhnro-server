import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Request,
  UseGuards,
} from '@nestjs/common';
import { AdminGuard } from '../../auth/guards/admin.guard.js';
import { JwtAuthGuard } from '../../auth/guards/jwt-auth.guard.js';
import {
  ChangeOwnerDto,
  ListOrganizationsQueryDto,
  SuspendOrganizationDto,
} from '../dto/organization-admin.dto.js';
import { OrganizationAdminService } from './organization-admin.service.js';

@Controller('admin/organizations')
@UseGuards(JwtAuthGuard, AdminGuard)
export class OrganizationAdminController {
  constructor(private readonly organizations: OrganizationAdminService) {}

  @Get()
  list(@Query() query: ListOrganizationsQueryDto) {
    return this.organizations.list(query);
  }

  @Get(':id')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.organizations.get(id);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/owner')
  changeOwner(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ChangeOwnerDto,
    @Request() req,
  ) {
    return this.organizations.changeOwner(id, body.userId, req.user);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/suspend')
  suspend(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SuspendOrganizationDto,
    @Request() req,
  ) {
    return this.organizations.suspend(id, body.reason, req.user);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/reactivate')
  reactivate(@Param('id', ParseUUIDPipe) id: string, @Request() req) {
    return this.organizations.reactivate(id, req.user);
  }
}
