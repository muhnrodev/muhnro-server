import {
  IsEmail,
  IsIn,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

export const STAFF_ROLES = ['ADMIN', 'EDITOR'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];

export class CreateStaffUserDto {
  @IsString()
  @MinLength(1)
  @MaxLength(60)
  firstName: string;

  @IsString()
  @MinLength(1)
  @MaxLength(60)
  lastName: string;

  @IsEmail()
  email: string;

  @IsIn(STAFF_ROLES)
  role: StaffRole;

  @IsOptional()
  @IsString()
  @MinLength(10)
  password?: string;
}

export class UpdateStaffUserDto {
  @IsOptional()
  @IsString()
  @MinLength(1)
  @MaxLength(120)
  displayName?: string;

  @IsOptional()
  @IsIn(STAFF_ROLES)
  role?: StaffRole;
}

export class ResetPasswordDto {
  @IsOptional()
  @IsString()
  @MinLength(10)
  password?: string;
}

export class ListUsersQueryDto {
  @IsOptional()
  @IsIn(['staff', 'members'])
  scope?: 'staff' | 'members';

  @IsOptional()
  @IsString()
  @MaxLength(100)
  q?: string;
}
