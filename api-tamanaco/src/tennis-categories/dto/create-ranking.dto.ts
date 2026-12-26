import { Transform } from 'class-transformer';
import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class CreateRankingDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString({ message: 'El nombre del ranking debe ser texto.' })
  @IsNotEmpty({ message: 'El nombre del ranking es obligatorio.' })
  @MaxLength(100, { message: 'El nombre del ranking no puede exceder 100 caracteres.' })
  name!: string;
}
