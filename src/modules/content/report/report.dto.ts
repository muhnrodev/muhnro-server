import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsEnum,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUrl,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateIf,
  ValidateNested,
} from 'class-validator';
import {
  ReportAccess,
  ReportReferenceStyle,
  ContentStatus,
} from 'src/generated/prisma/enums';
import {
  CHART_KINDS,
  CHART_ROLES,
  MAX_CHART_COLUMNS,
  MAX_CHART_ROWS,
  type ChartRole,
} from './report.chart';

export const REPORT_CURRENCIES = ['USD', 'XCD'];

const HEX_COLOR = /^#[0-9a-f]{6}$/i;

export class ReportReferenceInput {
  @IsString()
  key: string;

  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  publisher?: string;

  @IsString()
  @IsOptional()
  annotation?: string;

  @ValidateIf((_, value) => !!value)
  @IsUrl({ require_protocol: true })
  @IsOptional()
  url?: string;

  @IsString()
  @IsOptional()
  locator?: string;

  @IsDateString()
  @IsOptional()
  publishedAt?: string | null;

  @IsDateString()
  @IsOptional()
  accessedAt?: string | null;
}

export class ReportAuthorInput {
  @IsString()
  authorId: string;

  @IsString()
  @IsOptional()
  role?: string;
}

export class ReportImageInput {
  @IsString()
  url: string;

  @IsString()
  @MaxLength(250)
  @IsOptional()
  altText?: string;

  @IsString()
  @MaxLength(300)
  @IsOptional()
  caption?: string;

  @IsString()
  @MaxLength(150)
  @IsOptional()
  credit?: string;
}

export class ReportFileInput {
  @IsString()
  url: string;

  @IsString()
  @MaxLength(150)
  title: string;
}

export class ReportChartColumnInput {
  @Matches(/^[a-z][a-z0-9_]{0,39}$/i, {
    message: 'Column keys use letters, numbers and underscores',
  })
  key: string;

  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  label: string;

  @IsIn(CHART_ROLES)
  role: ChartRole;

  @IsString()
  @MaxLength(12)
  @IsOptional()
  unit?: string;
}

export class ReportChartInput {
  @IsString()
  @IsNotEmpty()
  @MaxLength(60)
  key: string;

  @IsIn(Object.keys(CHART_KINDS))
  kind: string;

  @IsBoolean()
  @IsOptional()
  interactive?: boolean;

  @IsString()
  @IsNotEmpty()
  @MaxLength(150)
  title: string;

  @IsString()
  @MaxLength(250)
  @IsOptional()
  subtitle?: string;

  @IsString()
  @MaxLength(500)
  @IsOptional()
  description?: string;

  @IsString()
  @MaxLength(250)
  @IsOptional()
  source?: string;

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_CHART_COLUMNS)
  @ValidateNested({ each: true })
  @Type(() => ReportChartColumnInput)
  columns: ReportChartColumnInput[];

  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(MAX_CHART_ROWS)
  @IsObject({ each: true })
  rows: Record<string, unknown>[];
}

export class CreateReportDto {
  @IsString()
  title: string;

  @IsString()
  @IsOptional()
  slug?: string;
}

export class UpdateReportDto {
  @IsString()
  id: string;

  @IsString()
  @IsOptional()
  title?: string;

  @IsString()
  @IsOptional()
  slug?: string;

  @IsString()
  @IsOptional()
  subtitle?: string;

  @IsString()
  @IsOptional()
  abstract?: string;

  @IsObject()
  @IsOptional()
  content?: Record<string, unknown>;

  @IsEnum(ReportReferenceStyle)
  @IsOptional()
  referenceStyle?: ReportReferenceStyle;

  @IsEnum(ContentStatus)
  @IsOptional()
  status?: ContentStatus;

  @IsDateString()
  @IsOptional()
  scheduledPublish?: string | null;

  @IsString()
  @IsOptional()
  featuredImage?: string;

  @IsString()
  @IsOptional()
  featuredImageAlt?: string;

  @Matches(HEX_COLOR, { message: 'Use a 6-digit hex background color' })
  @IsOptional()
  backgroundColor?: string | null;

  @Matches(HEX_COLOR, { message: 'Use a 6-digit hex accent color' })
  @IsOptional()
  accentColor?: string | null;

  @IsEnum(ReportAccess)
  @IsOptional()
  access?: ReportAccess;

  @IsBoolean()
  @IsOptional()
  includedInMembership?: boolean;

  @IsBoolean()
  @IsOptional()
  allowOneTimeRead?: boolean;

  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  @Max(99999)
  @IsOptional()
  oneTimePrice?: number | null;

  @IsIn(REPORT_CURRENCIES)
  @IsOptional()
  currency?: string;

  @IsInt()
  @Min(0)
  @Max(10)
  @IsOptional()
  previewParagraphs?: number;

  @IsString()
  @IsOptional()
  seoTitle?: string;

  @IsString()
  @IsOptional()
  seoDescription?: string;

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  industryIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  topicIds?: string[];

  @IsArray()
  @IsString({ each: true })
  @IsOptional()
  tagIds?: string[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportAuthorInput)
  @IsOptional()
  authors?: ReportAuthorInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportReferenceInput)
  @IsOptional()
  references?: ReportReferenceInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportImageInput)
  @IsOptional()
  images?: ReportImageInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportFileInput)
  @IsOptional()
  files?: ReportFileInput[];

  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => ReportChartInput)
  @IsOptional()
  charts?: ReportChartInput[];
}
