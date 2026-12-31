import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
} from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { AuthUserDto } from '../../auth/interfaces/auth.interfaces';
import { Match } from '../entities/match.entity';
import { MatchResultProposal } from '../entities/match-result-proposal.entity';
import { MatchProposalsService } from './match-proposals.service';
import { MatchesService } from './matches.service';

const makeUser = (profileKey: number, playerKey: number | null, name = 'User'): AuthUserDto => ({
  profileKey,
  playerKey,
  email: `${name.toLowerCase()}@tamanaco.test`,
  displayName: name,
  roles: playerKey ? ['PLAYER'] : ['ADMIN'],
  permissions: playerKey ? ['matches:report_self'] : ['matches:update', 'tournaments:read'],
  player: playerKey ? { profileKey: playerKey, firstName: name, firstLastname: 'Test' } : null,
});

describe('MatchProposalsService (SPEC-040)', () => {
  let service: MatchProposalsService;
  let dataSource: DataSource;
  let matchesService: jest.Mocked<MatchesService>;
  let queryRunner: any;
  let currentMatch: any;
  let currentProposal: MatchResultProposal | null;

  const userA1 = makeUser(11, 101, 'A1');
  const userA2 = makeUser(12, 102, 'A2');
  const userB1 = makeUser(21, 201, 'B1');
  const userB2 = makeUser(22, 202, 'B2');
  const userC = makeUser(31, 301, 'C');
  const adminUser = makeUser(1, null, 'Admin');

  beforeEach(() => {
    currentProposal = null;
    currentMatch = {
      matchKey: 50,
      isBye: false,
      roundNumber: 1,
      tournamentStage_tournamentStageKey: 5,
      tournamentStage: { tournament_tourKey: 1, stageName: 'Grupo A' },
      playerMatches: [
        { slotNumber: 1, player_profileKey: 101, double_doubleKey: null },
        { slotNumber: 2, player_profileKey: 201, double_doubleKey: null },
      ],
      recordStatusMatches: [
        { recordStatusMatchKey: 1, dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'PENDING' } },
      ],
    };

    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      isTransactionActive: true,
      manager: {
        findOne: jest.fn(async (entity: any, opts: any) => {
          if (entity === Match) return opts?.lock ? { matchKey: currentMatch.matchKey } : currentMatch;
          if (entity === MatchResultProposal) {
            return currentProposal ? { ...currentProposal, match: currentMatch } : null;
          }
          return null;
        }),
        create: jest.fn((_e, d) => ({ proposalKey: 99, ...d })),
        save: jest.fn(async (_e, d) => {
          currentProposal = { ...d, proposalKey: 99 };
          return currentProposal;
        }),
        update: jest.fn(async (_e, _where, patch) => {
          if (currentProposal) {
            currentProposal = { ...currentProposal, ...patch };
          }
          return { affected: 1 };
        }),
      },
    };

    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
      getRepository: jest.fn(),
    } as unknown as DataSource;

    matchesService = {
      validateResultPayload: jest.fn((dto: any) => ({
        sets: dto.status === 'WALKOVER' ? [] : (dto.sets ?? []),
        winnerSlot: dto.winnerSlot ?? 1,
      })),
      recordResultWithManager: jest.fn(async () => ({
        matchKey: 50,
        status: 'COMPLETED',
        winnerParticipationKey: 1,
      })),
    } as unknown as jest.Mocked<MatchesService>;

    service = new MatchProposalsService(dataSource, matchesService);
  });

  const setDoublesMatch = () => {
    currentMatch.playerMatches = [
      {
        slotNumber: 1,
        player_profileKey: null,
        double_doubleKey: 10,
        double: { playerDoubles: [{ player_profileKey: 101 }, { player_profileKey: 102 }] },
      },
      {
        slotNumber: 2,
        player_profileKey: null,
        double_doubleKey: 20,
        double: { playerDoubles: [{ player_profileKey: 201 }, { player_profileKey: 202 }] },
      },
    ];
  };

  it('Esc. 1: allows Singles proposal and opponent confirmation inside one atomic transaction', async () => {
    const proposed = await service.propose(userA1, 1, 50, {
      status: 'COMPLETED',
      sets: [
        { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
        { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 3 },
      ],
    });
    expect(proposed?.status).toBe('PENDING_CONFIRMATION');
    expect(matchesService.recordResultWithManager).not.toHaveBeenCalled();

    const confirmed = await service.confirmProposal(userB1, 1, 50);
    expect(confirmed?.proposal.status).toBe('CONFIRMED');
    expect(matchesService.recordResultWithManager).toHaveBeenCalledTimes(1);
    expect(queryRunner.commitTransaction).toHaveBeenCalledTimes(2);
  });

  it('Esc. 2 & 3: blocks Doubles proposer & teammate from self-confirming (403) and lets 1 rival confirm', async () => {
    setDoublesMatch();
    await service.propose(userA1, 1, 50, {
      status: 'COMPLETED',
      sets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 2 }],
    });

    await expect(service.confirmProposal(userA1, 1, 50)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.confirmProposal(userA2, 1, 50)).rejects.toBeInstanceOf(ForbiddenException);
    await expect(
      service.disputeProposal(userA2, 1, 50, { disputeReason: 'No quiero' }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    const confirmed = await service.confirmProposal(userB2, 1, 50);
    expect(confirmed?.proposal.status).toBe('CONFIRMED');
    expect(matchesService.recordResultWithManager).toHaveBeenCalledTimes(1);
  });

  it('Esc. 4: allows proposer to edit and cancel while PENDING_CONFIRMATION', async () => {
    await service.propose(userA1, 1, 50, {
      status: 'COMPLETED',
      sets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 }],
    });

    const updated = await service.updatePending(userA1, 1, 50, {
      status: 'COMPLETED',
      sets: [{ setNumber: 1, gamesPlayerOne: 7, gamesPlayerTwo: 5 }],
    });
    expect(updated?.proposedSets[0].gamesPlayerOne).toBe(7);

    const cancelled = await service.cancelPending(userA1, 1, 50);
    expect(cancelled).toEqual({ cancelled: true, proposalKey: 99 });
    expect(currentProposal?.status).toBe('CANCELLED');
  });

  it('Esc. 5 & 6: disputes with reason + counter-score and admin resolves ACCEPT_COUNTER / CUSTOM', async () => {
    await service.propose(userA1, 1, 50, {
      status: 'COMPLETED',
      sets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 }],
    });

    const disputed = await service.disputeProposal(userB1, 1, 50, {
      disputeReason: 'El marcador real fue 4-6',
      counterResult: {
        status: 'COMPLETED',
        sets: [{ setNumber: 1, gamesPlayerOne: 4, gamesPlayerTwo: 6 }],
      },
    });
    expect(disputed?.status).toBe('DISPUTED');
    expect(disputed?.counterStatus).toBe('COMPLETED');

    const resolved = await service.resolveDispute(adminUser, 1, 99, {
      mode: 'ACCEPT_COUNTER',
      adminNote: 'Verificado con árbitro',
    });
    expect(resolved?.proposal.status).toBe('RESOLVED_BY_ADMIN');
    expect(resolved?.proposal.resolutionSource).toBe('ACCEPT_COUNTER');
    expect(matchesService.recordResultWithManager).toHaveBeenCalledWith(
      queryRunner.manager,
      1,
      50,
      expect.objectContaining({
        status: 'COMPLETED',
        sets: [{ setNumber: 1, gamesPlayerOne: 4, gamesPlayerTwo: 6 }],
      }),
    );
  });

  it('Esc. 8: rejects BYE, COMPLETED, and third-party player proposals', async () => {
    await expect(
      service.propose(userC, 1, 50, { status: 'WALKOVER', winnerSlot: 1 }),
    ).rejects.toBeInstanceOf(ForbiddenException);

    currentMatch.isBye = true;
    await expect(
      service.propose(userA1, 1, 50, { status: 'WALKOVER', winnerSlot: 1 }),
    ).rejects.toBeInstanceOf(BadRequestException);

    currentMatch.isBye = false;
    currentMatch.recordStatusMatches = [
      { recordStatusMatchKey: 2, dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } },
    ];
    await expect(
      service.propose(userA1, 1, 50, { status: 'WALKOVER', winnerSlot: 1 }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('Esc. 10: supports WALKOVER and RETIRED proposals', async () => {
    const wo = await service.propose(userA1, 1, 50, {
      status: 'WALKOVER',
      winnerSlot: 1,
    });
    expect(wo?.proposedStatus).toBe('WALKOVER');
    expect(wo?.proposedWinnerSlot).toBe(1);

    currentProposal = null;
    const ret = await service.propose(userB1, 1, 50, {
      status: 'RETIRED',
      winnerSlot: 2,
      sets: [{ setNumber: 1, gamesPlayerOne: 2, gamesPlayerTwo: 5 }],
    });
    expect(ret?.proposedStatus).toBe('RETIRED');
    expect(ret?.proposedWinnerSlot).toBe(2);
  });

  it('notifies rival(s) post-commit on propose and does not notify on conflict rollback', async () => {
    const notifications = {
      notifyMatchProposalCreated: jest.fn().mockRejectedValue(new Error('fcm down')),
      notifyMatchProposalDisputed: jest.fn().mockResolvedValue(undefined),
      notifyMatchResultOfficial: jest.fn().mockResolvedValue(undefined),
      notifyMatchAssignedOrUpdated: jest.fn().mockResolvedValue(undefined),
    };
    const svc = new MatchProposalsService(
      dataSource,
      matchesService,
      notifications as any,
    );

    const created = await svc.propose(userA1, 1, 50, {
      status: 'WALKOVER',
      winnerSlot: 1,
    });
    await new Promise((r) => setImmediate(r));

    expect(created?.status).toBe('PENDING_CONFIRMATION');
    expect(notifications.notifyMatchProposalCreated).toHaveBeenCalledTimes(1);
    expect(notifications.notifyMatchProposalCreated).toHaveBeenCalledWith(
      expect.objectContaining({
        tourKey: 1,
        matchKey: 50,
        recipientPlayerKeys: expect.arrayContaining([201]),
      }),
    );

    notifications.notifyMatchProposalCreated.mockClear();
    await expect(
      svc.propose(userB1, 1, 50, { status: 'WALKOVER', winnerSlot: 2 }),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(notifications.notifyMatchProposalCreated).not.toHaveBeenCalled();
  });
});
