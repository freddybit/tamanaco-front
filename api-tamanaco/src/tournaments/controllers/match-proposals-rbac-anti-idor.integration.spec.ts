import {
  CanActivate,
  ExecutionContext,
  INestApplication,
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
      'matches:report_self',
    ],
    player: { profileKey: 101, firstName: 'Carlos', firstLastname: 'Mendoza' },
  },
  staff: {
    profileKey: 2,
    email: 'staff@tamanaco.test',
    playerKey: null,
    displayName: 'Staff',
    roles: ['STAFF'],
    permissions: ['backoffice:access', 'tournaments:read', 'matches:update'],
    player: null,
  },
  admin: {
    profileKey: 1,
    email: 'admin@tamanaco.test',
    playerKey: null,
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: ['backoffice:access', 'tournaments:read', 'matches:update', 'matches:report_self'],
    player: null,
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

describe('SPEC-040 Match Proposals RBAC & Anti-IDOR HTTP Matrix', () => {
  let app: INestApplication;
  const mockProposals = {
    getPendingResultsForPlayer: jest.fn().mockResolvedValue({
      awaitingMyConfirmation: [],
      submittedByMe: [],
      disputed: [],
      totalActionable: 0,
    }),
    propose: jest.fn().mockResolvedValue({ proposalKey: 1, status: 'PENDING_CONFIRMATION' }),
    updatePending: jest.fn().mockResolvedValue({ proposalKey: 1, status: 'PENDING_CONFIRMATION' }),
    cancelPending: jest.fn().mockResolvedValue({ cancelled: true, proposalKey: 1 }),
    confirmProposal: jest.fn().mockResolvedValue({ proposal: { status: 'CONFIRMED' }, officialResult: {} }),
    disputeProposal: jest.fn().mockResolvedValue({ proposalKey: 1, status: 'DISPUTED' }),
    listTournamentDisputes: jest.fn().mockResolvedValue([]),
    resolveDispute: jest.fn().mockResolvedValue({ proposal: { status: 'RESOLVED_BY_ADMIN' }, officialResult: {} }),
  };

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
        { provide: MatchProposalsService, useValue: mockProposals },
        { provide: TournamentSummaryService, useValue: {} },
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

  beforeEach(() => jest.clearAllMocks());

  it('allows PLAYER on portal proposal routes and validates required disputeReason (400)', async () => {
    await request(app.getHttpServer())
      .get('/tournaments/portal/pending-results')
      .set('x-test-user', 'player')
      .expect(200);
    expect(mockProposals.getPendingResultsForPlayer).toHaveBeenCalledWith(USERS.player);

    await request(app.getHttpServer())
      .post('/tournaments/portal/1/matches/5/proposal')
      .set('x-test-user', 'player')
      .send({ status: 'COMPLETED', sets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 2 }] })
      .expect(201);

    await request(app.getHttpServer())
      .post('/tournaments/portal/1/matches/5/proposal/dispute')
      .set('x-test-user', 'player')
      .send({ disputeReason: '   ' })
      .expect(400);

    await request(app.getHttpServer())
      .post('/tournaments/portal/1/matches/5/proposal/dispute')
      .set('x-test-user', 'player')
      .send({ disputeReason: 'El set terminó 6-4' })
      .expect(200);

    // Anti-IDOR: reject injected playerKey field
    await request(app.getHttpServer())
      .post('/tournaments/portal/1/matches/5/proposal')
      .set('x-test-user', 'player')
      .send({ status: 'WALKOVER', winnerSlot: 1, playerKey: 999 })
      .expect(400);
  });

  it('blocks PLAYER from admin disputes routes (403) and allows ADMIN/STAFF', async () => {
    await request(app.getHttpServer())
      .get('/tournaments/1/disputes')
      .set('x-test-user', 'player')
      .expect(403);

    await request(app.getHttpServer())
      .post('/tournaments/1/disputes/99/resolve')
      .set('x-test-user', 'player')
      .send({ mode: 'ACCEPT_PROPOSER' })
      .expect(403);

    await request(app.getHttpServer())
      .get('/tournaments/1/disputes')
      .set('x-test-user', 'staff')
      .expect(200);

    await request(app.getHttpServer())
      .post('/tournaments/1/disputes/99/resolve')
      .set('x-test-user', 'admin')
      .send({ mode: 'ACCEPT_PROPOSER' })
      .expect(200);
  });
});
