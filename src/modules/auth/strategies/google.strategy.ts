import { Inject, Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy } from 'passport-google-oauth20';
import googleOauthConfig from '../config/google-oauth.config.js';
import type { ConfigType } from '@nestjs/config';
import type { Request } from 'express';
import { GoogleAccountService } from '../services/google-account.service.js';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy) {
  constructor(
    @Inject(googleOauthConfig.KEY)
    private config: ConfigType<typeof googleOauthConfig>,
    private googleAccountService: GoogleAccountService,
  ) {
    super({
      clientID: config.clientId,
      clientSecret: config.clientSecret,
      callbackURL: config.callbackURL,
      scope: ['email', 'profile'],
      passReqToCallback: true,
    });
  }

  async validate(
    request: Request & { googleConnectTo?: string },
    _accessToken: string,
    _refreshToken: string,
    profile: any,
  ) {
    const email = profile.emails?.[0];
    if (!email?.verified) {
      throw new UnauthorizedException('Your Google e-mail is not verified');
    }

    const googleProfile = {
      id: profile.id,
      email: email.value,
      firstName: profile.name?.givenName ?? profile.displayName ?? 'User',
      lastName: profile.name?.familyName ?? '',
    };

    return request.googleConnectTo
      ? this.googleAccountService.connect(
          request.googleConnectTo,
          googleProfile,
        )
      : this.googleAccountService.signIn(googleProfile);
  }
}
