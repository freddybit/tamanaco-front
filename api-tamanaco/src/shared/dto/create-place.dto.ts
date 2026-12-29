import { Type } from 'class-transformer';
import {
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';

export class CreatePlaceDto {
  @IsString()
  @IsNotEmpty({ message: 'El tipo de ubicación es obligatorio' })
  @MaxLength(50)
  type!: string;

  @IsString()
  @IsNotEmpty({ message: 'El nombre de la ubicación es obligatorio' })
  @MaxLength(100)
  name!: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'place_placeKey debe ser un entero válido' })
  @Min(1, { message: 'place_placeKey debe ser un identificador válido' })
  place_placeKey?: number | null;
}
