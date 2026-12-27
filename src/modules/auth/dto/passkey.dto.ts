import type { RegistrationResponseJSON } from '@simplewebauthn/server';
import { Transform } from 'class-transformer';
import { IsObject, IsString, Length } from 'class-validator';

export class AddPasskeyDto {
  @IsObject()
  credential: RegistrationResponseJSON;
}

export class RenamePasskeyDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 60, { message: 'Enter a name of up to 60 characters.' })
  name: string;
}
