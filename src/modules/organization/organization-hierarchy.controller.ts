import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { AcceptParentDto, InviteDependentDto } from './dto/organization.dto.js';
import { OrganizationDependentService } from './services/organization-dependent.service.js';
import { OrganizationParentService } from './services/organization-parent.service.js';

@Controller('organizations/:username')
export class OrganizationHierarchyController {
  constructor(
    private readonly dependents: OrganizationDependentService,
    private readonly parents: OrganizationParentService,
  ) {}

  @Get('dependents')
  @UseGuards(JwtAuthGuard)
  listDependents(@Param('username') username: string, @Request() req) {
    return this.dependents.list(username, req.user.id);
  }

  @Get('dependents/preview/:target')
  @Throttle({ default: { limit: 20, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  previewDependent(
    @Param('username') username: string,
    @Param('target') target: string,
    @Request() req,
  ) {
    return this.dependents.previewInvite(username, target, req.user.id);
  }

  @Post('dependents/invites')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  inviteDependent(
    @Param('username') username: string,
    @Body() body: InviteDependentDto,
    @Request() req,
  ) {
    return this.dependents.invite(username, body, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('dependents/invites/:id')
  @UseGuards(JwtAuthGuard)
  cancelInvite(
    @Param('username') username: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req,
  ) {
    return this.dependents.cancelInvite(username, id, req.user.id);
  }

  @Get('dependents/:dependent')
  @UseGuards(JwtAuthGuard)
  getDependent(
    @Param('username') username: string,
    @Param('dependent') dependent: string,
    @Request() req,
  ) {
    return this.dependents.get(username, dependent, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('dependents/:dependent')
  @UseGuards(JwtAuthGuard)
  removeDependent(
    @Param('username') username: string,
    @Param('dependent') dependent: string,
    @Request() req,
  ) {
    return this.dependents.remove(username, dependent, req.user.id);
  }

  @Get('parent')
  @UseGuards(JwtAuthGuard)
  getParent(@Param('username') username: string, @Request() req) {
    return this.parents.get(username, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('parent/leave')
  @UseGuards(JwtAuthGuard)
  leaveParent(@Param('username') username: string, @Request() req) {
    return this.parents.leave(username, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('parent/invites/:id/accept')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  acceptParent(
    @Param('username') username: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: AcceptParentDto,
    @Request() req,
  ) {
    return this.parents.accept(username, id, body.currentPassword, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post('parent/invites/:id/decline')
  @UseGuards(JwtAuthGuard)
  declineParent(
    @Param('username') username: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req,
  ) {
    return this.parents.decline(username, id, req.user.id);
  }
}
