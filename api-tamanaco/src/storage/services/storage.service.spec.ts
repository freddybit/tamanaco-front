import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  HttpException,
  HttpStatus,
  NotFoundException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { QueryRunner } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { MediaObject } from '../entities/media-object.entity';
import { MediaObjectRepository } from '../repositories/media-object.repository';
import { ObjectStoragePort } from '../ports/object-storage.port';
import { StorageService } from './storage.service';

describe('StorageService (SPEC-033)', () => {
  let service: StorageService;
  let storagePort: jest.Mocked<ObjectStoragePort>;
  let mediaRepo: jest.Mocked<MediaObjectRepository>;
  let queryRunner: { manager: { findOne: jest.Mock; save: jest.Mock } };

  const adminUser: AuthUserDto = {
    profileKey: 1,
    email: 'admin@tamanaco.com',
    playerKey: null,
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: ['storage:upload', 'storage:cleanup', 'players:create'],
    player: null,
  };

  const staffUser: AuthUserDto = {
    profileKey: 2,
    email: 'staff@tamanaco.com',
    playerKey: null,
    displayName: 'Staff',
    roles: ['STAFF'],
    permissions: ['storage:upload', 'players:create', 'players:update'],
    player: null,
  };

  beforeEach(() => {
    storagePort = {
      bucket: 'tamanaco-media',
      isConfigured: jest.fn().mockReturnValue(true),
      createPresignedUploadUrl: jest.fn().mockResolvedValue({
        uploadUrl: 'https://nos.example.com/put-url',
        bucket: 'tamanaco-media',
        objectKey: 'players/generated.webp',
        expiresIn: 300,
      }),
      getObject: jest.fn().mockResolvedValue(null),
      deleteObject: jest.fn().mockResolvedValue(undefined),
      deleteObjects: jest.fn().mockResolvedValue({ deleted: [], failed: [] }),
      buildPublicUrl: jest.fn(
        (key: string) => `https://cdn.tamanaco.test/${key.replace(/^\/+/, '')}`,
      ),
    };

    mediaRepo = {
      createAndSave: jest.fn().mockImplementation(async (data) => ({
        mediaKey: 10,
        ...data,
      })),
      findByObjectKey: jest.fn().mockResolvedValue(null),
      findByObjectKeyWithRunner: jest.fn().mockResolvedValue(null),
      saveWithRunner: jest
        .fn()
        .mockImplementation(async (_runner, entity) => entity),
      countActivePendingByProfile: jest.fn().mockResolvedValue(0),
      findOrphansForCleanup: jest.fn().mockResolvedValue([]),
      deleteByObjectKeys: jest.fn().mockResolvedValue(0),
    } as unknown as jest.Mocked<MediaObjectRepository>;

    const configService = {
      get: jest.fn((key: string) => {
        const map: Record<string, string> = {
          STORAGE_PRESIGN_TTL_SECONDS: '300',
          STORAGE_MAX_FILE_SIZE_BYTES: '2097152',
          STORAGE_ORPHAN_TTL_HOURS: '24',
          STORAGE_MAX_PENDING_PER_USER: '10',
        };
        return map[key];
      }),
    } as unknown as ConfigService;

    queryRunner = {
      manager: {
        findOne: jest.fn(),
        save: jest.fn().mockImplementation(async (_entity, data) => data),
      },
    };

    service = new StorageService(storagePort, mediaRepo, configService);
  });

  describe('presignUpload', () => {
    it('creates PENDING MediaObject and returns presigned URL for valid STAFF player-photo', async () => {
      const result = await service.presignUpload(
        {
          purpose: 'player-photo',
          contentType: 'image/webp',
          fileSize: 120000,
        },
        staffUser,
      );

      expect(storagePort.createPresignedUploadUrl).toHaveBeenCalledWith(
        expect.objectContaining({
          contentType: 'image/webp',
          contentLength: 120000,
          expiresInSeconds: 300,
          objectKey: expect.stringMatching(/^players\/.+\.webp$/),
        }),
      );
      expect(mediaRepo.createAndSave).toHaveBeenCalledWith(
        expect.objectContaining({
          status: 'PENDING',
          purpose: 'player-photo',
          uploadedByProfileKey: staffUser.profileKey,
        }),
      );
      expect(result.uploadUrl).toBe('https://nos.example.com/put-url');
      expect(result.publicUrl).toContain('https://cdn.tamanaco.test/');
    });

    it('allows STAFF with tournaments:create to presign tournament-logo, tournament-banner, and tournament-sponsor', async () => {
      const tourStaff: AuthUserDto = {
        ...staffUser,
        permissions: ['storage:upload', 'tournaments:create'],
      };

      const logoRes = await service.presignUpload(
        { purpose: 'tournament-logo', contentType: 'image/webp', fileSize: 4096 },
        tourStaff,
      );
      expect(storagePort.createPresignedUploadUrl).toHaveBeenLastCalledWith(
        expect.objectContaining({
          objectKey: expect.stringMatching(/^tournaments\/logos\/.+\.webp$/),
        }),
      );
      expect(logoRes.publicUrl).toContain('https://cdn.tamanaco.test/');

      await service.presignUpload(
        { purpose: 'tournament-banner', contentType: 'image/webp', fileSize: 8192 },
        tourStaff,
      );
      expect(storagePort.createPresignedUploadUrl).toHaveBeenLastCalledWith(
        expect.objectContaining({
          objectKey: expect.stringMatching(/^tournaments\/banners\/.+\.webp$/),
        }),
      );

      await service.presignUpload(
        { purpose: 'tournament-sponsor', contentType: 'image/webp', fileSize: 4096 },
        tourStaff,
      );
      expect(storagePort.createPresignedUploadUrl).toHaveBeenLastCalledWith(
        expect.objectContaining({
          objectKey: expect.stringMatching(/^tournaments\/sponsors\/.+\.webp$/),
        }),
      );
    });

    it('forbids PLAYER from presigning tournament purposes', async () => {
      const playerUser: AuthUserDto = {
        profileKey: 9,
        email: 'player@tamanaco.com',
        playerKey: 50,
        displayName: 'Jugador',
        roles: ['PLAYER'],
        permissions: ['tournaments:read_self'],
        player: null,
      };

      await expect(
        service.presignUpload(
          { purpose: 'tournament-logo', contentType: 'image/webp', fileSize: 1024 },
          playerUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('forbids STAFF from presigning club-logo purpose without accounts:manage', async () => {
      await expect(
        service.presignUpload(
          { purpose: 'club-logo', contentType: 'image/webp', fileSize: 1024 },
          staffUser,
        ),
      ).rejects.toThrow(ForbiddenException);
    });

    it('rejects non-webp contentType and oversized files', async () => {
      await expect(
        service.presignUpload(
          {
            purpose: 'player-photo',
            contentType: 'image/png',
            fileSize: 1024,
          },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);

      await expect(
        service.presignUpload(
          {
            purpose: 'player-photo',
            contentType: 'image/webp',
            fileSize: 3 * 1024 * 1024,
          },
          adminUser,
        ),
      ).rejects.toThrow(BadRequestException);
    });

    it('returns 429 Too Many Requests when user reaches active PENDING quota', async () => {
      mediaRepo.countActivePendingByProfile.mockResolvedValue(10);

      await expect(
        service.presignUpload(
          {
            purpose: 'player-photo',
            contentType: 'image/webp',
            fileSize: 1024,
          },
          staffUser,
        ),
      ).rejects.toMatchObject({
        status: HttpStatus.TOO_MANY_REQUESTS,
      } as Partial<HttpException>);
    });
  });

  describe('confirmObjectWithRunner', () => {
    it('transitions PENDING object owned by actor to CONFIRMED', async () => {
      const pending = new MediaObject({
        mediaKey: 1,
        objectKey: 'players/p1.webp',
        purpose: 'player-photo',
        status: 'PENDING',
        uploadedByProfileKey: staffUser.profileKey,
        expiresAt: new Date(Date.now() + 60 * 60 * 1000),
      });
      mediaRepo.findByObjectKeyWithRunner.mockResolvedValue(pending);

      const saved = await service.confirmObjectWithRunner(
        queryRunner as unknown as QueryRunner,
        {
          objectKey: 'players/p1.webp',
          purpose: 'player-photo',
          entityType: 'player',
          entityKey: 42,
          actor: staffUser,
        },
      );

      expect(mediaRepo.findByObjectKeyWithRunner).toHaveBeenCalledWith(
        queryRunner,
        'players/p1.webp',
        true,
      );
      expect(saved.status).toBe('CONFIRMED');
      expect(saved.entityType).toBe('player');
      expect(saved.entityKey).toBe(42);
    });

    it('rejects missing, already CONFIRMED, PENDING_DELETE, wrong purpose, and foreign owner', async () => {
      mediaRepo.findByObjectKeyWithRunner.mockResolvedValueOnce(null);
      await expect(
        service.confirmObjectWithRunner(queryRunner as unknown as QueryRunner, {
          objectKey: 'players/missing.webp',
          purpose: 'player-photo',
          entityType: 'player',
          entityKey: 1,
          actor: staffUser,
        }),
      ).rejects.toThrow(BadRequestException);

      mediaRepo.findByObjectKeyWithRunner.mockResolvedValueOnce(
        new MediaObject({
          objectKey: 'players/c.webp',
          purpose: 'player-photo',
          status: 'CONFIRMED',
        }),
      );
      await expect(
        service.confirmObjectWithRunner(queryRunner as unknown as QueryRunner, {
          objectKey: 'players/c.webp',
          purpose: 'player-photo',
          entityType: 'player',
          entityKey: 1,
          actor: staffUser,
        }),
      ).rejects.toThrow(ConflictException);

      mediaRepo.findByObjectKeyWithRunner.mockResolvedValueOnce(
        new MediaObject({
          objectKey: 'players/d.webp',
          purpose: 'player-photo',
          status: 'PENDING_DELETE',
        }),
      );
      await expect(
        service.confirmObjectWithRunner(queryRunner as unknown as QueryRunner, {
          objectKey: 'players/d.webp',
          purpose: 'player-photo',
          entityType: 'player',
          entityKey: 1,
          actor: staffUser,
        }),
      ).rejects.toThrow(ConflictException);

      mediaRepo.findByObjectKeyWithRunner.mockResolvedValueOnce(
        new MediaObject({
          objectKey: 'players/other.webp',
          purpose: 'player-photo',
          status: 'PENDING',
          uploadedByProfileKey: 999,
          expiresAt: new Date(Date.now() + 60 * 60 * 1000),
        }),
      );
      await expect(
        service.confirmObjectWithRunner(queryRunner as unknown as QueryRunner, {
          objectKey: 'players/other.webp',
          purpose: 'player-photo',
          entityType: 'player',
          entityKey: 1,
          actor: staffUser,
        }),
      ).rejects.toThrow(ForbiddenException);
    });
  });

  describe('cleanupOrphans & deleteObjectsBestEffort', () => {
    it('throws 503 ServiceUnavailableException when storage is not configured and dryRun is false', async () => {
      storagePort.isConfigured.mockReturnValue(false);
      await expect(
        service.cleanupOrphans({ dryRun: false }),
      ).rejects.toThrow(ServiceUnavailableException);
      expect(mediaRepo.findOrphansForCleanup).not.toHaveBeenCalled();
    });

    it('supports dryRun without calling deleteObjects or DB delete', async () => {
      mediaRepo.findOrphansForCleanup.mockResolvedValue([
        new MediaObject({ objectKey: 'players/old.webp', status: 'PENDING' }),
        new MediaObject({
          objectKey: 'players/del.webp',
          status: 'PENDING_DELETE',
        }),
      ]);

      const res = await service.cleanupOrphans({ dryRun: true, limit: 50 });

      expect(res).toEqual({
        dryRun: true,
        scanned: 2,
        deletedPending: 1,
        deletedPendingDelete: 1,
        failedKeys: [],
      });
      expect(storagePort.deleteObjects).not.toHaveBeenCalled();
      expect(mediaRepo.deleteByObjectKeys).not.toHaveBeenCalled();
    });

    it('deletes only succeeded keys from DB and preserves failed ones for retry', async () => {
      mediaRepo.findOrphansForCleanup.mockResolvedValue([
        new MediaObject({ objectKey: 'players/old.webp', status: 'PENDING' }),
        new MediaObject({
          objectKey: 'players/del-ok.webp',
          status: 'PENDING_DELETE',
        }),
        new MediaObject({
          objectKey: 'players/del-fail.webp',
          status: 'PENDING_DELETE',
        }),
      ]);
      storagePort.deleteObjects.mockResolvedValue({
        deleted: ['players/old.webp', 'players/del-ok.webp'],
        failed: ['players/del-fail.webp'],
      });

      const res = await service.cleanupOrphans({ dryRun: false });

      expect(mediaRepo.deleteByObjectKeys).toHaveBeenCalledWith([
        'players/old.webp',
        'players/del-ok.webp',
      ]);
      expect(res).toEqual({
        dryRun: false,
        scanned: 3,
        deletedPending: 1,
        deletedPendingDelete: 1,
        failedKeys: ['players/del-fail.webp'],
      });
    });

    it('deleteObjectsBestEffort never throws on storage outage', async () => {
      storagePort.deleteObjects.mockRejectedValue(new Error('network down'));

      await expect(
        service.deleteObjectsBestEffort(['players/a.webp']),
      ).resolves.toBeUndefined();
    });
  });

  it('resolvePublicUrl preserves legacy http/data URLs and resolves relative keys', () => {
    expect(service.resolvePublicUrl(null)).toBeNull();
    expect(service.resolvePublicUrl('https://old.example/a.png')).toBe(
      'https://old.example/a.png',
    );
    expect(service.resolvePublicUrl('data:image/png;base64,abc')).toBe(
      'data:image/png;base64,abc',
    );
    expect(service.resolvePublicUrl('/images/logos/tamanaco-logo.png')).toBe(
      '/images/logos/tamanaco-logo.png',
    );
    expect(service.resolvePublicUrl('players/1.webp')).toBe(
      'https://cdn.tamanaco.test/players/1.webp',
    );
    expect(service.isManagedObjectKey('players/1.webp')).toBe(true);
    expect(service.isManagedObjectKey('/images/logos/tamanaco-logo.png')).toBe(false);
    expect(service.isManagedObjectKey('data:image/png;base64,abc')).toBe(false);
    expect(service.isManagedObjectKey('https://old.example/a.png')).toBe(false);
  });

  describe('getConfirmedObject (CORS-safe media proxy)', () => {
    it('returns object buffer and contentType for CONFIRMED media object', async () => {
      mediaRepo.findByObjectKey.mockResolvedValue({
        mediaKey: 15,
        objectKey: 'players/abc.webp',
        status: 'CONFIRMED',
        contentType: 'image/webp',
      } as MediaObject);
      storagePort.getObject.mockResolvedValue({
        buffer: Buffer.from('webp-bytes'),
        contentType: 'image/webp',
      });

      const res = await service.getConfirmedObject('players/abc.webp');
      expect(res.contentType).toBe('image/webp');
      expect(res.buffer.toString()).toBe('webp-bytes');
      expect(storagePort.getObject).toHaveBeenCalledWith('players/abc.webp');
    });

    it('rejects unmanaged external URLs with 400 (SSRF protection)', async () => {
      await expect(
        service.getConfirmedObject('https://evil.example.com/secret.webp'),
      ).rejects.toThrow(BadRequestException);
      expect(mediaRepo.findByObjectKey).not.toHaveBeenCalled();
    });

    it('throws 404 when object is missing or not CONFIRMED', async () => {
      mediaRepo.findByObjectKey.mockResolvedValue({
        mediaKey: 16,
        objectKey: 'players/pending.webp',
        status: 'PENDING',
        contentType: 'image/webp',
      } as MediaObject);
      await expect(
        service.getConfirmedObject('players/pending.webp'),
      ).rejects.toThrow(NotFoundException);

      mediaRepo.findByObjectKey.mockResolvedValue(null);
      await expect(
        service.getConfirmedObject('players/missing.webp'),
      ).rejects.toThrow(NotFoundException);
    });
  });
});
