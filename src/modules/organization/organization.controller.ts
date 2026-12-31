import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Request,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { OptionalJwtAuthGuard } from '../auth/guards/optional-jwt-auth.guard.js';
import {
  CreateOrganizationDto,
  JoinOrganizationDto,
  UpdateJoinSettingsDto,
  UpdateOrganizationDto,
} from './dto/organization.dto.js';
import { OrganizationDetailsService } from './services/organization-details.service.js';
import { OrganizationJoinRequestService } from './services/organization-join-request.service.js';
import { OrganizationJoinSettingsService } from './services/organization-join-settings.service.js';
import { OrganizationJoinService } from './services/organization-join.service.js';
import { OrganizationService } from './services/organization.service.js';

const LOGO_MAX_BYTES = 5 * 1024 * 1024;

@Controller('organizations')
export class OrganizationController {
  constructor(
    private readonly organizations: OrganizationService,
    private readonly details: OrganizationDetailsService,
    private readonly joining: OrganizationJoinService,
    private readonly joinRequests: OrganizationJoinRequestService,
    private readonly joinSettings: OrganizationJoinSettingsService,
  ) {}

  @Get()
  @UseGuards(JwtAuthGuard)
  listMine(@Request() req) {
    return this.organizations.listMine(req.user.id);
  }

  @Post()
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  create(@Body() body: CreateOrganizationDto, @Request() req) {
    return this.organizations.create(body, req.user.id);
  }

  @Get('usernames/:username')
  @Throttle({ default: { limit: 20, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard)
  checkUsername(@Param('username') username: string) {
    return this.organizations.checkUsername(username);
  }

  @Get('join/:code')
  @Throttle({ default: { limit: 20, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, OptionalJwtAuthGuard)
  previewJoin(@Param('code') code: string, @Request() req) {
    return this.joining.preview(code, req.user?.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('join/:code')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  join(
    @Param('code') code: string,
    @Body() body: JoinOrganizationDto,
    @Request() req,
  ) {
    return this.joining.join(code, body.joinedVia, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Delete('requests/:id')
  @UseGuards(JwtAuthGuard)
  cancelRequest(@Param('id', ParseUUIDPipe) id: string, @Request() req) {
    return this.joining.cancelRequest(id, req.user.id);
  }

  @Get(':username')
  @UseGuards(JwtAuthGuard)
  get(@Param('username') username: string, @Request() req) {
    return this.organizations.get(username, req.user.id);
  }

  @Patch(':username')
  @UseGuards(JwtAuthGuard)
  update(
    @Param('username') username: string,
    @Body() body: UpdateOrganizationDto,
    @Request() req,
  ) {
    return this.details.update(username, body, req.user.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':username/logo')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  @UseInterceptors(
    FileInterceptor('file', { limits: { fileSize: LOGO_MAX_BYTES } }),
  )
  setLogo(
    @Param('username') username: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Request() req,
  ) {
    return this.details.setLogo(username, file, req.user.id);
  }

  @Delete(':username/logo')
  @UseGuards(JwtAuthGuard)
  removeLogo(@Param('username') username: string, @Request() req) {
    return this.details.removeLogo(username, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post(':username/leave')
  @UseGuards(JwtAuthGuard)
  leave(@Param('username') username: string, @Request() req) {
    return this.organizations.leave(username, req.user.id);
  }

  @Get(':username/joining')
  @UseGuards(JwtAuthGuard)
  getJoinSettings(@Param('username') username: string, @Request() req) {
    return this.joinSettings.get(username, req.user.id);
  }

  @Patch(':username/joining')
  @UseGuards(JwtAuthGuard)
  updateJoinSettings(
    @Param('username') username: string,
    @Body() body: UpdateJoinSettingsDto,
    @Request() req,
  ) {
    return this.joinSettings.update(username, body, req.user.id);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':username/joining/code')
  @UseGuards(JwtAuthGuard)
  replaceJoinCode(@Param('username') username: string, @Request() req) {
    return this.joinSettings.replaceCode(username, req.user.id);
  }

  @Get(':username/requests')
  @UseGuards(JwtAuthGuard)
  listJoinRequests(@Param('username') username: string, @Request() req) {
    return this.joinRequests.list(username, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post(':username/requests/:id/approve')
  @UseGuards(JwtAuthGuard)
  approveJoinRequest(
    @Param('username') username: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req,
  ) {
    return this.joinRequests.approve(username, id, req.user.id);
  }

  @HttpCode(HttpStatus.NO_CONTENT)
  @Post(':username/requests/:id/decline')
  @UseGuards(JwtAuthGuard)
  declineJoinRequest(
    @Param('username') username: string,
    @Param('id', ParseUUIDPipe) id: string,
    @Request() req,
  ) {
    return this.joinRequests.decline(username, id, req.user.id);
  }
}
