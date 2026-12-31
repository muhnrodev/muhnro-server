import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
  Request,
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import {
  clearAuthCookies,
  clearReactivationCookie,
  setAuthCookies,
} from '../auth.cookies.js';
import { AuthService } from '../auth.service.js';
import {
  DeactivateAccountDto,
  DeleteAccountDto,
} from '../dto/account-status.dto.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { getRequestContext } from '../request-context.js';
import { AccountStatusService } from '../services/account-status.service.js';

@Controller()
export class AccountStatusController {
  constructor(
    private readonly accountStatusService: AccountStatusService,
    private readonly authService: AuthService,
  ) {}

  @HttpCode(HttpStatus.OK)
  @Post('user/deactivate')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  async deactivate(
    @Body() body: DeactivateAccountDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.accountStatusService.deactivate(
      req.user.id,
      body.currentPassword,
      getRequestContext(req),
    );
    clearAuthCookies(res);

    return { success: true };
  }

  @HttpCode(HttpStatus.OK)
  @Post('user/delete')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard, JwtAuthGuard)
  async deleteAccount(
    @Body() body: DeleteAccountDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const result = await this.accountStatusService.scheduleDeletion(
      req.user.id,
      body,
      getRequestContext(req),
    );
    clearAuthCookies(res);

    return result;
  }

  @Get('auth/reactivate')
  async getDeactivatedUser(@Request() req) {
    const { displayName, deletionDate } =
      await this.accountStatusService.getDeactivatedUser(
        req.cookies?.reactivate_token,
      );
    return { displayName, deletionDate };
  }

  @HttpCode(HttpStatus.OK)
  @Post('auth/reactivate')
  async reactivate(@Request() req, @Res({ passthrough: true }) res: Response) {
    const context = getRequestContext(req);
    const { id, signInMethod } = await this.accountStatusService.reactivate(
      req.cookies?.reactivate_token,
      context,
    );
    const { user, ...tokens } = await this.authService.login(
      id,
      signInMethod,
      context,
    );

    clearReactivationCookie(res);
    setAuthCookies(res, tokens);

    return { success: true, user };
  }
}
