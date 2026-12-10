import {
  Controller,
  Request,
  UseGuards,
  Get,
  Query,
  Post,
  Body,
  Patch,
  Param,
  ParseUUIDPipe,
  HttpCode,
  HttpStatus,
} from '@nestjs/common';
import { AdminGuard } from 'src/modules/auth/guards/admin.guard';
import { JwtAuthGuard } from 'src/modules/auth/guards/jwt-auth.guard';
import {
  ListUsersQueryDto,
  CreateStaffUserDto,
  UpdateStaffUserDto,
  ResetPasswordDto,
} from '../dto/admin-user.dto';
import { UserAdminService } from './user-admin.service';

@Controller('admin/users')
@UseGuards(JwtAuthGuard, AdminGuard)
export class UserAdminController {
  constructor(private readonly users: UserAdminService) {}

  @Get()
  list(@Query() query: ListUsersQueryDto) {
    return this.users.list(query);
  }

  @Post()
  create(@Body() body: CreateStaffUserDto, @Request() req) {
    return this.users.create(body, req.user);
  }

  @Patch(':id')
  update(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateStaffUserDto,
    @Request() req,
  ) {
    return this.users.update(id, body, req.user);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/reset-password')
  resetPassword(
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: ResetPasswordDto,
    @Request() req,
  ) {
    return this.users.resetPassword(id, body.password, req.user);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/deactivate')
  deactivate(@Param('id', ParseUUIDPipe) id: string, @Request() req) {
    return this.users.setActive(id, false, req.user);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/reactivate')
  reactivate(@Param('id', ParseUUIDPipe) id: string, @Request() req) {
    return this.users.setActive(id, true, req.user);
  }

  @HttpCode(HttpStatus.OK)
  @Post(':id/unlock')
  unlock(@Param('id', ParseUUIDPipe) id: string, @Request() req) {
    return this.users.unlock(id, req.user);
  }
}
