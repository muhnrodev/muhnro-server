import { Type } from 'class-transformer';
import {
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsNumber,
  IsOptional,
  IsString,
  ValidateNested,
} from 'class-validator';
import {
  MetricStatus,
  NoteType,
  ProjectDetailMode,
  ProjectImageSlot,
  ProjectStatus,
  PublishStatus,
  ShowcaseLayout,
  TextPosition,
} from 'src/generated/prisma/enums';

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

export class ProjectFeatureInput {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  description?: string;

  @IsString()
  @IsOptional()
  image?: string;

  @IsString()
  @IsOptional()
  imageAlt?: string;
}

export class ProjectShowcaseInput {
  @IsString()
  heading: string;

  @IsString()
  @IsOptional()
  body?: string;

  @IsString()
  @IsOptional()
  image?: string;

  @IsString()
  @IsOptional()
  imageAlt?: string;

  @IsEnum(ShowcaseLayout)
  layout: ShowcaseLayout;

  @IsEnum(TextPosition)
  @IsOptional()
  textPosition?: TextPosition;
}

export class ProjectPartnerInput {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  logo?: string;

  @IsString()
  @IsOptional()
  logoAlt?: string;

  @IsString()
  @IsOptional()
  url?: string;

  @IsBoolean()
  @IsOptional()
  published?: boolean;
}

export class ProjectTeamMemberInput {
  @IsString()
  memberId: string;

  @IsString()
  role: string;

  @IsNumber()
  @IsOptional()
  allocationPercent?: number | null;
}

export class ProjectStakeholderInput {
  @IsString()
  stakeholderId: string;

  @IsString()
  @IsOptional()
  roleTitle?: string;
}

export class ProjectImageInput {
  @IsString()
  mediaId: string;

  @IsEnum(ProjectImageSlot)
  slot: ProjectImageSlot;

  @IsString()
  @IsOptional()
  altText?: string;

  @IsString()
  @IsOptional()
  caption?: string;
}

export class UpdateProjectDto {
  @IsString()
  id: string;

  @IsString() @IsOptional() code?: string;
  @IsString() @IsOptional() title?: string;
  @IsString() @IsOptional() slug?: string;
  @IsString() @IsOptional() clientId?: string;
  @IsString() @IsOptional() categoryId?: string;

  @IsString() @IsOptional() heroDescription?: string;
  @IsString() @IsOptional() heroImageUrl?: string;
  @IsString() @IsOptional() heroImageAlt?: string;
  @IsString() @IsOptional() introLead?: string;
  @IsString() @IsOptional() introBody?: string;
  @IsString() @IsOptional() story?: string;
  @IsString() @IsOptional() clientContext?: string;

  @IsEnum(ProjectDetailMode) @IsOptional() detailMode?: ProjectDetailMode;
  @IsEnum(PublishStatus) @IsOptional() publishStatus?: PublishStatus;
  @IsEnum(ProjectStatus) @IsOptional() status?: ProjectStatus;

  @IsArray() @IsString({ each: true }) @IsOptional() hiddenSections?: string[];
  @IsArray() @IsString({ each: true }) @IsOptional() industryIds?: string[];
  @IsArray() @IsString({ each: true }) @IsOptional() locationIds?: string[];
  @IsArray() @IsString({ each: true }) @IsOptional() tagIds?: string[];

  @IsDateString() @IsOptional() startDate?: string | null;
  @IsDateString() @IsOptional() endDate?: string | null;
  @IsString() @IsOptional() projectLeadId?: string;
  @IsNumber() @IsOptional() budget?: number | null;
  @IsString() @IsOptional() budgetCurrency?: string;

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectFeatureInput)
  @IsOptional()
  features?: ProjectFeatureInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectShowcaseInput)
  @IsOptional()
  showcase?: ProjectShowcaseInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectPartnerInput)
  @IsOptional()
  partners?: ProjectPartnerInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectImageInput)
  @IsOptional()
  images?: ProjectImageInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectTeamMemberInput)
  @IsOptional()
  teamMembers?: ProjectTeamMemberInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ProjectStakeholderInput)
  @IsOptional()
  stakeholders?: ProjectStakeholderInput[];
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

export class UpdateProjectMetricDto extends CreateProjectMetricDto {
  @IsString()
  id: string;
}

export class CreateProjectNoteDto {
  @IsString()
  projectId: string;

  @IsEnum(NoteType)
  noteType: NoteType;

  @IsString()
  body: string;
}
