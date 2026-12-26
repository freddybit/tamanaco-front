import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsOptional, IsString, MaxLength, Min } from 'class-validator';

const trimOrNull = ({ value }: { value: unknown }) => {
  if (value === null || value === undefined) return null;
  if (typeof value !== 'string') return value;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
};

export class CreateTennisCategoryDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'El nombre de la categoría debe ser texto.' })
  @IsNotEmpty({ message: 'El nombre de la categoría es obligatorio.' })
  @MaxLength(100, { message: 'El nombre de la categoría no puede exceder 100 caracteres.' })
  categoryName!: string;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString({ message: 'La descripción debe ser texto.' })
  @MaxLength(500, { message: 'La descripción no puede exceder 500 caracteres.' })
  description?: string | null;

  @IsOptional()
  @Transform(trimOrNull)
  @IsString({ message: 'El tipo de categoría debe ser texto.' })
  @MaxLength(50, { message: 'El tipo de categoría no puede exceder 50 caracteres.' })
  type?: string | null;

  @Type(() => Number)
  @IsInt({ message: 'ranking_rankingKey debe ser un entero válido.' })
  @Min(1, { message: 'ranking_rankingKey debe ser mayor o igual a 1.' })
  ranking_rankingKey!: number;
}
