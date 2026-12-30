import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { MatchesService } from './matches.service';
import { StageEngineService } from './stage-engine.service';
import { ProgressionService } from './progression.service';
import { PlayerStatsSyncService } from '../../shared/services/player-stats-sync.service';
import { Match } from '../entities/match.entity';
import { Participation } from '../entities/participation.entity';
import { MatchResultProposal } from '../entities/match-result-proposal.entity';

describe('MatchesService (SPEC-021)', () => {
  let service: MatchesService;
  let progressionService: jest.Mocked<ProgressionService>;
  let stageEngineService: jest.Mocked<StageEngineService>;
  let playerStatsSyncService: jest.Mocked<PlayerStatsSyncService>;
  let queryRunner: any;

  beforeEach(() => {
    progressionService = {
      propagateOutcome: jest.fn().mockResolvedValue([200]),
    } as unknown as jest.Mocked<ProgressionService>;

    stageEngineService = {
      resolveMatchStatus: jest.fn().mockResolvedValue({ matchStatusKey: 3, statusName: 'COMPLETED' }),
    } as unknown as jest.Mocked<StageEngineService>;

    queryRunner = {
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      isTransactionActive: true,
      manager: {
        findOne: jest.fn(),
        create: jest.fn((_e, d) => d),
        save: jest.fn(async (_e, d) => d),
        update: jest.fn().mockResolvedValue({ affected: 1 }),
        delete: jest.fn(),
      },
    };

    const dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
    } as unknown as DataSource;

    playerStatsSyncService = {
      extractMatchPlayerKeys: jest.fn().mockResolvedValue([1, 2]),
      syncPlayersStatsWithManager: jest.fn().mockResolvedValue(undefined),
      computeForPlayers: jest.fn().mockResolvedValue(new Map()),
    } as unknown as jest.Mocked<PlayerStatsSyncService>;

    service = new MatchesService(
      dataSource,
      stageEngineService,
      progressionService,
      playerStatsSyncService,
    );
  });

  const setupMatch = () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === Match) {
        if (opts?.lock) {
          return { matchKey: 10 };
        }
        return {
          matchKey: 10,
          isBye: false,
          tournamentStage_tournamentStageKey: 5,
          tournamentStage: { tournament_tourKey: 1 },
          playerMatches: [
            { slotNumber: 1, player_profileKey: 1, double_doubleKey: null },
            { slotNumber: 2, player_profileKey: 2, double_doubleKey: null },
          ],
        };
      }
      if (entity === Participation) {
        return { partKey: opts.where.player_profileKey === 1 ? 101 : 102 };
      }
      return null;
    });
  };

  const setupDoublesMatch = () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === Match) {
        if (opts?.lock) {
          return { matchKey: 20 };
        }
        return {
          matchKey: 20,
          isBye: false,
          tournamentStage_tournamentStageKey: 5,
          tournamentStage: { tournament_tourKey: 2 },
          playerMatches: [
            { slotNumber: 1, player_profileKey: null, double_doubleKey: 10 },
            { slotNumber: 2, player_profileKey: null, double_doubleKey: 11 },
          ],
        };
      }
      if (entity === Participation) {
        return { partKey: opts.where.double_doubleKey === 10 ? 201 : 202 };
      }
      return null;
    });
  };

  it('determines winner from sets including tie-break and propagates outcome using scalar update', async () => {
    setupMatch();
    const res = await service.recordResult(1, 10, {
      status: 'COMPLETED',
      sets: [
        { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
        {
          setNumber: 2,
          gamesPlayerOne: 6,
          gamesPlayerTwo: 6,
          tieBreak: true,
          tiePlayerOne: 7,
          tiePlayerTwo: 5,
        },
      ],
    });
    expect(res.winnerParticipationKey).toBe(101);
    expect(res.affectedMatches).toEqual([200]);
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      Match,
      { matchKey: 10 },
      { winnerParticipationKey: 101, isWalkover: false, isRetired: false },
    );
    expect(queryRunner.manager.save).not.toHaveBeenCalledWith(Match, expect.anything());
    expect(progressionService.propagateOutcome).toHaveBeenCalledWith(
      queryRunner.manager,
      expect.objectContaining({ matchKey: 10 }),
      101,
      102,
    );
  });

  it('records DOUBLES COMPLETED match with super tie-break and propagates double pair', async () => {
    setupDoublesMatch();
    const res = await service.recordResult(2, 20, {
      status: 'COMPLETED',
      sets: [
        { setNumber: 1, gamesPlayerOne: 4, gamesPlayerTwo: 6 },
        { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 3 },
        {
          setNumber: 3,
          gamesPlayerOne: 1,
          gamesPlayerTwo: 0,
          superTieBreak: true,
          tiePlayerOne: 10,
          tiePlayerTwo: 7,
        },
      ],
    });
    expect(res.winnerParticipationKey).toBe(201);
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      Match,
      { matchKey: 20 },
      { winnerParticipationKey: 201, isWalkover: false, isRetired: false },
    );
    expect(progressionService.propagateOutcome).toHaveBeenCalledWith(
      queryRunner.manager,
      expect.objectContaining({ matchKey: 20 }),
      201,
      202,
    );
  });

  it('records DOUBLES WALKOVER and RETIRED using explicit winnerSlot', async () => {
    setupDoublesMatch();
    const wo = await service.recordResult(2, 20, {
      status: 'WALKOVER',
      winnerSlot: 2,
    });
    expect(wo.winnerParticipationKey).toBe(202);
    expect(wo.isWalkover).toBe(true);

    const ret = await service.recordResult(2, 20, {
      status: 'RETIRED',
      winnerSlot: 2,
      sets: [{ setNumber: 1, gamesPlayerOne: 3, gamesPlayerTwo: 2 }],
    });
    expect(ret.winnerParticipationKey).toBe(202);
    expect(ret.isRetired).toBe(true);
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      Match,
      { matchKey: 20 },
      { winnerParticipationKey: 202, isWalkover: false, isRetired: true },
    );
  });

  it('resets match status with scalar update instead of saving loaded relations', async () => {
    setupDoublesMatch();
    progressionService.clearPropagatedSlots = jest.fn().mockResolvedValue(undefined);
    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === Match && opts?.lock) return { matchKey: 20 };
      if (entity === Match) {
        return {
          matchKey: 20,
          isBye: false,
          winnerParticipationKey: 201,
          tournamentStage: { tournament_tourKey: 2 },
          recordStatusMatches: [],
        };
      }
      return null;
    });

    const res = await service.updateStatus(2, 20, { status: 'PENDING' });
    expect(res.winnerParticipationKey).toBeNull();
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      Match,
      { matchKey: 20 },
      { winnerParticipationKey: null, isWalkover: false, isRetired: false },
    );
    expect(queryRunner.manager.save).not.toHaveBeenCalledWith(Match, expect.anything());
  });

  it('accepts WALKOVER without sets when winnerSlot is specified', async () => {
    setupMatch();
    const res = await service.recordResult(1, 10, {
      status: 'WALKOVER',
      winnerSlot: 2,
    });
    expect(res.winnerParticipationKey).toBe(102);
    expect(res.isWalkover).toBe(true);
  });

  it('rejects tied sets on COMPLETED match with 400 BadRequest', async () => {
    setupMatch();
    await expect(
      service.recordResult(1, 10, {
        status: 'COMPLETED',
        sets: [
          { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
          { setNumber: 2, gamesPlayerOne: 4, gamesPlayerTwo: 6 },
        ],
      }),
    ).rejects.toThrow(BadRequestException);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
  });

  it('rolls back cleanly if propagation throws 409 Conflict', async () => {
    setupMatch();
    progressionService.propagateOutcome.mockRejectedValue(
      new ConflictException('El partido siguiente ya fue jugado'),
    );
    await expect(
      service.recordResult(1, 10, { status: 'WALKOVER', winnerSlot: 1 }),
    ).rejects.toThrow(ConflictException);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
  });

  it('closes active PENDING_CONFIRMATION or DISPUTED proposals as RESOLVED_BY_ADMIN on direct override (SPEC-040)', async () => {
    setupMatch();
    await service.recordResult(
      1,
      10,
      { status: 'WALKOVER', winnerSlot: 1 },
      { profileKey: 7, email: 'admin@tamanaco.test' } as any,
    );
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      MatchResultProposal,
      expect.objectContaining({ Match_matchKey: 10 }),
      expect.objectContaining({
        status: 'RESOLVED_BY_ADMIN',
        resolutionSource: 'DIRECT_OVERRIDE',
        resolvedByProfileKey: 7,
      }),
    );
  });

  it('syncs player Stats on recordResult and on reset to PENDING/CANCELLED (SPEC-041)', async () => {
    setupMatch();
    await service.recordResult(1, 10, {
      status: 'WALKOVER',
      winnerSlot: 1,
    });
    expect(playerStatsSyncService.extractMatchPlayerKeys).toHaveBeenCalledWith(
      queryRunner.manager,
      [10],
    );
    expect(playerStatsSyncService.syncPlayersStatsWithManager).toHaveBeenCalledWith(
      queryRunner.manager,
      [1, 2],
    );

    jest.clearAllMocks();
    progressionService.clearPropagatedSlots = jest.fn().mockResolvedValue(undefined);
    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === Match && opts?.lock) return { matchKey: 10 };
      if (entity === Match) {
        return {
          matchKey: 10,
          isBye: false,
          winnerParticipationKey: 101,
          tournamentStage: { tournament_tourKey: 1 },
          recordStatusMatches: [],
        };
      }
      return null;
    });
    await service.updateStatus(1, 10, { status: 'CANCELLED' });
    expect(playerStatsSyncService.extractMatchPlayerKeys).toHaveBeenCalledWith(
      queryRunner.manager,
      [10],
    );
    expect(playerStatsSyncService.syncPlayersStatsWithManager).toHaveBeenCalledWith(
      queryRunner.manager,
      [1, 2],
    );
  });
});
