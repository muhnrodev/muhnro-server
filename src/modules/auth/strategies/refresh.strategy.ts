import type { ConfigType } from '@nestjs/config';
import { PassportStrategy } from '@nestjs/passport';
import type { Request } from 'express';
import { ExtractJwt, Strategy } from 'passport-jwt';
import { AuthJwtPayload } from '../types/auth-jwtPayload.js';
import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import refreshJwtConfig from '../config/refresh-jwt.config.js';

const extractRefreshToken = ExtractJwt.fromExtractors([
  (req: Request) => req?.cookies?.refresh_token ?? null,
  ExtractJwt.fromAuthHeaderAsBearerToken(),
]);

@Injectable()
export class RefreshJwtStrategy extends PassportStrategy(
  Strategy,
  'refresh-jwt',
) {
  constructor(
    @Inject(refreshJwtConfig.KEY)
    config: ConfigType<typeof refreshJwtConfig>,
  ) {
    super({
      jwtFromRequest: extractRefreshToken,
      secretOrKey: config.secret as string,
      ignoreExpiration: false,
      passReqToCallback: true,
    });
  }

  validate(req: Request, payload: AuthJwtPayload) {
    if (!payload.sessionId) throw new UnauthorizedException('Invalid session');

    return {
      id: payload.sub,
      sessionId: payload.sessionId,
      refreshToken: extractRefreshToken(req),
    };
  }
}
