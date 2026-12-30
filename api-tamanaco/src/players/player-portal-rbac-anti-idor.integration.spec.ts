import {
  CanActivate,
  ExecutionContext,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { APP_GUARD, Reflector } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import type { AuthUserDto } from '../auth/interfaces/auth.interfaces';
import { AccountsController } from '../auth/controllers/accounts.controller';
import { AccountsService } from '../auth/services/accounts.service';
import { AuthController } from '../auth/controllers/auth.controller';
import { AuthService } from '../auth/services/auth.service';
import { PlayersController } from './controllers/players.controller';
import { PlayersService } from './services/players.service';
import { TournamentsController } from '../tournaments/controllers/tournaments.controller';
import { TournamentsService } from '../tournaments/services/tournaments.service';
import { TournamentsSelfService } from '../tournaments/services/tournaments-self.service';
import { TournamentsPdfExportService } from '../tournaments/services/tournaments-pdf-export.service';
import { StandingsService } from '../tournaments/services/standings.service';
import { MatchProposalsService } from '../tournaments/services/match-proposals.service';
import { TournamentSummaryService } from '../tournaments/services/tournament-summary.service';

const USERS: Record<string, AuthUserDto> = {
  player: {
    profileKey: 10,
    email: 'player@tamanaco.com',
    playerKey: 101,
    displayName: 'Carlos Mendoza',
    roles: ['PLAYER'],
    permissions: [
      'players:read_self',
      'players:update_self',
      'players:delete_self',
      'players:read_directory',
      'payments:read_self',
      'tournaments:read_self',
      'tournaments:read_portal',
      'storage:upload',
    ],
    player: { profileKey: 101, firstName: 'Carlos', firstLastname: 'Mendoza' },
  },
  admin: {
    profileKey: 1,
    email: 'admin@tamanaco.com',
    playerKey: null,
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: [
      'backoffice:access',
      'accounts:read',
      'accounts:manage',
      'players:read',
      'players:update',
      'tournaments:read',
      'payments:read',
    ],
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
    if (!key || !USERS[key]) {
      return false;
    }
    req.user = USERS[key];
    return true;
  }
}

describe('SPEC-039 Player Portal RBAC & Anti-IDOR HTTP Matrix', () => {
  let app: INestApplication;

  const updateMyEmail = jest.fn().mockResolvedValue({
    accessToken: 'new.jwt',
    expiresIn: '8h',
    user: { ...USERS.player, email: 'nuevo@tamanaco.com' },
  });
  const updateMyPassword = jest.fn().mockResolvedValue({ updated: true });
  const getMyProfile = jest.fn().mockResolvedValue({ profileKey: 101, firstName: 'Carlos' });
  const updateMyProfile = jest.fn().mockResolvedValue({ profileKey: 101, firstName: 'Carlos Jr' });
  const deactivateMyProfile = jest.fn().mockResolvedValue({ deactivated: true });
  const listDirectory = jest.fn().mockResolvedValue([
    {
      profileKey: 202,
      fullName: 'Ana Pérez',
      sex: 'Femenino',
      age: 26,
      identityDocument: { type: 'V', docNumber: '26111222' },
      photoOneUrl: null,
      clubs: [{ clubKey: 1, clubName: 'Tamanaco' }],
      tennisCategories: [],
      stats: null,
    },
  ]);
  const getDirectoryProfile = jest.fn().mockResolvedValue({
    profileKey: 202,
    fullName: 'Ana Pérez',
    sex: 'Femenino',
    age: 26,
    identityDocument: { type: 'V', docNumber: '26111222' },
    photoOneUrl: null,
    photoTwoUrl: null,
    clubs: [],
    tennisCategories: [],
    stats: null,
  });
  const getMyMatchHistory = jest.fn().mockResolvedValue({
    profileKey: 101,
    summary: { total: 1, played: 1, won: 1, lost: 0, pending: 0, byes: 0 },
    matches: [],
  });
  const getPlayerMatchHistory = jest.fn().mockResolvedValue({
    profileKey: 202,
    summary: { total: 0, played: 0, won: 0, lost: 0, pending: 0, byes: 0 },
    matches: [],
  });
  const getMyTournamentsSummary = jest.fn().mockResolvedValue([{ tourKey: 1, isEnrolled: true }]);
  const getExploreTournaments = jest.fn().mockResolvedValue([{ tourKey: 2, isEnrolled: false }]);
  const getPortalTournamentDetail = jest.fn().mockResolvedValue({
    tournament: { tourKey: 2, tourName: 'Copa Primavera' },
    isEnrolled: false,
    myParticipationKey: null,
    participations: [{ partKey: 5, label: 'Ana Pérez', players: [{ profileKey: 202, fullName: 'Ana Pérez', photoUrl: null }] }],
    graph: { stages: [], links: [] },
    standingsByStage: [],
    globalStandings: null,
    myMatches: [],
  });
  const getPortalParticipantStats = jest.fn().mockResolvedValue({
    players: [{ profileKey: 202, fullName: 'Ana Pérez', docNumber: null }],
  });

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [
        AuthController,
        AccountsController,
        PlayersController,
        TournamentsController,
      ],
      providers: [
        Reflector,
        { provide: APP_GUARD, useClass: HeaderAuthGuard },
        { provide: APP_GUARD, useClass: PermissionsGuard },
        {
          provide: AuthService,
          useValue: {
            login: jest.fn(),
            getMe: jest.fn().mockResolvedValue(USERS.player),
            updateMyEmail,
            updateMyPassword,
          },
        },
        {
          provide: AccountsService,
          useValue: {
            listProfiles: jest.fn().mockResolvedValue([]),
          },
        },
        {
          provide: PlayersService,
          useValue: {
            getMyProfile,
            updateMyProfile,
            deactivateMyProfile,
            listDirectory,
            getDirectoryProfile,
            getMyMatchHistory,
            getPlayerMatchHistory,
            findAll: jest.fn(),
            findOne: jest.fn(),
            update: jest.fn(),
            deleteById: jest.fn(),
          },
        },
        { provide: TournamentsService, useValue: { findAll: jest.fn(), findOne: jest.fn() } },
        {
          provide: TournamentsSelfService,
          useValue: {
            getMyTournaments: jest.fn().mockResolvedValue([]),
            getMyTournamentsSummary,
            getExploreTournaments,
            getPortalTournamentDetail,
            getPortalParticipantStats,
          },
        },
        { provide: TournamentsPdfExportService, useValue: {} },
        { provide: StandingsService, useValue: {} },
        { provide: MatchProposalsService, useValue: {} },
        { provide: TournamentSummaryService, useValue: {} },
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

  it('allows PLAYER self-service profile read/edit/deactivate and rejects forbidden fields (400)', async () => {
    await request(app.getHttpServer()).get('/players/me').set('x-test-user', 'player').expect(200);
    expect(getMyProfile).toHaveBeenCalledWith(USERS.player);

    await request(app.getHttpServer())
      .patch('/players/me')
      .set('x-test-user', 'player')
      .send({ firstName: 'Carlos Jr', clubsKeys: [1] })
      .expect(200);
    expect(updateMyProfile).toHaveBeenCalled();

    // Forbidden fields rejected by forbidNonWhitelisted
    await request(app.getHttpServer())
      .patch('/players/me')
      .set('x-test-user', 'player')
      .send({ tennisCategoriesKeys: [9] })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/players/me')
      .set('x-test-user', 'player')
      .send({ isActive: true })
      .expect(400);

    await request(app.getHttpServer())
      .delete('/players/me')
      .set('x-test-user', 'player')
      .send({ currentPassword: 'Secret123!' })
      .expect(200);
    expect(deactivateMyProfile).toHaveBeenCalled();

    // Admin update endpoint remains strictly blocked for PLAYER
    await request(app.getHttpServer())
      .patch('/players/202')
      .set('x-test-user', 'player')
      .send({ firstName: 'Hacked' })
      .expect(403);
  });

  it('allows PLAYER public directory with strict projection and blocks /accounts/profiles (403)', async () => {
    const res = await request(app.getHttpServer())
      .get('/players/directory?search=Ana')
      .set('x-test-user', 'player')
      .expect(200);
    expect(res.body[0].identityDocument).toEqual({ type: 'V', docNumber: '26111222' });
    expect(res.body[0].emails).toBeUndefined();
    expect(res.body[0].phones).toBeUndefined();
    expect(res.body[0].account).toBeUndefined();
    expect(res.body[0].roles).toBeUndefined();

    await request(app.getHttpServer())
      .get('/players/directory/202')
      .set('x-test-user', 'player')
      .expect(200);

    await request(app.getHttpServer())
      .get('/accounts/profiles')
      .set('x-test-user', 'player')
      .expect(403);

    await request(app.getHttpServer())
      .get('/players')
      .set('x-test-user', 'player')
      .expect(403);
  });

  it('allows PLAYER email/password updates and enforces password length (8..72)', async () => {
    await request(app.getHttpServer())
      .patch('/auth/me/email')
      .set('x-test-user', 'player')
      .send({ currentPassword: 'Secret123!', newEmail: 'nuevo@tamanaco.com' })
      .expect(200);
    expect(updateMyEmail).toHaveBeenCalledWith(10, {
      currentPassword: 'Secret123!',
      newEmail: 'nuevo@tamanaco.com',
    });

    await request(app.getHttpServer())
      .patch('/auth/me/password')
      .set('x-test-user', 'player')
      .send({ currentPassword: 'Secret123!', newPassword: 'short' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/auth/me/password')
      .set('x-test-user', 'player')
      .send({ currentPassword: 'Secret123!', newPassword: 'NewStrongPassword1!' })
      .expect(200);
    expect(updateMyPassword).toHaveBeenCalled();
  });

  it('serves /tournaments/portal/my, /explore, /:tourKey and sanitized stats', async () => {
    const myRes = await request(app.getHttpServer())
      .get('/tournaments/portal/my')
      .set('x-test-user', 'player')
      .expect(200);
    expect(myRes.body[0].isEnrolled).toBe(true);

    const exRes = await request(app.getHttpServer())
      .get('/tournaments/portal/explore')
      .set('x-test-user', 'player')
      .expect(200);
    expect(exRes.body[0].isEnrolled).toBe(false);

    const detailRes = await request(app.getHttpServer())
      .get('/tournaments/portal/2')
      .set('x-test-user', 'player')
      .expect(200);
    expect(detailRes.body.participations[0].delinquencyStatus).toBeUndefined();
    expect(detailRes.body.participations[0].charges).toBeUndefined();

    const statsRes = await request(app.getHttpServer())
      .get('/tournaments/portal/2/participants/5/stats')
      .set('x-test-user', 'player')
      .expect(200);
    expect(statsRes.body.players[0].docNumber).toBeNull();
  });

  it('enforces RBAC and Anti-IDOR on match history routes', async () => {
    await request(app.getHttpServer())
      .get('/players/me/matches')
      .set('x-test-user', 'player')
      .expect(200);
    expect(getMyMatchHistory).toHaveBeenCalledWith(USERS.player);

    // ADMIN lacks players:read_self
    await request(app.getHttpServer())
      .get('/players/me/matches')
      .set('x-test-user', 'admin')
      .expect(403);

    // Directory match history allows PLAYER and ADMIN
    await request(app.getHttpServer())
      .get('/players/directory/202/matches')
      .set('x-test-user', 'player')
      .expect(200);
    expect(getPlayerMatchHistory).toHaveBeenCalledWith(202, { requireActive: true });

    await request(app.getHttpServer())
      .get('/players/directory/202/matches')
      .set('x-test-user', 'admin')
      .expect(200);

    // Anti-IDOR: PLAYER cannot read another player's backoffice /players/:id/matches
    await request(app.getHttpServer())
      .get('/players/202/matches')
      .set('x-test-user', 'player')
      .expect(403);

    // Self allowed on /players/:myId/matches
    await request(app.getHttpServer())
      .get('/players/101/matches')
      .set('x-test-user', 'player')
      .expect(200);
    expect(getPlayerMatchHistory).toHaveBeenCalledWith(101, { requireActive: false });

    // ADMIN allowed on any /players/:id/matches
    await request(app.getHttpServer())
      .get('/players/202/matches')
      .set('x-test-user', 'admin')
      .expect(200);
  });
});
