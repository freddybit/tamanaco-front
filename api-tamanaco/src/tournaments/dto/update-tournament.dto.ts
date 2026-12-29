import { Transform, Type } from 'class-transformer';
import {
  IsDate,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsNumber,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
  ValidateIf,
} from 'class-validator';
import type { TournamentModality, TournamentStatus } from '../interfaces/tournament.interfaces';

const trimString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() : value;

const normalizeOptionalString = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim() || null : value;

const normalizeHex = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() : value;

const normalizeOptionalHex = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toUpperCase() || null : value;

export class UpdateTournamentDto {
  @IsOptional()
  @IsString()
  @MaxLength(100)
  tourName?: string;

  @IsOptional()
  @IsString()
  tourDescription?: string | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  startDate?: Date | null;

  @IsOptional()
  @Type(() => Date)
  @IsDate()
  endDate?: Date | null;

  @IsOptional()
  @IsIn(['DRAFT', 'OPEN', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'])
  status?: TournamentStatus;

  @IsOptional()
  @IsIn(['SINGLES', 'DOUBLES'])
  modality?: TournamentModality;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(0)
  defaultFee?: number;

  @ValidateIf((o) => o.logo !== undefined)
  @Transform(trimString)
  @IsString({ message: 'El logo del torneo debe ser una referencia de texto válida.' })
  @IsNotEmpty({ message: 'El logo del torneo no puede quedar vacío.' })
  @MaxLength(500)
  logo?: string;

  @Transform(normalizeOptionalString)
  @ValidateIf((_o, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(500)
  banner?: string | null;

  @Transform(normalizeOptionalString)
  @ValidateIf((_o, v) => v !== undefined && v !== null)
  @IsString()
  @MaxLength(500)
  sponsorImage?: string | null;

  @ValidateIf((o) => o.primaryColor !== undefined)
  @Transform(normalizeHex)
  @IsString()
  @Matches(/^#[0-9A-F]{6}$/, {
    message: 'primaryColor debe tener formato hexadecimal #RRGGBB.',
  })
  primaryColor?: string;

  @Transform(normalizeOptionalHex)
  @ValidateIf((_o, v) => v !== undefined && v !== null)
  @IsString()
  @Matches(/^#[0-9A-F]{6}$/, {
    message: 'secondaryColor debe tener formato hexadecimal #RRGGBB.',
  })
  secondaryColor?: string | null;

  @Transform(normalizeOptionalHex)
  @ValidateIf((_o, v) => v !== undefined && v !== null)
  @IsString()
  @Matches(/^#[0-9A-F]{6}$/, {
    message: 'tertiaryColor debe tener formato hexadecimal #RRGGBB.',
  })
  tertiaryColor?: string | null;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  categoryKey?: number;
}
