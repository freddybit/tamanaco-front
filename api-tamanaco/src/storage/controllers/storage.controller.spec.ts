import { StorageController } from './storage.controller';
import { StorageService } from '../services/storage.service';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

describe('StorageController (SPEC-033)', () => {
  let controller: StorageController;
  let service: jest.Mocked<StorageService>;

  const user: AuthUserDto = {
    profileKey: 1,
    email: 'admin@tamanaco.com',
    playerKey: null,
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: ['storage:upload', 'storage:cleanup'],
    player: null,
  };

  beforeEach(() => {
    service = {
      presignUpload: jest.fn().mockResolvedValue({
        mediaKey: 1,
        objectKey: 'players/x.webp',
        uploadUrl: 'https://nos/put',
        publicUrl: 'https://cdn/players/x.webp',
        contentType: 'image/webp',
        expiresIn: 300,
      }),
      cleanupOrphans: jest.fn().mockResolvedValue({
        dryRun: false,
        scanned: 0,
        deletedPending: 0,
        deletedPendingDelete: 0,
        failedKeys: [],
      }),
    } as unknown as jest.Mocked<StorageService>;
    controller = new StorageController(service);
  });

  it('delegates presignUpload with current user', async () => {
    const dto = {
      purpose: 'player-photo' as const,
      contentType: 'image/webp',
      fileSize: 1200,
    };
    const res = await controller.presignUpload(dto, user);
    expect(service.presignUpload).toHaveBeenCalledWith(dto, user);
    expect(res.objectKey).toBe('players/x.webp');
  });

  it('delegates cleanupOrphans', async () => {
    const res = await controller.cleanupOrphans({ limit: 25, dryRun: true });
    expect(service.cleanupOrphans).toHaveBeenCalledWith({
      limit: 25,
      dryRun: true,
    });
    expect(res.scanned).toBe(0);
  });
});
