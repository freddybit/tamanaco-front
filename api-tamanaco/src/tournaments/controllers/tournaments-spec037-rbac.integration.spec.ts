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
import { TournamentsController } from './tournaments.controller';
import { StagesController } from './stages.controller';
import { TournamentsService } from '../services/tournaments.service';
import { TournamentsSelfService } from '../services/tournaments-self.service';
import { TournamentsPdfExportService } from '../services/tournaments-pdf-export.service';
import { StandingsService } from '../services/standings.service';
import { StagesService } from '../services/stages.service';
import { StageEngineService } from '../services/stage-engine.service';
import { TemplateGeneratorService } from '../services/template-generator.service';
import { MatchProposalsService } from '../services/match-proposals.service';
import { TournamentSummaryService } from '../services/tournament-summary.service';
import { PermissionsGuard } from '../../auth/guards/permissions.guard';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';

const USERS: Record<string, AuthUserDto> = {
  admin: {
    profileKey: 1,
    email: 'admin@tamanaco.test',
    playerKey: null,
    displayName: 'Admin',
    roles: ['ADMIN'],
    permissions: [
      'backoffice:access',
      'tournaments:read',
      'tournaments:update',
      'tournaments:delete',
    ],
    player: null,
  },
  staff: {
    profileKey: 2,
    email: 'staff@tamanaco.test',
    playerKey: null,
    displayName: 'Staff',
    roles: ['STAFF'],
    permissions: [
      'backoffice:access',
      'tournaments:read',
      'tournaments:update',
      'tournaments:delete',
    ],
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

describe('SPEC-037 RBAC & DTO validation (delete-impact, remove, deleteStage, replace-participant, swap)', () => {
  let app: INestApplication;
  const getDeleteImpact = jest.fn(async (tourKey: number) => ({
    tourKey,
    tourName: 'Copa Tamanaco',
    status: 'IN_PROGRESS',
    stagesCount: 2,
    matchesCount: 4,
    playedMatchesCount: 2,
    participationsCount: 6,
    chargesCount: 6,
    appliedPaymentsCount: 2,
    appliedPaymentsTotalUsd: 100,
    exclusivePaymentsCount: 1,
    sharedPaymentsCount: 1,
  }));
  const remove = jest.fn(async (tourKey: number, paymentHandling?: string) => ({
    message: `Torneo #${tourKey} eliminado exitosamente`,
    deletedTourKey: tourKey,
    paymentHandling: paymentHandling ?? 'KEEP_CREDIT',
    recalculatedAccountsCount: 2,
    deletedPaymentsCount: 0,
    adjustedPaymentsCount: 0,
  }));
  const deleteStage = jest.fn(async (_tourKey: number, stageKey: number) => ({
    message: `Fase #${stageKey} eliminada exitosamente`,
    deletedStageKey: stageKey,
    deletedSubStagesCount: 2,
    deletedMatchesCount: 6,
    deletedLinksCount: 1,
  }));
  const replaceParticipant = jest.fn(async () => ({
    groupStageKey: 11,
    outgoingParticipationKey: 3,
    incomingParticipationKey: 9,
    updatedMatches: 2,
    resetMatchesCount: 0,
  }));
  const swapParticipants = jest.fn(async () => ({
    updatedStages: [11, 12],
    updatedMatches: 2,
    resetMatchesCount: 0,
  }));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({
      controllers: [TournamentsController, StagesController],
      providers: [
        { provide: TournamentsService, useValue: { getDeleteImpact, remove } },
        { provide: TournamentsSelfService, useValue: {} },
        { provide: TournamentsPdfExportService, useValue: {} },
        { provide: StandingsService, useValue: {} },
        { provide: StagesService, useValue: { deleteStage } },
        {
          provide: StageEngineService,
          useValue: { replaceParticipant, swapParticipants },
        },
        { provide: TemplateGeneratorService, useValue: {} },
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

  it('returns 401 without JWT and 403 for PLAYER across all SPEC-037 endpoints', async () => {
    await request(app.getHttpServer()).get('/tournaments/7/delete-impact').expect(401);
    await request(app.getHttpServer()).delete('/tournaments/7').expect(401);
    await request(app.getHttpServer()).delete('/tournaments/7/stages/10').expect(401);
    await request(app.getHttpServer())
      .post('/tournaments/7/stages/10/replace-participant')
      .send({ groupStageKey: 11, outgoingParticipationKey: 3, incomingParticipationKey: 9 })
      .expect(401);

    await request(app.getHttpServer())
      .get('/tournaments/7/delete-impact')
      .set('x-test-user', 'player')
      .expect(403);
    await request(app.getHttpServer())
      .delete('/tournaments/7?paymentHandling=KEEP_CREDIT')
      .set('x-test-user', 'player')
      .expect(403);
    await request(app.getHttpServer())
      .delete('/tournaments/7/stages/10')
      .set('x-test-user', 'player')
      .expect(403);
    await request(app.getHttpServer())
      .post('/tournaments/7/stages/10/replace-participant')
      .set('x-test-user', 'player')
      .send({ groupStageKey: 11, outgoingParticipationKey: 3, incomingParticipationKey: 9 })
      .expect(403);
    await request(app.getHttpServer())
      .post('/tournaments/7/stages/10/swap')
      .set('x-test-user', 'player')
      .send({
        sourceStageKey: 11,
        sourceParticipationKey: 3,
        targetStageKey: 12,
        targetParticipationKey: 4,
      })
      .expect(403);
  });

  it('allows ADMIN and STAFF and validates DTOs/query params strictly', async () => {
    await request(app.getHttpServer())
      .get('/tournaments/7/delete-impact')
      .set('x-test-user', 'admin')
      .expect(200);
    expect(getDeleteImpact).toHaveBeenCalledWith(7);

    await request(app.getHttpServer())
      .delete('/tournaments/7?paymentHandling=REVERSE_APPLIED_PAYMENTS')
      .set('x-test-user', 'staff')
      .expect(200);
    expect(remove).toHaveBeenCalledWith(7, 'REVERSE_APPLIED_PAYMENTS');

    await request(app.getHttpServer())
      .delete('/tournaments/7?paymentHandling=INVALID')
      .set('x-test-user', 'admin')
      .expect(400);

    await request(app.getHttpServer())
      .delete('/tournaments/7/stages/10')
      .set('x-test-user', 'admin')
      .expect(200);
    expect(deleteStage).toHaveBeenCalledWith(7, 10);

    await request(app.getHttpServer())
      .post('/tournaments/7/stages/10/replace-participant')
      .set('x-test-user', 'staff')
      .send({
        groupStageKey: 11,
        outgoingParticipationKey: 3,
        incomingParticipationKey: 9,
        confirmResetPlayedMatches: true,
      })
      .expect(201);
    expect(replaceParticipant).toHaveBeenCalledWith(7, 10, {
      groupStageKey: 11,
      outgoingParticipationKey: 3,
      incomingParticipationKey: 9,
      confirmResetPlayedMatches: true,
    });

    await request(app.getHttpServer())
      .post('/tournaments/7/stages/10/replace-participant')
      .set('x-test-user', 'admin')
      .send({
        groupStageKey: 11,
        outgoingParticipationKey: 3,
        incomingParticipationKey: 9,
        extraField: true,
      })
      .expect(400);

    await request(app.getHttpServer())
      .post('/tournaments/7/stages/10/swap')
      .set('x-test-user', 'admin')
      .send({
        sourceStageKey: 11,
        sourceParticipationKey: 3,
        targetStageKey: 12,
        targetParticipationKey: 4,
        confirmResetPlayedMatches: true,
      })
      .expect(201);
    expect(swapParticipants).toHaveBeenCalled();
  });
});
