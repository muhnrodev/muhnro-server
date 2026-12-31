import { Module } from '@nestjs/common';

import { AuthService } from './auth.service.js';
import { ConfigModule } from '@nestjs/config';
import googleOauthConfig from './config/google-oauth.config.js';
import { GoogleStrategy } from './strategies/google.strategy.js';
import { OrganizationOwnershipModule } from '../organization/organization-ownership.module.js';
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
import { AccountErasureService } from './services/account-erasure.service.js';
import { AuthController } from './controllers/auth.controller.js';
import { PasswordController } from './controllers/password.controller.js';
import { RegistrationController } from './controllers/registration.controller.js';
import { SessionController } from './controllers/session.controller.js';
import { EmailChangeController } from './controllers/email-change.controller.js';
import { EmailChangeService } from './services/email-change.service.js';
import { AccountStatusController } from './controllers/account-status.controller.js';
import { TwoFactorController } from './controllers/two-factor.controller.js';
import { SecretBoxService } from './services/secret-box.service.js';
import { TwoFactorService } from './services/two-factor.service.js';
import { SignInService } from './services/sign-in.service.js';
import { PasskeyController } from './controllers/passkey.controller.js';
import { PasskeyService } from './services/passkey.service.js';
import { IdentityController } from './controllers/identity.controller.js';
import { GoogleAccountService } from './services/google-account.service.js';

@Module({
  imports: [
    ConfigModule.forFeature(jwtConfig),
    ConfigModule.forFeature(refreshJwtConfig),
    ConfigModule.forFeature(googleOauthConfig),
    JwtModule.registerAsync(jwtConfig.asProvider()),
    OrganizationOwnershipModule,
    UserModule,
  ],
  controllers: [
    AuthController,
    SessionController,
    RegistrationController,
    PasswordController,
    EmailChangeController,
    AccountStatusController,
    TwoFactorController,
    PasskeyController,
    IdentityController,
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
    AccountErasureService,
    SecretBoxService,
    TwoFactorService,
    SignInService,
    PasskeyService,
    GoogleAccountService,
    LocalStrategy,
    JwtStrategy,
    RefreshJwtStrategy,
    GoogleStrategy,
  ],
})
export class AuthModule {}
