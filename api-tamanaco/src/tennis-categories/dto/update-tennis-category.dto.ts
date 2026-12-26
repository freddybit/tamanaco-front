import { PartialType, OmitType } from '@nestjs/mapped-types';
import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min, ValidateIf } from 'class-validator';
import { CreateTennisCategoryDto } from './create-tennis-category.dto';

export class UpdateTennisCategoryDto extends PartialType(
  OmitType(CreateTennisCategoryDto, ['categoryName', 'ranking_rankingKey'] as const),
) {
  @ValidateIf((_, value) => value !== undefined)
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'El nombre de la categoría debe ser texto.' })
  @IsNotEmpty({ message: 'El nombre de la categoría no puede estar vacío.' })
  @MaxLength(100, { message: 'El nombre de la categoría no puede exceder 100 caracteres.' })
  categoryName?: string;

  @ValidateIf((_, value) => value !== undefined)
  @Type(() => Number)
  @IsInt({ message: 'El ranking debe ser un número entero.' })
  @Min(1, { message: 'El ranking debe ser un identificador válido.' })
  ranking_rankingKey?: number;
}
