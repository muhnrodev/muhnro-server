import {
  Body,
  Controller,
  Get,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { UserService } from './user.service.js';
import { CreateUserDto } from './dto/create-user.dto.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { NotificationPreferenceDto } from './dto/notification_preference.dto.js';
import { PrivacySettingsDto } from './dto/privacy_settings.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UserRole } from '../../generated/prisma/enums.js';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

  @Post()
  async registerUser(@Body() createUserDto: CreateUserDto) {
    return this.userService.createUser({
      ...createUserDto,
      role: UserRole.USER,
    });
  }

  @UseGuards(JwtAuthGuard)
  @Post('password')
  async changePassword(@Request() req, @Body() body: ChangePasswordDto) {
    return this.userService.changePassword(
      req.user.id,
      req.user.sessionId,
      body.currentPassword,
      body.newPassword,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  async getProfile(@Request() req) {
    return this.userService.getUserById(req.user.id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('notifications')
  async updateNotifications(
    @Request() req,
    @Body() notificationPreferenceDto: NotificationPreferenceDto,
  ) {
    return this.userService.updateNotificationPreferences(
      req.user.id,
      notificationPreferenceDto,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('privacy')
  async updatePrivacySettings(
    @Request() req,
    @Body() privacySettingsDto: PrivacySettingsDto,
  ) {
    return this.userService.updatePrivacySettings(
      req.user.id,
      privacySettingsDto,
    );
  }
}
