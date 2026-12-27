import { IsString } from 'class-validator';

export class DeleteDataDto {
  @IsString()
  currentPassword: string;
}
