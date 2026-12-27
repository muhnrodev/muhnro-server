import { Controller, Delete, Get, Request, UseGuards } from '@nestjs/common';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { GoogleAccountService } from '../services/google-account.service.js';

@Controller('user/identities')
@UseGuards(JwtAuthGuard)
export class IdentityController {
  constructor(private readonly googleAccountService: GoogleAccountService) {}

  @Get()
  async list(@Request() req) {
    return this.googleAccountService.list(req.user.id);
  }

  @Delete('google')
  async disconnectGoogle(@Request() req) {
    await this.googleAccountService.disconnect(req.user.id);
    return { success: true };
  }
}
