import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  Inject,
  Injectable,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { randomUUID } from 'crypto';
import { QueryRunner } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import {
  MediaObject,
  type MediaPurpose,
} from '../entities/media-object.entity';
import { MediaObjectRepository } from '../repositories/media-object.repository';
import {
  DEFAULT_MAX_FILE_SIZE_BYTES,
  PresignUploadDto,
} from '../dto/presign-upload.dto';
import { CleanupOrphansDto } from '../dto/cleanup-orphans.dto';
import {
  OBJECT_STORAGE_PORT,
  type ObjectStoragePort,
} from '../ports/object-storage.port';

export interface PresignUploadResponse {
  mediaKey: number;
  objectKey: string;
  uploadUrl: string;
  publicUrl: string;
  contentType: string;
  expiresIn: number;
}

export interface CleanupOrphansResponse {
  dryRun: boolean;
  scanned: number;
  deletedPending: number;
  deletedPendingDelete: number;
  failedKeys: string[];
}

export interface ConfirmMediaObjectOptions {
  objectKey: string;
  purpose: MediaPurpose;
  entityType: string;
  entityKey: number;
  actor?: AuthUserDto;
}

const PURPOSE_PREFIX_MAP: Record<MediaPurpose, string> = {
  'player-photo': 'players',
  'club-logo': 'clubs',
  'tournament-cover': 'tournaments',
  'tournament-logo': 'tournaments/logos',
  'tournament-banner': 'tournaments/banners',
  'tournament-sponsor': 'tournaments/sponsors',
};

const PURPOSE_REQUIRED_ANY_PERMISSION: Record<MediaPurpose, string[]> = {
  'player-photo': ['players:create', 'players:update', 'players:update_self'],
  'club-logo': ['accounts:manage'],
  'tournament-cover': ['tournaments:create', 'tournaments:update'],
  'tournament-logo': ['tournaments:create', 'tournaments:update'],
  'tournament-banner': ['tournaments:create', 'tournaments:update'],
  'tournament-sponsor': ['tournaments:create', 'tournaments:update'],
};

@Injectable()
export class StorageService {
  private readonly logger = new Logger(StorageService.name);
  private readonly presignTtlSeconds: number;
  private readonly maxFileSizeBytes: number;
  private readonly orphanTtlHours: number;
  private readonly maxPendingPerUser: number;

  constructor(
    @Inject(OBJECT_STORAGE_PORT)
    private readonly storagePort: ObjectStoragePort,
    private readonly mediaObjectRepository: MediaObjectRepository,
    private readonly configService: ConfigService,
  ) {
    this.presignTtlSeconds = this.parsePositiveInt(
      'STORAGE_PRESIGN_TTL_SECONDS',
      300,
    );
    this.maxFileSizeBytes = this.parsePositiveInt(
      'STORAGE_MAX_FILE_SIZE_BYTES',
      DEFAULT_MAX_FILE_SIZE_BYTES,
    );
    this.orphanTtlHours = this.parsePositiveInt('STORAGE_ORPHAN_TTL_HOURS', 24);
    this.maxPendingPerUser = this.parsePositiveInt(
      'STORAGE_MAX_PENDING_PER_USER',
      10,
    );
  }

  private parsePositiveInt(key: string, fallback: number): number {
    const raw = this.configService.get<string | number>(key);
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : fallback;
  }

