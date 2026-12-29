import { IsNotEmpty, IsString, MaxLength } from 'class-validator';

export class GetMediaQueryDto {
  @IsString({ message: 'key debe ser texto' })
  @IsNotEmpty({ message: 'key es obligatorio' })
  @MaxLength(255, { message: 'key no puede exceder 255 caracteres' })
  key!: string;
}
