import {
  IsArray,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
} from 'class-validator';
import { MetricStatus } from 'src/generated/prisma/enums';

export class CreateProjectDto {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  subtitle?: string;

  @IsString()
  code: string;

  @IsNumber()
  @IsOptional()
  budget?: number;

  @IsString()
  story: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  startDate: string;

  @IsString()
  @IsOptional()
  endDate?: string;

  @IsString()
  clientId: string;

  @IsString()
  projectLeadId: string;

  @IsString()
  industryId: string;

  @IsString()
  locationId: string;

  @IsString()
  featuredImageId: string;

  @IsArray()
  @IsOptional()
  images?: string[];

  @IsString()
  serviceSummary: string;
}

export class ProjectCreateDto {
  @IsString()
  title: string;

  @IsString()
  clientId: string;

  @IsString()
  code: string;
}

export class UpdateProjectDto extends CreateProjectDto {
  @IsString()
  id: string;
}

export class CreateProjectMetricDto {
  @IsString()
  label: string;

  @IsEnum(MetricStatus)
  status: MetricStatus;

  @IsString()
  projectId: string;

  @IsString()
  @IsOptional()
  prefix?: string;

  @IsNumber()
  @IsOptional()
  value?: number;

  @IsString()
  @IsOptional()
  suffix?: string;

  @IsString()
  @IsOptional()
  reportingPeriod?: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  baseline?: string;
}

export class AddWorkToProjectDto {
  @IsString()
  projectId: string;

  @IsArray()
  selectedWork: string[];
}
