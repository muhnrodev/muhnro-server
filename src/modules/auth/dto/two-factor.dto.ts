import { Transform } from 'class-transformer';
import { IsBoolean, IsOptional, IsString, Matches } from 'class-validator';

export class TwoFactorCodeDto {
  @IsString()
  @Matches(/^\d{6}$/, { message: 'Enter the 6-digit code' })
  code: string;
}

export class StartSetupDto {
  @IsOptional()
  @IsString()
  currentPassword?: string;
}

export class ConfirmPasswordDto {
  @IsString()
  currentPassword: string;
}

export class SignInCodeDto extends TwoFactorCodeDto {
  @IsOptional()
  @IsBoolean()
  trustDevice?: boolean;
}

export class RecoveryCodeDto {
  @Transform(({ value }) =>
    typeof value === 'string'
      ? value
          .toUpperCase()
          .replace(/[^A-Z0-9]/g, '')
          .replace(/^(.{4})(.{4})$/, '$1-$2')
      : value,
  )
  @IsString()
  @Matches(/^[A-Z0-9]{4}-[A-Z0-9]{4}$/, {
    message: 'Enter a recovery code like XXXX-XXXX',
  })
  code: string;
}
