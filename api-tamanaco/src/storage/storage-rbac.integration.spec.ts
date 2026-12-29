import {
  ExecutionContext,
  HttpException,
  HttpStatus,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import type { AuthUserDto } from '../auth/interfaces/auth.interfaces';
import { StorageController } from './controllers/storage.controller';
import { StorageService } from './services/storage.service';

describe('StorageController RBAC & Validation Integration (SPEC-033)', () => {
  let app: INestApplication;
  let storageService: jest.Mocked<StorageService>;
  let currentUser: AuthUserDto | undefined;

  const adminUser: AuthUserDto = {
    profileKey: 1,
    email: 'admin@tamanaco.com',
    playerKey: null,
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: [
      'storage:upload',
      'storage:cleanup',
      'players:create',
      'players:update',
    ],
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

  const playerUser: AuthUserDto = {
    profileKey: 3,
    email: 'player@tamanaco.com',
    playerKey: 99,
    displayName: 'Player',
    roles: ['PLAYER'],
    permissions: ['players:read_self', 'payments:read_self', 'tournaments:read_self'],
    player: { profileKey: 99, firstName: 'Ana', firstLastname: 'Pérez' },
  };

  beforeAll(async () => {
    storageService = {
      presignUpload: jest.fn().mockResolvedValue({
        mediaKey: 11,
        objectKey: 'players/test.webp',
        uploadUrl: 'https://nos.example.com/put',
        publicUrl: 'https://cdn.tamanaco.test/players/test.webp',
        contentType: 'image/webp',
        expiresIn: 300,
      }),
      cleanupOrphans: jest.fn().mockResolvedValue({
        dryRun: false,
        scanned: 2,
        deletedPending: 1,
        deletedPendingDelete: 1,
        failedKeys: [],
      }),
    } as unknown as jest.Mocked<StorageService>;

    const moduleRef = await Test.createTestingModule({
      controllers: [StorageController],
      providers: [
        { provide: StorageService, useValue: storageService },
        Reflector,
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: ExecutionContext) => {
              const req = ctx.switchToHttp().getRequest();
              if (!currentUser) {
                throw new HttpException('Unauthorized', HttpStatus.UNAUTHORIZED);
              }
              req.user = currentUser;
              return true;
            },
          },
        },
        {
          provide: APP_GUARD,
          useClass: PermissionsGuard,
        },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    jest.clearAllMocks();
    currentUser = undefined;
  });

  it('returns 401 when unauthenticated on both endpoints', async () => {
    await request(app.getHttpServer())
      .post('/storage/presign-upload')
      .send({ purpose: 'player-photo', contentType: 'image/webp', fileSize: 100 })
      .expect(401);

    await request(app.getHttpServer())
      .post('/storage/cleanup-orphans')
      .send({})
      .expect(401);
  });

  it('returns 403 for PLAYER on both endpoints', async () => {
    currentUser = playerUser;
    await request(app.getHttpServer())
      .post('/storage/presign-upload')
      .send({ purpose: 'player-photo', contentType: 'image/webp', fileSize: 100 })
      .expect(403);

    await request(app.getHttpServer())
      .post('/storage/cleanup-orphans')
      .send({})
      .expect(403);
  });

  it('allows STAFF on presign-upload (201) but forbids cleanup-orphans (403)', async () => {
    currentUser = staffUser;
    await request(app.getHttpServer())
      .post('/storage/presign-upload')
      .send({ purpose: 'player-photo', contentType: 'image/webp', fileSize: 100 })
      .expect(201);

    await request(app.getHttpServer())
      .post('/storage/cleanup-orphans')
      .send({})
      .expect(403);
  });

  it('returns 400 for invalid contentType, unknown fields, or fileSize <= 0', async () => {
    currentUser = adminUser;
    await request(app.getHttpServer())
      .post('/storage/presign-upload')
      .send({ purpose: 'player-photo', contentType: 'image/jpeg', fileSize: 100 })
      .expect(400);

    await request(app.getHttpServer())
      .post('/storage/presign-upload')
      .send({
        purpose: 'player-photo',
        contentType: 'image/webp',
        fileSize: 100,
        extra: 'nope',
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/storage/presign-upload')
      .send({ purpose: 'player-photo', contentType: 'image/webp', fileSize: 0 })
      .expect(400);
  });

  it('propagates 429 from StorageService quota and allows ADMIN cleanup (200)', async () => {
    currentUser = adminUser;
    storageService.presignUpload.mockRejectedValueOnce(
      new HttpException('Too many pending uploads', HttpStatus.TOO_MANY_REQUESTS),
    );
    await request(app.getHttpServer())
      .post('/storage/presign-upload')
      .send({ purpose: 'player-photo', contentType: 'image/webp', fileSize: 500 })
      .expect(429);

    await request(app.getHttpServer())
      .post('/storage/cleanup-orphans')
      .send({ limit: 20, dryRun: false })
      .expect(200);
  });
});
