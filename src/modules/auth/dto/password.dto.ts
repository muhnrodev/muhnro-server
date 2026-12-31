import { IsEmail, IsString, MaxLength, MinLength } from 'class-validator';

export class ForgotPasswordDto {
  @IsEmail()
  email: string;
}

export class ResetLinkDto {
  @IsString()
  @MaxLength(100)
  token: string;
}

export class SetNewPasswordDto extends ResetLinkDto {
  @IsString()
  @MinLength(10)
  @MaxLength(72)
  password: string;
}
