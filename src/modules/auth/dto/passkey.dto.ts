import type {
  AuthenticationResponseJSON,
  RegistrationResponseJSON,
} from '@simplewebauthn/server';
import { Transform } from 'class-transformer';
import { IsObject, IsOptional, IsString, Length } from 'class-validator';

export class StartPasskeyDto {
  @IsOptional()
  @IsString()
  currentPassword?: string;
}

export class AddPasskeyDto {
  @IsObject()
  credential: RegistrationResponseJSON;
}

export class PasskeySignInDto {
  @IsObject()
  credential: AuthenticationResponseJSON;
}

export class RenamePasskeyDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 60, { message: 'Enter a name of up to 60 characters.' })
  name: string;
}
