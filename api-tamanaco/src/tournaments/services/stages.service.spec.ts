import { BadRequestException, ConflictException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { StagesService, sanitizeStageConfig } from './stages.service';
import { StageEngineService } from './stage-engine.service';
import { SeedingService } from './seeding.service';
import { Tournament } from '../entities/tournament.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { TournamentStageLink } from '../entities/tournament-stage-link.entity';
import { Match } from '../entities/match.entity';
import { Set as MatchSet } from '../entities/set.entity';
import { PlayerMatch } from '../entities/player-match.entity';
import { Participation } from '../entities/participation.entity';
import { StageParticipation } from '../entities/stage-participation';
import { MatchStatus } from '../entities/match-status.entity';
import { RecordStatusMatch } from '../entities/record-status-match.entity';

describe('StagesService & StageEngineService (SPEC-020)', () => {
  let stagesService: StagesService;
  let engineService: StageEngineService;
  let queryRunner: any;
  let dataSource: DataSource;

  beforeEach(() => {
    queryRunner = {
      isTransactionActive: true,
      connect: jest.fn(),
      startTransaction: jest.fn(),
      commitTransaction: jest.fn(),
      rollbackTransaction: jest.fn(),
      release: jest.fn(),
      manager: {
        findOne: jest.fn(),
        find: jest.fn().mockResolvedValue([]),
        create: jest.fn((_e, data) => data),
        save: jest.fn(async (_e, data) => data),
        update: jest.fn().mockResolvedValue({ affected: 1 }),
        delete: jest.fn().mockResolvedValue({ affected: 1 }),
      },
    };
    dataSource = {
      createQueryRunner: jest.fn(() => queryRunner),
      manager: queryRunner.manager,
    } as unknown as DataSource;

    engineService = new StageEngineService(dataSource, new SeedingService());
    stagesService = new StagesService(dataSource, engineService);
  });

  it('rejects creating a link that introduces a cycle in the DAG with 400', async () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === TournamentStage) {
        return { tournamentStageKey: opts.where.tournamentStageKey, tournament_tourKey: 1 };
      }
      return null;
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === TournamentStage) {
        return [{ tournamentStageKey: 1 }, { tournamentStageKey: 2 }];
      }
      if (entity === TournamentStageLink) {
        return [{ sourceStageKey: 1, targetStageKey: 2 }];
      }
      return [];
    });

    await expect(
      stagesService.createLink(1, { sourceStageKey: 2, targetStageKey: 1 }),
    ).rejects.toThrow(BadRequestException);
  });

  it('rejects destructive regeneration without forceReset when matches are completed', async () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === Tournament) return { tourKey: 1, tennisCategory_catKey: 1 };
      if (entity === TournamentStage) {
        return {
          tournamentStageKey: 10,
          format: 'SINGLE_ELIMINATION',
          controlMode: 'SEMI_MANUAL',
          SubStages: [],
          StageParticipations: [{ Participation_parKey: 1 }],
        };
      }
      return null;
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === Match) {
        return [
          {
            matchKey: 99,
            recordStatusMatches: [
              { recordStatusMatchKey: 1, dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } },
            ],
          },
        ];
      }
      return [];
    });

    await expect(engineService.generate(1, 10, false)).rejects.toThrow(ConflictException);
    expect(queryRunner.rollbackTransaction).toHaveBeenCalled();
  });

  it('deletes a stage freely even with played matches and returns cascade impact counts (SPEC-037 Esc. 2)', async () => {
    queryRunner.manager.findOne.mockImplementation(async (entity: any) => {
      if (entity === TournamentStage) {
        return {
          tournamentStageKey: 10,
          tournament_tourKey: 1,
          SubStages: [{ tournamentStageKey: 11, tournamentStage_tournamentStageKey: 10 }],
        };
      }
      return null;
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === TournamentStage) {
        return [
          { tournamentStageKey: 10, tournamentStage_tournamentStageKey: null },
          { tournamentStageKey: 11, tournamentStage_tournamentStageKey: 10 },
        ];
      }
      if (entity === Match) return [{ matchKey: 1 }, { matchKey: 2 }, { matchKey: 3 }];
      if (entity === TournamentStageLink) return [{ stageLinkKey: 7 }, { stageLinkKey: 7 }];
      return [];
    });

    const result = await stagesService.deleteStage(1, 10);
    expect(result).toEqual({
      message: 'Fase #10 eliminada exitosamente',
      deletedStageKey: 10,
      deletedSubStagesCount: 1,
      deletedMatchesCount: 3,
      deletedLinksCount: 1,
    });
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(TournamentStage, {
      tournamentStageKey: 10,
    });
    expect(queryRunner.commitTransaction).toHaveBeenCalled();
  });

  it('replaces group participant with 0 played matches even when other matches finished (SPEC-037 Esc. 3)', async () => {
    const outPar = { partKey: 3, tournament_tourKey: 1, player_profileKey: 30, double_doubleKey: null };
    const inPar = { partKey: 9, tournament_tourKey: 1, player_profileKey: 90, double_doubleKey: null };
    const pmOut = { playerMatchKey: 301, player_profileKey: 30, double_doubleKey: null };

    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === TournamentStage) {
        return { tournamentStageKey: 11, tournament_tourKey: 1, tournamentStage_tournamentStageKey: 10 };
      }
      if (entity === Participation) {
        return opts.where.partKey === 3 ? outPar : inPar;
      }
      if (entity === StageParticipation) {
        return opts.where.Participation_parKey === 3 ? { stageParticipationKey: 50, Participation_parKey: 3 } : null;
      }
      return null;
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === Match) {
        return [
          {
            matchKey: 1,
            playerMatches: [{ player_profileKey: 10, double_doubleKey: null }, { player_profileKey: 20, double_doubleKey: null }],
            recordStatusMatches: [{ dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } }],
          },
          {
            matchKey: 2,
            playerMatches: [pmOut, { player_profileKey: 40, double_doubleKey: null }],
            recordStatusMatches: [{ dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'PENDING' } }],
          },
        ];
      }
      return [];
    });

    const res = await engineService.replaceParticipant(1, 10, {
      groupStageKey: 11,
      outgoingParticipationKey: 3,
      incomingParticipationKey: 9,
    });

    expect(res).toEqual({
      groupStageKey: 11,
      outgoingParticipationKey: 3,
      incomingParticipationKey: 9,
      updatedMatches: 1,
      resetMatchesCount: 0,
    });
    expect(queryRunner.manager.delete).not.toHaveBeenCalledWith(MatchSet, expect.anything());
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      StageParticipation,
      { stageParticipationKey: 50 },
      { Participation_parKey: 9, manualTiebreakRank: null },
    );
    expect(pmOut.player_profileKey).toBe(90);
    expect(pmOut.double_doubleKey).toBeNull();
  });

  it('requires confirmation and resets played matches when replacing a Doubles pair (SPEC-037 Esc. 4 & 6)', async () => {
    const outPar = { partKey: 3, tournament_tourKey: 1, player_profileKey: null, double_doubleKey: 300 };
    const inPar = { partKey: 9, tournament_tourKey: 1, player_profileKey: null, double_doubleKey: 900 };
    const pmOut = { playerMatchKey: 301, player_profileKey: null, double_doubleKey: 300 };

    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === TournamentStage) {
        return { tournamentStageKey: 11, tournament_tourKey: 1, tournamentStage_tournamentStageKey: 10 };
      }
      if (entity === Participation) {
        return opts.where.partKey === 3 ? outPar : inPar;
      }
      if (entity === StageParticipation) {
        return opts.where.Participation_parKey === 3 ? { stageParticipationKey: 50, Participation_parKey: 3 } : null;
      }
      if (entity === MatchStatus) {
        return { matchStatusKey: 1, statusName: 'PENDING' };
      }
      return null;
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === Match) {
        return [
          {
            matchKey: 2,
            isBye: false,
            playerMatches: [pmOut, { player_profileKey: null, double_doubleKey: 400 }],
            recordStatusMatches: [{ dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } }],
          },
        ];
      }
      return [];
    });

    await expect(
      engineService.replaceParticipant(1, 10, {
        groupStageKey: 11,
        outgoingParticipationKey: 3,
        incomingParticipationKey: 9,
      }),
    ).rejects.toMatchObject({
      response: expect.objectContaining({
        code: 'RESET_CONFIRMATION_REQUIRED',
        affectedMatchesCount: 1,
      }),
    });

    const res = await engineService.replaceParticipant(1, 10, {
      groupStageKey: 11,
      outgoingParticipationKey: 3,
      incomingParticipationKey: 9,
      confirmResetPlayedMatches: true,
    });

    expect(res.resetMatchesCount).toBe(1);
    expect(res.updatedMatches).toBe(1);
    expect(queryRunner.manager.delete).toHaveBeenCalledWith(MatchSet, {
      match_matchKey: expect.objectContaining({ _value: [2] }),
    });
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      Match,
      { matchKey: 2 },
      { winnerParticipationKey: null, isWalkover: false, isRetired: false },
    );
    expect(queryRunner.manager.save).toHaveBeenCalledWith(
      RecordStatusMatch,
      expect.objectContaining({ match_matchKey: 2, matchStatus_matchStatusKey: 1 }),
    );
    // Strict XOR preserved for Doubles
    expect(pmOut.player_profileKey).toBeNull();
    expect(pmOut.double_doubleKey).toBe(900);
  });

  it('allows swapping P3 and P4 even if P1 vs P2 already completed (SPEC-037 Esc. 5)', async () => {
    const p3 = { partKey: 3, tournament_tourKey: 1, player_profileKey: 30, double_doubleKey: null };
    const p4 = { partKey: 4, tournament_tourKey: 1, player_profileKey: 40, double_doubleKey: null };
    const pm3 = { playerMatchKey: 31, player_profileKey: 30, double_doubleKey: null };
    const pm4 = { playerMatchKey: 41, player_profileKey: 40, double_doubleKey: null };

    queryRunner.manager.findOne.mockImplementation(async (entity: any, opts: any) => {
      if (entity === TournamentStage) {
        return { tournamentStageKey: opts.where.tournamentStageKey, tournament_tourKey: 1 };
      }
      if (entity === Participation) {
        return opts.where.partKey === 3 ? p3 : p4;
      }
      if (entity === StageParticipation) {
        return opts.where.Participation_parKey === 3
          ? { stageParticipationKey: 100, seedNumber: 3, entryType: 'MANUAL', manualSlot: null }
          : { stageParticipationKey: 101, seedNumber: 4, entryType: 'MANUAL', manualSlot: null };
      }
      return null;
    });
    queryRunner.manager.find.mockImplementation(async (entity: any) => {
      if (entity === Match) {
        return [
          {
            matchKey: 1,
            tournamentStage_tournamentStageKey: 11,
            playerMatches: [{ player_profileKey: 10 }, { player_profileKey: 20 }],
            recordStatusMatches: [{ dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } }],
          },
          {
            matchKey: 2,
            tournamentStage_tournamentStageKey: 11,
            playerMatches: [pm3, { player_profileKey: 50 }],
            recordStatusMatches: [{ dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'PENDING' } }],
          },
          {
            matchKey: 3,
            tournamentStage_tournamentStageKey: 12,
            playerMatches: [pm4, { player_profileKey: 60 }],
            recordStatusMatches: [{ dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'PENDING' } }],
          },
        ];
      }
      return [];
    });

    const res = await engineService.swapParticipants(1, {
      sourceStageKey: 11,
      sourceParticipationKey: 3,
      targetStageKey: 12,
      targetParticipationKey: 4,
    });

    expect(res).toEqual({
      updatedStages: [11, 12],
      updatedMatches: 2,
      resetMatchesCount: 0,
    });
    expect(pm3.player_profileKey).toBe(40);
    expect(pm4.player_profileKey).toBe(30);
    expect(queryRunner.manager.save).toHaveBeenCalledWith(
      StageParticipation,
      expect.arrayContaining([
        expect.objectContaining({ Participation_parKey: 4, manualTiebreakRank: null }),
        expect.objectContaining({ Participation_parKey: 3, manualTiebreakRank: null }),
      ]),
    );
  });

  it('strips legacy stageConfig keys and propagates updated tiebreakers to sub-stages', async () => {
    const clean = sanitizeStageConfig({
      pointsPerWin: 99,
      swissRounds: 5,
      pointsWin: 4,
      tiebreakers: ['POINTS', 'GAMES_DIFF'],
    });
    expect(clean).not.toHaveProperty('pointsPerWin');
    expect(clean).not.toHaveProperty('swissRounds');
    expect(clean.pointsWin).toBe(4);
    expect(clean.tiebreakers).toEqual(['POINTS', 'GAMES_DIFF']);

    queryRunner.manager.findOne.mockResolvedValue({
      tournamentStageKey: 1,
      tournament_tourKey: 7,
      stageConfig: {
        pointsPerWin: 3,
        pointsPerWalkoverLoss: 0,
        pointsWin: 3,
        tiebreakers: ['POINTS', 'HEAD_TO_HEAD'],
      },
    });

    const saved = await stagesService.updateStage(7, 1, {
      stageConfig: {
        pointsWin: 5,
        tiebreakers: ['POINTS', 'SETS_DIFF'],
      },
    });

    expect(saved?.stageConfig).not.toHaveProperty('pointsPerWin');
    expect(saved?.stageConfig).not.toHaveProperty('pointsPerWalkoverLoss');
    expect(saved?.stageConfig.pointsWin).toBe(5);
    expect(saved?.stageConfig.tiebreakers).toEqual(['POINTS', 'SETS_DIFF']);
    expect(queryRunner.manager.update).toHaveBeenCalledWith(
      TournamentStage,
      { tournamentStage_tournamentStageKey: 1, tournament_tourKey: 7 },
      { stageConfig: saved?.stageConfig },
    );
    expect(queryRunner.commitTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
  });

  it('rolls back transaction if propagating stageConfig to sub-stages fails', async () => {
    queryRunner.manager.findOne.mockResolvedValue({
      tournamentStageKey: 1,
      tournament_tourKey: 7,
      stageConfig: { pointsWin: 3, tiebreakers: ['POINTS'] },
    });
    queryRunner.manager.update.mockRejectedValueOnce(new Error('DB write error'));

    await expect(
      stagesService.updateStage(7, 1, { stageConfig: { pointsWin: 5 } }),
    ).rejects.toThrow();

    expect(queryRunner.rollbackTransaction).toHaveBeenCalledTimes(1);
    expect(queryRunner.commitTransaction).not.toHaveBeenCalled();
    expect(queryRunner.release).toHaveBeenCalledTimes(1);
  });
});
