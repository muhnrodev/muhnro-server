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
  Res,
  UseGuards,
} from '@nestjs/common';
import { Throttle, ThrottlerGuard } from '@nestjs/throttler';
import type { Response } from 'express';
import { clearPasskeyCookie, setPasskeyCookie } from '../auth.cookies.js';
import {
  AddPasskeyDto,
  RenamePasskeyDto,
  StartPasskeyDto,
} from '../dto/passkey.dto.js';
import { JwtAuthGuard } from '../guards/jwt-auth.guard.js';
import { getRequestContext } from '../request-context.js';
import { PasskeyService } from '../services/passkey.service.js';

@Controller('auth/passkeys')
@UseGuards(JwtAuthGuard)
export class PasskeyController {
  constructor(private readonly passkeyService: PasskeyService) {}

  @Get()
  async list(@Request() req) {
    return this.passkeyService.list(req.user.id);
  }

  @Get(':id')
  async getOne(@Request() req, @Param('id', ParseUUIDPipe) id: string) {
    return this.passkeyService.getOne(req.user.id, id);
  }

  @HttpCode(HttpStatus.OK)
  @Post('options')
  @Throttle({ default: { limit: 10, ttl: 60 * 1000 } })
  @UseGuards(ThrottlerGuard)
  async createOptions(
    @Body() body: StartPasskeyDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { options, token, expiresAt } =
      await this.passkeyService.createOptions(
        req.user.id,
        body.currentPassword,
      );
    setPasskeyCookie(res, token, expiresAt);

    return options;
  }

  @Post()
  async add(
    @Body() body: AddPasskeyDto,
    @Request() req,
    @Res({ passthrough: true }) res: Response,
  ) {
    const passkey = await this.passkeyService.add(
      req.user.id,
      req.cookies?.passkey_token,
      body.credential,
      getRequestContext(req),
    );
    clearPasskeyCookie(res);

    return passkey;
  }

  @Patch(':id')
  async rename(
    @Body() body: RenamePasskeyDto,
    @Request() req,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.passkeyService.rename(req.user.id, id, body.name);
  }

  @Delete(':id')
  async remove(@Request() req, @Param('id', ParseUUIDPipe) id: string) {
    await this.passkeyService.remove(req.user.id, id);
    return { success: true };
  }
}
