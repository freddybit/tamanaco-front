import { Transform } from 'class-transformer';
import {
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';
import type { DevicePlatform } from '../entities/device-token.entity';

export const ALLOWED_DEVICE_PLATFORMS: readonly DevicePlatform[] = [
  'ANDROID',
  'IOS',
  'WEB',
];

export class RegisterDeviceTokenDto {
  @Transform(({ value }) => (typeof value === 'string' ? value.trim() : value))
  @IsString()
  @IsNotEmpty({ message: 'El token del dispositivo es obligatorio.' })
  @MinLength(10, { message: 'El token del dispositivo no tiene un formato válido.' })
  @MaxLength(4096, { message: 'El token del dispositivo excede la longitud máxima.' })
  token!: string;

  @Transform(({ value }) =>
    typeof value === 'string' ? value.trim().toUpperCase() : value,
  )
  @IsIn(ALLOWED_DEVICE_PLATFORMS, {
    message: 'platform debe ser ANDROID, IOS o WEB.',
  })
  platform!: DevicePlatform;

  @IsOptional()
  @Transform(({ value }) => {
    if (typeof value !== 'string') return value;
    const trimmed = value.trim();
    return trimmed.length > 0 ? trimmed : undefined;
  })
  @IsString()
  @MaxLength(120, { message: 'deviceName no puede superar los 120 caracteres.' })
  deviceName?: string;
}
