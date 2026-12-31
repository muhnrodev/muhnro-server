import {
  IsBoolean,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export class CreatePasswordDto {
  @IsString()
  @MinLength(10)
  @MaxLength(72)
  newPassword: string;
}

export class ChangePasswordDto extends CreatePasswordDto {
  @IsString()
  currentPassword: string;

  @IsOptional()
  @IsBoolean()
  signOutOtherDevices?: boolean;
}
