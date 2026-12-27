import { IsString } from 'class-validator';

export class DeactivateAccountDto {
  @IsString()
  currentPassword: string;
}
