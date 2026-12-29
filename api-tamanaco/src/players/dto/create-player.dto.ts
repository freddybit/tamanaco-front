import { Transform, Type } from 'class-transformer';
import {
  IsArray,
  IsDate,
  IsInt,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

const SAFE_MEDIA_REF_REGEX =
  /^(?:\/images\/|https?:\/\/|data:image\/(?:png|jpeg|jpg|webp);base64,|[a-z0-9][a-z0-9/_.-]*\.[a-z0-9]{2,5}$)/i;
import { CreateEmailDto } from '../../shared/dto/create-email.dto';
import { CreateIdentityDocumentDto } from '../../shared/dto/create-identity-document.dto';
import { CreatePhoneDto } from '../../shared/dto/create-phone.dto';
import { CreateStatsDto } from '../../shared/dto/create-stats.dto';

export class CreatePlayerDto {
  @IsString()
  @IsNotEmpty({ message: 'El primer nombre es obligatorio' })
  @MaxLength(50)
  firstName!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  secondName?: string | null;

  @IsString()
  @IsNotEmpty({ message: 'El primer apellido es obligatorio' })
  @MaxLength(50)
  firstLastname!: string;

  @IsOptional()
  @IsString()
  @MaxLength(50)
  secondLastname?: string | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate({ message: 'La fecha de nacimiento debe ser una fecha válida' })
  birthday?: Date | null;

  @IsString()
  @IsNotEmpty({ message: 'El sexo es obligatorio' })
  @MaxLength(10)
  sex!: string;

  @IsOptional()
  @Transform(({ value }) =>
    value === '' || value === null || value === undefined ? null : Number(value),
  )
  @IsInt({ message: 'place_placeKey debe ser un entero válido' })
  @Min(1, { message: 'place_placeKey debe ser un identificador válido' })
  place_placeKey?: number | null;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  )
  @IsString()
  @MaxLength(500, { message: 'photoOne no puede exceder 500 caracteres' })
  @Matches(SAFE_MEDIA_REF_REGEX, {
    message: 'La referencia de photoOne debe ser una clave válida o URL segura.',
  })
  photoOne?: string | null;

  @IsOptional()
  @Transform(({ value }) =>
    typeof value === 'string' && value.trim() === '' ? null : value,
  )
  @IsString()
  @MaxLength(500, { message: 'photoTwo no puede exceder 500 caracteres' })
  @Matches(SAFE_MEDIA_REF_REGEX, {
    message: 'La referencia de photoTwo debe ser una clave válida o URL segura.',
  })
  photoTwo?: string | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateStatsDto)
  stats?: CreateStatsDto | null;

  @IsOptional()
  @ValidateNested()
  @Type(() => CreateIdentityDocumentDto)
  identityDocuments?: CreateIdentityDocumentDto | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreateEmailDto)
  emails?: CreateEmailDto[] | null;

  @IsOptional()
  @IsArray()
  @ValidateNested({ each: true })
  @Type(() => CreatePhoneDto)
  phones?: CreatePhoneDto[] | null;

  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  tennisCategoriesKeys?: number[] | null;

  @IsOptional()
  @IsArray()
  @Type(() => Number)
  @IsInt({ each: true })
  clubsKeys?: number[] | null;
}
