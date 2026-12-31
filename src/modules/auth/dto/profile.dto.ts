import { Transform } from 'class-transformer';
import { IsString, Length, Matches } from 'class-validator';

export class UpdateNameDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().replace(/\s+/g, ' ') : value,
  )
  @IsString()
  @Length(1, 120, { message: 'Enter a name of up to 120 characters.' })
  displayName: string;
}

export class UpdateUsernameDto {
  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Length(3, 30, { message: 'Use between 3 and 30 characters.' })
  @Matches(/^[a-z0-9_]+$/, {
    message: 'Use only letters, numbers and underscores.',
  })
  username: string;
}
