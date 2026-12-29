import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  Injectable,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MatchesController } from './matches.controller';
import { MatchesService } from '../services/matches.service';
import { StandingsService } from '../services/standings.service';
import { ProgressionService } from '../services/progression.service';
import { TournamentsPdfExportService } from '../services/tournaments-pdf-export.service';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

const USERS: Record<string, AuthUserDto> = {
  admin: {
    profileKey: 1,
    email: 'admin@tamanaco.test',
    playerKey: null,
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: ['backoffice:access', 'tournaments:read'],
    player: null,
  },
  staff: {
    profileKey: 2,
    email: 'staff@tamanaco.test',
    playerKey: null,
    displayName: 'Staff',
    roles: ['STAFF'],
    permissions: ['backoffice:access', 'tournaments:read'],
    player: null,
  },
  player: {
    profileKey: 3,
    email: 'player@tamanaco.test',
    playerKey: 101,
    displayName: 'Player',
    roles: ['PLAYER'],
    permissions: ['players:read_self', 'payments:read_self', 'tournaments:read_self'],
    player: { profileKey: 101, firstName: 'Carlos', firstLastname: 'Mendoza' },
  },
};

@Injectable()
class TestAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthUserDto;
    }>();
    const key = req.headers['x-test-user'];
    if (!key || !USERS[key]) {
      throw new UnauthorizedException('Token de autenticación requerido');
    }
    req.user = USERS[key];
    return true;
  }
}

describe('GET /tournaments/:tourKey/global-standings RBAC & Query Validation (SPEC-035)', () => {
  let app: INestApplication;
  const getGlobalStandings = jest.fn(async () => ({
    tourKey: 7,
    tourName: 'Copa Tamanaco',
    modality: 'SINGLES',
    scope: 'ALL_GROUP_STAGES',
    stageKeys: [10],
    availableStages: [{ stageKey: 10, stageName: 'Grupos', format: 'ROUND_ROBIN' }],
    referenceStageKey: 10,
    referenceStageName: 'Grupos',
    normalizeByPlayed: true,
    appliedTiebreakers: ['POINTS', 'GAMES_DIFF'],
    appliedPoints: { pointsWin: 3, pointsLoss: 1, pointsWalkoverWin: 3, pointsWalkoverLoss: 0 },
    rows: [],
  }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [MatchesController],
      providers: [
        { provide: MatchesService, useValue: {} },
        { provide: StandingsService, useValue: { getGlobalStandings } },
        { provide: ProgressionService, useValue: {} },
        { provide: TournamentsPdfExportService, useValue: {} },
        { provide: APP_GUARD, useClass: TestAuthGuard },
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
    getGlobalStandings.mockClear();
  });

  it('returns 401 without token and 403 for PLAYER (Scenario 7)', async () => {
    await request(app.getHttpServer()).get('/tournaments/7/global-standings').expect(401);
    await request(app.getHttpServer())
      .get('/tournaments/7/global-standings')
      .set('x-test-user', 'player')
      .expect(403);
    expect(getGlobalStandings).not.toHaveBeenCalled();
  });

  it('allows ADMIN and STAFF and parses query params strictly', async () => {
    await request(app.getHttpServer())
      .get('/tournaments/7/global-standings?stageKey=10&normalizeByPlayed=true')
      .set('x-test-user', 'admin')
      .expect(200);
    expect(getGlobalStandings).toHaveBeenCalledWith(7, { stageKey: 10, normalizeByPlayed: true });

    await request(app.getHttpServer())
      .get('/tournaments/7/global-standings?normalizeByPlayed=false')
      .set('x-test-user', 'staff')
      .expect(200);
    expect(getGlobalStandings).toHaveBeenLastCalledWith(7, {
      stageKey: undefined,
      normalizeByPlayed: false,
    });
  });

  it('rejects invalid query params and non-whitelisted fields with 400', async () => {
    await request(app.getHttpServer())
      .get('/tournaments/7/global-standings?normalizeByPlayed=abc')
      .set('x-test-user', 'admin')
      .expect(400);

    await request(app.getHttpServer())
      .get('/tournaments/7/global-standings?stageKey=0')
      .set('x-test-user', 'admin')
      .expect(400);

    await request(app.getHttpServer())
      .get('/tournaments/7/global-standings?extra=1')
      .set('x-test-user', 'admin')
      .expect(400);

    await request(app.getHttpServer())
      .get('/tournaments/not-a-number/global-standings')
      .set('x-test-user', 'admin')
      .expect(400);
  });
});
