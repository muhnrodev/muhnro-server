import { IsBoolean } from 'class-validator';

export class PrivacySettingsDto {
  @IsBoolean()
  trackUserBehavior: boolean;

  @IsBoolean()
  performanceCookies: boolean;

  @IsBoolean()
  functionalCookies: boolean;

  @IsBoolean()
  advertisingCookies: boolean;

  @IsBoolean()
  thirdPartyCookies: boolean;

  @IsBoolean()
  socialMediaCookies: boolean;

  @IsBoolean()
  preferenceCookies: boolean;
}
