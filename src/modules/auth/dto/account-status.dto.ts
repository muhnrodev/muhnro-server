import { IsString } from 'class-validator';

export class DeactivateAccountDto {
  @IsString()
  currentPassword: string;
}

export class DeleteAccountDto extends DeactivateAccountDto {
  @IsString()
  username: string;
}
