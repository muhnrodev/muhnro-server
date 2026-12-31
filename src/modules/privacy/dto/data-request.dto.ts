import { ArrayNotEmpty, IsEnum } from 'class-validator';
import { DataSection } from '../../../generated/prisma/enums.js';

export class CreateDataRequestDto {
  @ArrayNotEmpty({ message: 'Choose at least one thing to include.' })
  @IsEnum(DataSection, { each: true })
  sections: DataSection[];
}
