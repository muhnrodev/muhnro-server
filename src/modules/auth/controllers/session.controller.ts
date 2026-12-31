import {
  Controller,
  Delete,
  Get,
  Param,
  ParseUUIDPipe,
  Request,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { SessionService } from '../services/session.service.js';

@UseGuards(JwtAuthGuard)
@Controller('auth')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Get('sessions')
  async listSessions(@Request() req) {
    return this.sessionService.listSessions(req.user.id, req.user.sessionId);
  }

  @Get('sessions/:id')
  async getSession(@Request() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.sessionService.getSession(req.user.id, id, req.user.sessionId);
  }

  @Delete('sessions/:id')
  async revokeSession(@Request() req, @Param('id', ParseUUIDPipe) id: string) {
    await this.sessionService.revokeSession(
      req.user.id,
      id,
      req.user.sessionId,
    );
    return { success: true };
  }

  @Delete('sessions')
  async revokeOtherSessions(@Request() req) {
    const revoked = await this.sessionService.revokeOtherSessions(
      req.user.id,
      req.user.sessionId,
    );
    return { success: true, revoked };
  }

  @Get('logins')
  async listRecentLogins(@Request() req) {
    return this.sessionService.listRecentLogins(req.user.id);
  }
}
