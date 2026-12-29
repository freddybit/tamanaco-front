import { Equals, IsIn, IsInt, Max, Min } from 'class-validator';
import { Type } from 'class-transformer';
import type { MediaPurpose } from '../entities/media-object.entity';

export const ALLOWED_MEDIA_PURPOSES: readonly MediaPurpose[] = [
  'player-photo',
  'club-logo',
  'tournament-cover',
  'tournament-logo',
  'tournament-banner',
  'tournament-sponsor',
] as const;

export const DEFAULT_MAX_FILE_SIZE_BYTES = 2 * 1024 * 1024; // 2 MB

export class PresignUploadDto {
  @IsIn(ALLOWED_MEDIA_PURPOSES, {
    message:
      'purpose debe ser uno de: player-photo, club-logo, tournament-cover, tournament-logo, tournament-banner, tournament-sponsor',
  })
  purpose!: MediaPurpose;

  @Equals('image/webp', {
    message: 'contentType debe ser estrictamente image/webp',
  })
  contentType!: string;

  @Type(() => Number)
  @IsInt({ message: 'fileSize debe ser un entero en bytes' })
  @Min(1, { message: 'fileSize debe ser mayor que 0' })
  @Max(DEFAULT_MAX_FILE_SIZE_BYTES, {
    message: `fileSize no puede exceder ${DEFAULT_MAX_FILE_SIZE_BYTES} bytes`,
  })
  fileSize!: number;
}
