import {
  Body,
  Controller,
  Get,
  Patch,
  Post,
  Request,
  UseGuards,
} from '@nestjs/common';
import { UserService } from './user.service.js';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard.js';
import { NotificationPreferenceDto } from './dto/notification_preference.dto.js';
import { PrivacySettingsDto } from './dto/privacy_settings.dto.js';
import { ChangePasswordDto } from './dto/change-password.dto.js';
import { UpdateNameDto, UpdateUsernameDto } from '../auth/dto/profile.dto.js';

@Controller('user')
export class UserController {
  constructor(private readonly userService: UserService) {}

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
  @Patch('name')
  async updateName(@Request() req, @Body() body: UpdateNameDto) {
    return this.userService.updateName(req.user.id, body.displayName);
  }

  @UseGuards(JwtAuthGuard)
  @Patch('username')
  async updateUsername(@Request() req, @Body() body: UpdateUsernameDto) {
    return this.userService.updateUsername(req.user.id, body.username);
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
