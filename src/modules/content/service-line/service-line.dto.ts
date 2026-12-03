import { Type } from 'class-transformer';
import {
  IsArray,
  IsEnum,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import { PublishStatus } from 'src/generated/prisma/enums';

export class ServicePillarInput {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class ServiceOfferingInput {
  @IsString()
  @IsOptional()
  group?: string;

  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  summary?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  activities?: string[];
}

export class CreateServiceLineDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  slug?: string;
}

export class UpdateServiceLineDto {
  @IsString()
  id: string;

  @IsString()
  @IsOptional()
  name?: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsString()
  @IsOptional()
  tagline?: string;

  @IsString()
  @IsOptional()
  summary?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  audience?: string;

  @IsString()
  @IsOptional()
  heroImageUrl?: string;

  @IsString()
  @IsOptional()
  heroImageAlt?: string;

  @IsString()
  @IsOptional()
  seoTitle?: string;

  @IsString()
  @IsOptional()
  seoDescription?: string;

  @IsEnum(PublishStatus)
  @IsOptional()
  publishStatus?: PublishStatus;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServicePillarInput)
  @IsOptional()
  pillars?: ServicePillarInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ServiceOfferingInput)
  @IsOptional()
  offerings?: ServiceOfferingInput[];
}

export class ReorderServicesDto {
  @IsArray()
  @IsString({ each: true })
  ids: string[];
}