  isManagedObjectKey(value: string | null | undefined): value is string {
    if (!value || typeof value !== 'string') return false;
    const trimmed = value.trim();
    if (!trimmed) return false;
    if (trimmed.startsWith('/')) return false;
    if (/^https?:\/\//i.test(trimmed)) return false;
    if (trimmed.toLowerCase().startsWith('data:image/')) return false;
    return true;
  }

  resolvePublicUrl(value: string | null | undefined): string | null {
    if (!value || typeof value !== 'string') return null;
    const trimmed = value.trim();
    if (!trimmed) return null;
    if (
      trimmed.startsWith('/') ||
      /^https?:\/\//i.test(trimmed) ||
      trimmed.toLowerCase().startsWith('data:image/')
    ) {
      return trimmed;
    }
    return this.storagePort.buildPublicUrl(trimmed);
  }

  private assertDomainPermission(purpose: MediaPurpose, user?: AuthUserDto): void {
    if (!user) {
      throw new ForbiddenException(
        'Usuario autenticado requerido para solicitar la subida.',
      );
    }
    if (user.roles?.includes('ADMIN')) {
      return;
    }
    const requiredAny = PURPOSE_REQUIRED_ANY_PERMISSION[purpose];
    const hasAccess = requiredAny.some((perm) =>
      user.permissions?.includes(perm),
    );
    if (!hasAccess) {
      throw new ForbiddenException(
        `No tienes permiso para subir archivos con propósito "${purpose}".`,
      );
    }
  }

  async presignUpload(
    dto: PresignUploadDto,
    user?: AuthUserDto,
  ): Promise<PresignUploadResponse> {
    this.assertDomainPermission(dto.purpose, user);

    if (dto.contentType !== 'image/webp') {
      throw new BadRequestException(
        'contentType debe ser estrictamente image/webp',
      );
    }

    if (dto.fileSize > this.maxFileSizeBytes) {
      throw new BadRequestException(
        `El archivo excede el tamaño máximo permitido de ${this.maxFileSizeBytes} bytes.`,
      );
    }

    const now = new Date();
    const activePending =
      await this.mediaObjectRepository.countActivePendingByProfile(
        user!.profileKey,
        now,
      );
    if (activePending >= this.maxPendingPerUser) {
      throw new HttpException(
        `Has alcanzado el límite de ${this.maxPendingPerUser} subidas pendientes simultáneas. Guarda o espera a que expiren antes de subir nuevas imágenes.`,
        HttpStatus.TOO_MANY_REQUESTS,
      );
    }

    const prefix = PURPOSE_PREFIX_MAP[dto.purpose];
    const objectKey = `${prefix}/${randomUUID()}.webp`;

    const presigned = await this.storagePort.createPresignedUploadUrl({
      objectKey,
      contentType: 'image/webp',
      contentLength: dto.fileSize,
      expiresInSeconds: this.presignTtlSeconds,
    });

    const expiresAt = new Date(
      now.getTime() + this.orphanTtlHours * 60 * 60 * 1000,
    );

    const saved = await this.mediaObjectRepository.createAndSave({
      objectKey: presigned.objectKey,
      bucket: presigned.bucket,
      purpose: dto.purpose,
      contentType: 'image/webp',
      fileSize: dto.fileSize,
      status: 'PENDING',
      entityType: null,
      entityKey: null,
      uploadedByProfileKey: user!.profileKey,
      expiresAt,
      createdAt: now,
      updatedAt: now,
      deletedAt: null,
    });

    return {
      mediaKey: saved.mediaKey,
      objectKey: saved.objectKey,
      uploadUrl: presigned.uploadUrl,
      publicUrl: this.storagePort.buildPublicUrl(saved.objectKey),
      contentType: 'image/webp',
      expiresIn: presigned.expiresIn,
    };
  }

  async confirmObjectWithRunner(
    queryRunner: QueryRunner,
    options: ConfirmMediaObjectOptions,
  ): Promise<MediaObject> {
    const cleanKey = options.objectKey.trim();
    const mediaObject =
      await this.mediaObjectRepository.findByObjectKeyWithRunner(
        queryRunner,
        cleanKey,
        true,
      );

    if (!mediaObject) {
      throw new BadRequestException(
        `La referencia de imagen "${cleanKey}" no existe o no fue registrada para subida.`,
      );
    }

    if (mediaObject.purpose !== options.purpose) {
      throw new BadRequestException(
        `La imagen "${cleanKey}" no corresponde al propósito "${options.purpose}".`,
      );
    }

    if (mediaObject.status === 'CONFIRMED') {
      throw new ConflictException(
        `La imagen "${cleanKey}" ya está confirmada y vinculada a otra entidad.`,
      );
    }

    if (mediaObject.status === 'PENDING_DELETE') {
      throw new ConflictException(
        `La imagen "${cleanKey}" está marcada para eliminación y no puede confirmarse.`,
      );
    }

    const now = new Date();
    if (mediaObject.expiresAt && new Date(mediaObject.expiresAt) < now) {
      throw new BadRequestException(
        `La subida pendiente "${cleanKey}" ha expirado. Vuelve a subir la imagen.`,
      );
    }

    const isAdmin = Boolean(options.actor?.roles?.includes('ADMIN'));
    if (
      options.actor &&
      !isAdmin &&
      mediaObject.uploadedByProfileKey !== null &&
      mediaObject.uploadedByProfileKey !== options.actor.profileKey
    ) {
      throw new ForbiddenException(
        'No puedes confirmar una imagen subida por otro usuario.',
      );
    }

    mediaObject.status = 'CONFIRMED';
    mediaObject.entityType = options.entityType;
    mediaObject.entityKey = options.entityKey;
    mediaObject.updatedAt = now;

    return this.mediaObjectRepository.saveWithRunner(queryRunner, mediaObject);
  }

  async markPendingDeleteWithRunner(
    queryRunner: QueryRunner,
    objectKey: string,
  ): Promise<void> {
    const cleanKey = objectKey.trim();
    if (!this.isManagedObjectKey(cleanKey)) return;

    const mediaObject =
      await this.mediaObjectRepository.findByObjectKeyWithRunner(
        queryRunner,
        cleanKey,
        true,
      );
    if (!mediaObject) return;

    if (mediaObject.status !== 'PENDING_DELETE') {
      mediaObject.status = 'PENDING_DELETE';
      mediaObject.updatedAt = new Date();
      await this.mediaObjectRepository.saveWithRunner(queryRunner, mediaObject);
    }
  }

  async deleteObjectsBestEffort(objectKeys: string[]): Promise<void> {
    const uniqueKeys = Array.from(
      new Set(
        objectKeys
          .filter((key) => this.isManagedObjectKey(key))
          .map((key) => key.trim()),
      ),
    );
    if (uniqueKeys.length === 0) return;

    try {
      const { deleted, failed } = await this.storagePort.deleteObjects(uniqueKeys);
      if (deleted.length > 0) {
        await this.mediaObjectRepository.deleteByObjectKeys(deleted);
      }
      if (failed.length > 0) {
        this.logger.warn(
          `Objetos pendientes para reintento en cleanup-orphans: ${failed.join(', ')}`,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Error eliminando objetos post-commit (permanecen en PENDING_DELETE): ${(error as Error).message}`,
      );
    }
  }

  async getConfirmedObject(
    objectKey: string,
  ): Promise<{ buffer: Buffer; contentType: string }> {
    const cleanKey = (objectKey ?? '').trim();
    if (!this.isManagedObjectKey(cleanKey)) {
      throw new BadRequestException(
        'La clave de imagen solicitada no es válida.',
      );
    }

    const mediaObject =
      await this.mediaObjectRepository.findByObjectKey(cleanKey);
    if (!mediaObject || mediaObject.status !== 'CONFIRMED') {
      throw new NotFoundException('Imagen no encontrada o no disponible.');
    }

    const payload = await this.storagePort.getObject(mediaObject.objectKey);
    if (!payload) {
      throw new NotFoundException('El archivo de imagen no existe en storage.');
    }

    return {
      buffer: payload.buffer,
      contentType:
        payload.contentType || mediaObject.contentType || 'image/webp',
    };
  }

  async cleanupOrphans(
    dto: CleanupOrphansDto = {},
  ): Promise<CleanupOrphansResponse> {
    const limit = dto.limit ?? 100;
    const dryRun = dto.dryRun ?? false;
    if (!dryRun && !this.storagePort.isConfigured()) {
      throw new ServiceUnavailableException(
        'El servicio de almacenamiento de objetos no está configurado en el servidor.',
      );
    }
    const now = new Date();

    const candidates = await this.mediaObjectRepository.findOrphansForCleanup(
      limit,
      now,
    );

    const pendingExpired = candidates.filter((c) => c.status === 'PENDING');
    const pendingDelete = candidates.filter(
      (c) => c.status === 'PENDING_DELETE',
    );

    if (dryRun || candidates.length === 0) {
      return {
        dryRun,
        scanned: candidates.length,
        deletedPending: dryRun ? pendingExpired.length : 0,
        deletedPendingDelete: dryRun ? pendingDelete.length : 0,
        failedKeys: [],
      };
    }

    const keys = candidates.map((c) => c.objectKey);
    const { deleted, failed } = await this.storagePort.deleteObjects(keys);

    if (deleted.length > 0) {
      await this.mediaObjectRepository.deleteByObjectKeys(deleted);
    }

    const deletedSet = new Set(deleted);
    const deletedPending = pendingExpired.filter((c) =>
      deletedSet.has(c.objectKey),
    ).length;
    const deletedPendingDelete = pendingDelete.filter((c) =>
      deletedSet.has(c.objectKey),
    ).length;

    return {
      dryRun: false,
      scanned: candidates.length,
      deletedPending,
      deletedPendingDelete,
      failedKeys: failed,
    };
  }
}
