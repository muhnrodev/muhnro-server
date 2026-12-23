import { Type } from 'class-transformer';
import { ENTRY_TYPES } from '@muhnrodev/muhnro-ui/schema';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsIn,
  IsNotEmpty,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  MaxLength,
  ValidateNested,
} from 'class-validator';

export class CreateWebpageDto {
  @IsString()
  name: string;

  @IsString()
  slug: string;

  @IsString()
  websiteId: string;

  @IsOptional()
  @IsString()
  @MaxLength(70)
  seoTitle?: string;

  @IsOptional()
  @IsString()
  @MaxLength(170)
  seoDescription?: string;
}

export class EnsureTemplateDto {
  @IsString()
  websiteId: string;

  @IsIn(ENTRY_TYPES)
  template: string;
}

export class UpdateWebpageDto extends CreateWebpageDto {
  @IsString()
  id: string;
}

export class WebPageComponentValueDto {
  @IsString()
  fieldId: string;

  @IsString()
  value: string;
}

export class CreateWebpageComponentDto {
  @IsString()
  webpageId: string;

  @IsString()
  componentId: string;

  @IsArray()
  @IsNotEmpty()
  fields: WebPageComponentValueDto[];
}

export class PageBlockInputDto {
  @IsOptional()
  @IsUUID()
  id?: string;

  @IsString()
  @IsNotEmpty()
  type: string;

  @IsObject()
  props: Record<string, unknown>;

  @IsOptional()
  @IsBoolean()
  hidden?: boolean;
}

export class SavePageBlocksDto {
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => PageBlockInputDto)
  blocks: PageBlockInputDto[];
}
