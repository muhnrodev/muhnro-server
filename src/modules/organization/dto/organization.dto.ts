import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsIn,
  IsOptional,
  IsString,
  Length,
  Matches,
  MaxLength,
} from 'class-validator';
import { OrganizationJoinMethod } from '../../../generated/prisma/enums.js';

const trim = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

export class CreateOrganizationDto {
  @Transform(trim)
  @IsString()
  @Length(1, 80, { message: 'Enter a name of up to 80 characters.' })
  name: string;

  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().toLowerCase() : value,
  )
  @IsString()
  @Length(3, 30, { message: 'Use between 3 and 30 characters.' })
  @Matches(/^[a-z0-9_]+$/, {
    message: 'Use only letters, numbers and underscores.',
  })
  username: string;
}

export class JoinOrganizationDto {
  @IsIn([OrganizationJoinMethod.CODE, OrganizationJoinMethod.LINK])
  joinedVia: OrganizationJoinMethod;
}

export class UpdateJoinSettingsDto {
  @IsBoolean()
  isJoiningEnabled: boolean;

  @IsBoolean()
  requiresApproval: boolean;
}

export class UpdateOrganizationDto extends CreateOrganizationDto {}

export class InviteDependentDto {
  @Transform(({ value }: { value: unknown }) =>
    typeof value === 'string' ? value.trim().replace(/^@/, '') : value,
  )
  @IsString()
  @Length(1, 30, { message: 'Enter an organization username.' })
  username: string;

  @IsOptional()
  @Transform(trim)
  @IsString()
  @MaxLength(500, { message: 'Keep the message under 500 characters.' })
  message?: string;
}

export class AcceptParentDto {
  @IsString()
  currentPassword: string;
}
