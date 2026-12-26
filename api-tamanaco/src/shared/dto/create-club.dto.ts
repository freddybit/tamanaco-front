import { Transform, Type } from 'class-transformer';
import { IsInt, IsNotEmpty, IsString, MaxLength, Min } from 'class-validator';

export class CreateClubDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'El nombre del club debe ser texto.' })
  @IsNotEmpty({ message: 'El nombre del club es obligatorio.' })
  @MaxLength(100, { message: 'El nombre del club no puede exceder 100 caracteres.' })
  clubName!: string;

  @Type(() => Number)
  @IsInt({ message: 'Place_placeKey debe ser un entero válido.' })
  @Min(1, { message: 'Place_placeKey debe ser mayor o igual a 1.' })
  Place_placeKey!: number;
}
