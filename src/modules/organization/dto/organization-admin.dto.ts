import { Transform } from 'class-transformer';
import {
  IsIn,
  IsOptional,
  IsString,
  IsUUID,
  Length,
  MaxLength,
} from 'class-validator';

export const ORGANIZATION_FILTERS = [
  'all',
  'independent',
  'dependents',
  'suspended',
] as const;
export type OrganizationFilter = (typeof ORGANIZATION_FILTERS)[number];

export class ListOrganizationsQueryDto {
  @IsOptional()
  @IsIn(ORGANIZATION_FILTERS)
  filter?: OrganizationFilter;

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}

export class ChangeOwnerDto {
  @IsUUID()
  userId: string;
}

export class SuspendOrganizationDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @Length(1, 500, { message: 'Give a reason of up to 500 characters.' })
  reason: string;
}
