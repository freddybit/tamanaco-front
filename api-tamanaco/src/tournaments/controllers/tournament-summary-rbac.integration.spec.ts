import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  NotFoundException,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { TournamentsController } from './tournaments.controller';
import { TournamentsService } from '../services/tournaments.service';
import { TournamentsSelfService } from '../services/tournaments-self.service';
import { TournamentsPdfExportService } from '../services/tournaments-pdf-export.service';
import { StandingsService } from '../services/standings.service';
import { MatchProposalsService } from '../services/match-proposals.service';
import { TournamentSummaryService } from '../services/tournament-summary.service';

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
  player: {
    profileKey: 10,
    email: 'player@tamanaco.test',
    playerKey: 101,
    displayName: 'Carlos Mendoza',
    roles: ['PLAYER'],
    permissions: [
      'players:read_self',
      'tournaments:read_self',
      'tournaments:read_portal',
    ],
    player: { profileKey: 101, firstName: 'Carlos', firstLastname: 'Mendoza' },
  },
};

class HeaderAuthGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<{
      headers: Record<string, string | undefined>;
      user?: AuthUserDto;
    }>();
    const key = req.headers['x-test-user'];
    if (!key || !USERS[key]) return false;
    req.user = USERS[key];
    return true;
  }
}

describe('SPEC-041 Tournament Summary RBAC HTTP Matrix', () => {
  let app: INestApplication;
  const getTournamentSummary = jest.fn(async (tourKey: number) => {
    if (tourKey === 404) {
      throw new NotFoundException(`Torneo #404 no encontrado`);
    }
    return {
      tournament: { tourKey, tourName: 'Open Tamanaco', status: 'COMPLETED' },
      isPreliminary: false,
      participantsCount: 8,
      totals: {
        totalScheduledMatches: 7,
        matchesPlayed: 7,
        matchesPending: 0,
        walkovers: 0,
        retirements: 0,
        totalSets: 15,
        totalGames: 132,
      },
      podiumSource: 'ELIMINATION_FINAL',
      champion: null,
      runnerUp: null,
      closestMatch: null,
    };
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TournamentsController],
      providers: [
        Reflector,
        { provide: APP_GUARD, useClass: HeaderAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
        { provide: TournamentsService, useValue: {} },
        { provide: TournamentsSelfService, useValue: {} },
        { provide: TournamentsPdfExportService, useValue: {} },
        { provide: StandingsService, useValue: {} },
        { provide: MatchProposalsService, useValue: {} },
        { provide: TournamentSummaryService, useValue: { getTournamentSummary } },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }),
    );
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('allows ADMIN (200), denies PLAYER (403) and propagates 404', async () => {
    const res = await request(app.getHttpServer())
      .get('/tournaments/5/summary')
      .set('x-test-user', 'admin')
      .expect(200);
    expect(res.body.tournament.tourKey).toBe(5);

    await request(app.getHttpServer())
      .get('/tournaments/5/summary')
      .set('x-test-user', 'player')
      .expect(403);

    await request(app.getHttpServer())
      .get('/tournaments/404/summary')
      .set('x-test-user', 'admin')
      .expect(404);
  });
});
