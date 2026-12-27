import { Module } from '@nestjs/common';

import { AuthService } from './auth.service.js';
import { ConfigModule } from '@nestjs/config';
import googleOauthConfig from './config/google-oauth.config.js';
import { GoogleStrategy } from './strategies/google.strategy.js';
import { UserModule } from '../user/user.module.js';
import { LocalStrategy } from './strategies/local.strategy.js';
import { JwtModule } from '@nestjs/jwt';
import jwtConfig from './config/jwt.config.js';
import { JwtStrategy } from './strategies/jwt.strategy.js';
import refreshJwtConfig from './config/refresh-jwt.config.js';
import { RefreshJwtStrategy } from './strategies/refresh.strategy.js';
import { EventService } from './services/event.service.js';
import { SessionService } from './services/session.service.js';
import { EmailCodeService } from './services/email-code.service.js';
import { RegistrationService } from './services/registration.service.js';
import { PasswordResetService } from './services/password-reset.service.js';
import { AccountStatusService } from './services/account-status.service.js';
import { AuthController } from './controllers/auth.controller.js';
import { PasswordController } from './controllers/password.controller.js';
import { RegistrationController } from './controllers/registration.controller.js';
import { SessionController } from './controllers/session.controller.js';
import { EmailChangeController } from './controllers/email-change.controller.js';
import { EmailChangeService } from './services/email-change.service.js';
import { AccountStatusController } from './controllers/account-status.controller.js';

@Module({
  imports: [
    ConfigModule.forFeature(jwtConfig),
    ConfigModule.forFeature(refreshJwtConfig),
    ConfigModule.forFeature(googleOauthConfig),
    JwtModule.registerAsync(jwtConfig.asProvider()),
    UserModule,
  ],
  controllers: [
    AuthController,
    SessionController,
    RegistrationController,
    PasswordController,
    EmailChangeController,
    AccountStatusController,
  ],
  providers: [
    AuthService,
    EventService,
    SessionService,
    EmailCodeService,
    RegistrationService,
    PasswordResetService,
    EmailChangeService,
    AccountStatusService,
    LocalStrategy,
    JwtStrategy,
    RefreshJwtStrategy,
    GoogleStrategy,
  ],
})
export class AuthModule {}
