import { IsOptional, IsString } from 'class-validator';

export class CreateWorkDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  categoryId?: string;

  @IsString()
  @IsOptional()
  description?: string;
}

export class CreateWorkCategoryDto {
  @IsString()
  name: string;

  @IsString()
  @IsOptional()
  description?: string;
}
