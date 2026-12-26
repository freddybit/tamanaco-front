import { ExecutionContext, INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { ClubController } from '../../shared/controllers/club.controller';
import { ClubService } from '../../shared/services/club.service';
import { ClubRepository } from '../../shared/repositories/club.repository';
import { PlaceRepository } from '../../shared/repositories/place.repository';
import { RankingController } from '../controllers/ranking.controller';
import { RankingService } from '../services/ranking.service';
import { RankingRepository } from '../repositories/ranking.repository';
import { TennisCategoriesController } from '../controllers/tennis-categories.controller';
import { TennisCategoriesService } from '../services/tennis-categories.service';
import { TennisCategoryRepository } from '../repositories/tennis-category.repository';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

describe('Catalogs Validation & RBAC HTTP Integration (SPEC-031)', () => {
  let app: INestApplication;
  let currentUser: AuthUserDto;

  const placeRepoMock = { findById: jest.fn() };
  const clubRepoMock = {
    create: jest.fn(),
    findById: jest.fn(),
    findByNameInsensitive: jest.fn(),
    findAll: jest.fn(),
    deleteById: jest.fn(),
  };
  const rankingRepoMock = {
    create: jest.fn(),
    findById: jest.fn(),
    findByNameInsensitive: jest.fn(),
    findAll: jest.fn(),
    remove: jest.fn(),
  };
  const catRepoMock = {
    create: jest.fn(),
    findById: jest.fn(),
    findByNameAndRankingInsensitive: jest.fn(),
    findAll: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [ClubController, RankingController, TennisCategoriesController],
      providers: [
        Reflector,
        ClubService,
        RankingService,
        TennisCategoriesService,
        { provide: PlaceRepository, useValue: placeRepoMock },
        { provide: ClubRepository, useValue: clubRepoMock },
        { provide: RankingRepository, useValue: rankingRepoMock },
        { provide: TennisCategoryRepository, useValue: catRepoMock },
        {
          provide: APP_GUARD,
          useValue: {
            canActivate: (ctx: ExecutionContext) => {
              const req = ctx.switchToHttp().getRequest();
              req.user = currentUser;
              return true;
            },
          },
        },
        { provide: APP_GUARD, useClass: PermissionsGuard },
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
    currentUser = {
      profileKey: 1,
      email: 'admin@tamanaco.com',
      playerKey: null,
      displayName: 'Admin',
      roles: ['ADMIN'],
      permissions: ['backoffice:access', 'accounts:manage', 'categories:read', 'categories:create', 'categories:update', 'categories:delete'],
      player: null,
    };
  });

  it('allows ADMIN to create Club, Ranking, and TennisCategory (returns catKey)', async () => {
    placeRepoMock.findById.mockResolvedValueOnce({ placeKey: 2 });
    clubRepoMock.findByNameInsensitive.mockResolvedValueOnce(null);
    clubRepoMock.create.mockImplementationOnce(async (c) => ({ ...c, clubKey: 10 }));

    await request(app.getHttpServer())
      .post('/clubs')
      .send({ clubName: '  Club Nuevo  ', Place_placeKey: 2 })
      .expect(201)
      .expect(({ body }) => {
        expect(body.clubKey).toBe(10);
        expect(body.clubName).toBe('Club Nuevo');
      });

    rankingRepoMock.findByNameInsensitive.mockResolvedValueOnce(null);
    rankingRepoMock.create.mockImplementationOnce(async (r) => ({ ...r, rankingKey: 3 }));

    await request(app.getHttpServer())
      .post('/ranking')
      .send({ name: '  ATP Amateur  ' })
      .expect(201)
      .expect(({ body }) => {
        expect(body.rankingKey).toBe(3);
        expect(body.name).toBe('ATP Amateur');
      });

    rankingRepoMock.findById.mockResolvedValueOnce({ rankingKey: 3, name: 'ATP Amateur' });
    catRepoMock.findByNameAndRankingInsensitive.mockResolvedValueOnce(null);
    catRepoMock.create.mockImplementationOnce(async (c) => ({ ...c, catKey: 77 }));

    await request(app.getHttpServer())
      .post('/tennis-categories')
      .send({ categoryName: ' 3ra Categoría ', ranking_rankingKey: 3, type: 'Singles' })
      .expect(201)
      .expect(({ body }) => {
        expect(body.catKey).toBe(77);
        expect(body.categoryName).toBe('3ra Categoría');
      });
  });

  it('blocks STAFF from POST /clubs, /ranking, and /tennis-categories with 403', async () => {
    currentUser = {
      profileKey: 2,
      email: 'staff@tamanaco.com',
      playerKey: null,
      displayName: 'Staff',
      roles: ['STAFF'],
      permissions: ['backoffice:access', 'players:read', 'players:create', 'categories:read'],
      player: null,
    };

    await request(app.getHttpServer())
      .post('/clubs')
      .send({ clubName: 'X', Place_placeKey: 1 })
      .expect(403);
    await request(app.getHttpServer()).post('/ranking').send({ name: 'X' }).expect(403);
    await request(app.getHttpServer())
      .post('/tennis-categories')
      .send({ categoryName: 'X', ranking_rankingKey: 1 })
      .expect(403);
  });

  it('returns 400 for invalid payloads, extra properties, and non-numeric route params', async () => {
    await request(app.getHttpServer())
      .post('/clubs')
      .send({ clubName: '   ', Place_placeKey: 1, extra: 'boom' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/ranking')
      .send({ name: 'Ok', extra: true })
      .expect(400);

    await request(app.getHttpServer())
      .post('/tennis-categories')
      .send({ categoryName: '', ranking_rankingKey: 0 })
      .expect(400);

    await request(app.getHttpServer()).get('/ranking/not-a-number').expect(400);
    await request(app.getHttpServer()).get('/tennis-categories/abc').expect(400);
    await request(app.getHttpServer()).get('/clubs/xyz').expect(400);
  });

  it('returns 404 for missing FKs and 409 for duplicate names', async () => {
    placeRepoMock.findById.mockResolvedValueOnce(null);
    await request(app.getHttpServer())
      .post('/clubs')
      .send({ clubName: 'Sin Lugar', Place_placeKey: 999 })
      .expect(404);

    rankingRepoMock.findByNameInsensitive.mockResolvedValueOnce({ rankingKey: 1, name: 'FVT' });
    await request(app.getHttpServer()).post('/ranking').send({ name: 'fvt' }).expect(409);

    rankingRepoMock.findById.mockResolvedValueOnce({ rankingKey: 1, name: 'FVT' });
    catRepoMock.findByNameAndRankingInsensitive.mockResolvedValueOnce({ catKey: 5 });
    await request(app.getHttpServer())
      .post('/tennis-categories')
      .send({ categoryName: '1ra', ranking_rankingKey: 1 })
      .expect(409);
  });

  it('forwards optional ?rankingKey= query param to TennisCategoryRepository.findAll', async () => {
    catRepoMock.findAll.mockResolvedValueOnce([{ catKey: 10, categoryName: '2da', ranking_rankingKey: 3 }]);

    await request(app.getHttpServer())
      .get('/tennis-categories?rankingKey=3')
      .expect(200)
      .expect(({ body }) => {
        expect(body).toHaveLength(1);
        expect(body[0].catKey).toBe(10);
      });

    expect(catRepoMock.findAll).toHaveBeenCalledWith(3);
  });

  it('rejects null categoryName/ranking_rankingKey on PATCH and invalid rankingKey=0 on GET', async () => {
    await request(app.getHttpServer())
      .patch('/tennis-categories/10')
      .send({ categoryName: null })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/tennis-categories/10')
      .send({ ranking_rankingKey: null })
      .expect(400);

    await request(app.getHttpServer())
      .get('/tennis-categories?rankingKey=0')
      .expect(400);
  });

  it('updates tennisCategory.ranking relation when PATCH changes ranking_rankingKey', async () => {
    const existing = {
      catKey: 10,
      categoryName: '2da',
      ranking_rankingKey: 1,
      ranking: { rankingKey: 1, name: 'FVT' },
    };
    const newRanking = { rankingKey: 2, name: 'Club' };

    catRepoMock.findById.mockResolvedValueOnce({ ...existing });
    rankingRepoMock.findById.mockResolvedValueOnce(newRanking);
    catRepoMock.findByNameAndRankingInsensitive.mockResolvedValueOnce(null);
    catRepoMock.update.mockImplementationOnce(async (entity) => entity);

    await request(app.getHttpServer())
      .patch('/tennis-categories/10')
      .send({ ranking_rankingKey: 2 })
      .expect(200)
      .expect(({ body }) => {
        expect(body.ranking_rankingKey).toBe(2);
        expect(body.ranking).toEqual(newRanking);
      });
  });
});
