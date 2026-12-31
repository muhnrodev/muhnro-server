import { Transform } from 'class-transformer';
import { IsEmail, IsString } from 'class-validator';

export class ChangeEmailDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsEmail({}, { message: 'Enter a valid e-mail.' })
  email: string;

  @IsString()
  currentPassword: string;
}
