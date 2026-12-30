import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  INestApplication,
  Injectable,
  UnauthorizedException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { MatchesController } from './matches.controller';
import { TournamentsController } from './tournaments.controller';
import { MatchesService } from '../services/matches.service';
import { StandingsService } from '../services/standings.service';
import { ProgressionService } from '../services/progression.service';
import { MatchProposalsService } from '../services/match-proposals.service';
import { TournamentSummaryService } from '../services/tournament-summary.service';
import { TournamentsService } from '../services/tournaments.service';
import { TournamentsSelfService } from '../services/tournaments-self.service';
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
      throw new UnauthorizedException('Token requerido');
    }
    req.user = USERS[key];
    return true;
  }
}

describe('SPEC-036 PDF Exports RBAC & Anti-IDOR (Esc. 5 & 7)', () => {
  let app: INestApplication;
  const pdfResult = {
    buffer: Buffer.from('%PDF-1.3 fake-test-content'),
    contentType: 'application/pdf',
    filename: 'export-test.pdf',
  };
  const exportStageStandingsPdf = jest.fn(async () => pdfResult);
  const exportGlobalStandingsPdf = jest.fn(async () => pdfResult);
  const exportBracketPdf = jest.fn(async () => pdfResult);
  const assertPlayerEnrolledInTournament = jest.fn(
    async (user: AuthUserDto, tourKey: number) => {
      if (user.playerKey === 101 && tourKey === 1) return;
      throw new ForbiddenException('No participas en este torneo.');
    },
  );
  const findMyParticipationKeyInTournament = jest.fn(
    async (user: AuthUserDto, tourKey: number) => {
      if (user.playerKey === 101 && tourKey === 1) return 55;
      throw new ForbiddenException('No participas en este torneo.');
    },
  );
  const getParticipantTournamentStats = jest.fn(async (tourKey: number, parKey: number) => ({
    tourKey,
    participationKey: parKey,
    players: [
      { profileKey: 101, fullName: 'Carlos Mendoza', docNumber: '28100201', rankingPosition: 1 },
      { profileKey: 202, fullName: 'Luis Paz', docNumber: '29999999', rankingPosition: 2 },
    ],
    totals: { played: 2, won: 1, lost: 1, winPct: 50 },
  }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TournamentsController, MatchesController],
      providers: [
        { provide: TournamentsService, useValue: {} },
        {
          provide: TournamentsSelfService,
          useValue: {
            assertPlayerEnrolledInTournament,
            findMyParticipationKeyInTournament,
          },
        },
        {
          provide: TournamentsPdfExportService,
          useValue: {
            exportStageStandingsPdf,
            exportGlobalStandingsPdf,
            exportBracketPdf,
          },
        },
        { provide: MatchesService, useValue: {} },
        { provide: StandingsService, useValue: { getParticipantTournamentStats } },
        { provide: ProgressionService, useValue: {} },
        { provide: MatchProposalsService, useValue: {} },
        { provide: TournamentSummaryService, useValue: {} },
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
    jest.clearAllMocks();
  });

  it('returns 401 without JWT and 403 for PLAYER on backoffice export routes (Esc. 7)', async () => {
    await request(app.getHttpServer()).get('/tournaments/1/global-standings/export').expect(401);
    await request(app.getHttpServer()).get('/tournaments/1/stages/10/standings/export').expect(401);
    await request(app.getHttpServer()).get('/tournaments/1/stages/20/bracket/export').expect(401);

    await request(app.getHttpServer())
      .get('/tournaments/1/global-standings/export')
      .set('x-test-user', 'player')
      .expect(403);
    await request(app.getHttpServer())
      .get('/tournaments/1/stages/10/standings/export')
      .set('x-test-user', 'player')
      .expect(403);
    await request(app.getHttpServer())
      .get('/tournaments/1/stages/20/bracket/export')
      .set('x-test-user', 'player')
      .expect(403);
  });

  it('allows ADMIN and STAFF on backoffice PDF export routes with proper headers', async () => {
    const res = await request(app.getHttpServer())
      .get('/tournaments/1/global-standings/export?normalizeByPlayed=true')
      .set('x-test-user', 'admin')
      .expect(200);
    expect(res.headers['content-type']).toContain('application/pdf');
    expect(res.headers['content-disposition']).toBe('attachment; filename="export-test.pdf"');
    expect(res.headers['cache-control']).toBe('no-store');
    expect(exportGlobalStandingsPdf).toHaveBeenCalledWith(1, {
      stageKey: undefined,
      normalizeByPlayed: true,
    });

    await request(app.getHttpServer())
      .get('/tournaments/1/stages/10/standings/export')
      .set('x-test-user', 'staff')
      .expect(200);
    await request(app.getHttpServer())
      .get('/tournaments/1/stages/20/bracket/export')
      .set('x-test-user', 'staff')
      .expect(200);
  });

  it('SPEC-039: blocks PLAYER from all tournament PDF exports (403) while allowing ADMIN', async () => {
    await request(app.getHttpServer())
      .get('/tournaments/my-tournaments/1/stages/10/standings/export')
      .set('x-test-user', 'player')
      .expect(403);

    await request(app.getHttpServer())
      .get('/tournaments/my-tournaments/1/stages/20/bracket/export')
      .set('x-test-user', 'player')
      .expect(403);

    await request(app.getHttpServer())
      .get('/tournaments/my-tournaments/1/global-standings/export')
      .set('x-test-user', 'player')
      .expect(403);

    await request(app.getHttpServer())
      .get('/tournaments/my-tournaments/2/stages/20/bracket/export')
      .set('x-test-user', 'player')
      .expect(403);

    // ADMIN still retains export access via backoffice endpoint
    await request(app.getHttpServer())
      .get('/tournaments/1/stages/10/standings/export')
      .set('x-test-user', 'admin')
      .expect(200);
  });

  it('protects participant stats (backoffice vs my-stats Anti-IDOR)', async () => {
    await request(app.getHttpServer()).get('/tournaments/1/participants/55/stats').expect(401);
    await request(app.getHttpServer())
      .get('/tournaments/1/participants/55/stats')
      .set('x-test-user', 'player')
      .expect(403);
    await request(app.getHttpServer())
      .get('/tournaments/1/participants/55/stats')
      .set('x-test-user', 'admin')
      .expect(200);
    expect(getParticipantTournamentStats).toHaveBeenCalledWith(1, 55);

    const myStatsRes = await request(app.getHttpServer())
      .get('/tournaments/my-tournaments/1/my-stats')
      .set('x-test-user', 'player')
      .expect(200);
    expect(findMyParticipationKeyInTournament).toHaveBeenCalledWith(
      expect.objectContaining({ playerKey: 101 }),
      1,
    );
    expect(myStatsRes.body.players).toEqual([
      { profileKey: 101, fullName: 'Carlos Mendoza', docNumber: '28100201', rankingPosition: 1 },
      { profileKey: 202, fullName: 'Luis Paz', docNumber: null, rankingPosition: 2 },
    ]);

    await request(app.getHttpServer())
      .get('/tournaments/my-tournaments/2/my-stats')
      .set('x-test-user', 'player')
      .expect(403);

    await request(app.getHttpServer())
      .get('/tournaments/my-tournaments/1/my-stats?playerKey=999')
      .set('x-test-user', 'player')
      .expect(400);
  });
});
