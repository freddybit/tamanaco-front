import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { validate } from 'class-validator';
import { plainToInstance } from 'class-transformer';
import helmet from 'helmet';
import * as bcrypt from 'bcryptjs';
import * as express from 'express';
import request from 'supertest';
import { AppController } from '../app.controller';
import { AuthController } from './controllers/auth.controller';
import { AuthService } from './services/auth.service';
import { PlaceController } from '../shared/controllers/place.controller';
import { PlaceService } from '../shared/services/place.service';
import { CreatePlayerDto } from '../players/dto/create-player.dto';

describe('SPEC-038 Security Hardening', () => {
  let app: INestApplication;
  const loginMock = jest.fn().mockResolvedValue({
    accessToken: 'fake',
    expiresIn: '8h',
    user: { profileKey: 1 },
  });
  const placeCreateMock = jest.fn().mockResolvedValue({ placeKey: 1 });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      imports: [ThrottlerModule.forRoot([{ ttl: 60_000, limit: 120 }])],
      controllers: [AppController, AuthController, PlaceController],
      providers: [
        { provide: AuthService, useValue: { login: loginMock, getMe: jest.fn() } },
        { provide: PlaceService, useValue: { create: placeCreateMock } },
        { provide: APP_GUARD, useClass: ThrottlerGuard },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    const httpAdapter = app.getHttpAdapter().getInstance() as express.Express;
    httpAdapter.disable('x-powered-by');
    app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
    app.use(express.json({ limit: '1mb' }));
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
  });

  it('sends helmet security headers, hides x-powered-by and skips throttle on /health', async () => {
    for (let i = 0; i < 12; i++) {
      const res = await request(app.getHttpServer()).get('/health').expect(200);
      expect(res.headers['x-powered-by']).toBeUndefined();
      expect(res.headers['x-content-type-options']).toBe('nosniff');
      expect(res.headers['cross-origin-resource-policy']).toBe('cross-origin');
    }
  });

  it('rejects password > 72 chars with 400 and enforces rate limit 429 on POST /auth/login', async () => {
    await request(app.getHttpServer())
      .post('/auth/login')
      .send({ identifier: 'admin@tamanaco.com', password: 'A'.repeat(73) })
      .expect(400);

    // Exhaust remaining login throttle quota (limit is 8/min; request above already counted as 1)
    let hit429 = false;
    for (let i = 0; i < 9; i++) {
      const res = await request(app.getHttpServer())
        .post('/auth/login')
        .send({ identifier: 'admin@tamanaco.com', password: 'Password123!' });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
      expect(res.status).toBe(200);
    }
    expect(hit429).toBe(true);
  });

  it('validates CreatePlaceDto strictly rejecting empty or unknown fields with 400', async () => {
    await request(app.getHttpServer()).post('/place').send({}).expect(400);
    await request(app.getHttpServer())
      .post('/place')
      .send({ type: 'COUNTRY', name: 'Venezuela', extra: 'forbidden' })
      .expect(400);
    await request(app.getHttpServer())
      .post('/place')
      .send({ type: 'COUNTRY', name: 'Venezuela', place_placeKey: null })
      .expect(201);
    expect(placeCreateMock).toHaveBeenCalledTimes(1);
  });

  it('rejects unsafe schemes and oversized values in CreatePlayerDto.photoOne/photoTwo', async () => {
    const unsafe = plainToInstance(CreatePlayerDto, {
      firstName: 'Ana',
      firstLastname: 'Díaz',
      sex: 'F',
      photoOne: 'javascript:alert(1)',
    });
    const unsafeErrors = await validate(unsafe);
    expect(unsafeErrors.some((e) => e.property === 'photoOne')).toBe(true);

    const htmlData = plainToInstance(CreatePlayerDto, {
      firstName: 'Ana',
      firstLastname: 'Díaz',
      sex: 'F',
      photoTwo: 'data:text/html;base64,PHNjcmlwdD4=',
    });
    expect((await validate(htmlData)).some((e) => e.property === 'photoTwo')).toBe(true);

    const tooLong = plainToInstance(CreatePlayerDto, {
      firstName: 'Ana',
      firstLastname: 'Díaz',
      sex: 'F',
      photoOne: `players/${'a'.repeat(500)}.webp`,
    });
    expect((await validate(tooLong)).some((e) => e.property === 'photoOne')).toBe(true);

    const validKey = plainToInstance(CreatePlayerDto, {
      firstName: 'Ana',
      firstLastname: 'Díaz',
      sex: 'F',
      photoOne: 'players/uuid-123.webp',
      photoTwo: '/images/icons/avatar-icon.png',
    });
    expect(await validate(validKey)).toHaveLength(0);
  });

  it('uses bcrypt cost 12 for new hashes while remaining compatible with 10-round hashes', async () => {
    const authService = new AuthService({} as any, {} as any, {} as any);
    const hash12 = await authService.hashPassword('SecurePass123!');
    expect(hash12).toMatch(/^\$2[ab]\$12\$/);
    expect(await authService.verifyPassword('SecurePass123!', hash12)).toBe(true);

    const legacyHash10 = await bcrypt.hash('LegacyPass123!', 10);
    expect(legacyHash10).toMatch(/^\$2[ab]\$10\$/);
    expect(await authService.verifyPassword('LegacyPass123!', legacyHash10)).toBe(true);
  });
});
