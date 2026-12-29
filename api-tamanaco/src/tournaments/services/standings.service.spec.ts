import { BadRequestException, NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { StandingsService } from './standings.service';
import { Tournament } from '../entities/tournament.entity';
import { TournamentStage } from '../entities/tournament-stage.entity';
import { Participation } from '../entities/participation.entity';
import { DEFAULT_STAGE_CONFIG, type StandingRowDto } from '../interfaces/tournament.interfaces';

describe('StandingsService (SPEC-021 & SPEC-035)', () => {
  const service = new StandingsService({} as DataSource);

  const row = (overrides: Partial<StandingRowDto>): StandingRowDto => ({
    participationKey: 1,
    label: 'P',
    seedNumber: null,
    position: 0,
    played: 2,
    won: 1,
    lost: 1,
    winPct: 50,
    walkoverWins: 0,
    walkoverLosses: 0,
    setsPlayed: 4,
    setsWon: 2,
    setsLost: 2,
    setsDiff: 0,
    setsWinPct: 50,
    gamesPlayed: 24,
    gamesWon: 12,
    gamesLost: 12,
    gamesDiff: 0,
    gamesWinPct: 50,
    points: 4,
    rankingPosition: 10,
    manualTiebreakRank: null,
    qualified: false,
    isTied: false,
    groupStageKey: 1,
    groupName: 'Grupo A',
    ...overrides,
  });

  it('switches ranking dynamically when tiebreaker order swaps HEAD_TO_HEAD vs GAMES_DIFF', () => {
    const rows = [
      row({ participationKey: 1, label: 'P1', points: 4, gamesDiff: 2 }),
      row({ participationKey: 2, label: 'P2', points: 4, gamesDiff: 6 }),
    ];
    const matches = [
      {
        slot1ParKey: 1,
        slot2ParKey: 2,
        winnerParKey: 1,
        status: 'COMPLETED',
        sets1: 2,
        sets2: 0,
        games1: 12,
        games2: 8,
      },
    ];

    const h2hFirst = service.rankRows(rows, matches, {
      ...DEFAULT_STAGE_CONFIG,
      tiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'GAMES_DIFF'],
    });
    expect(h2hFirst.map((r) => r.participationKey)).toEqual([1, 2]);

    const gamesFirst = service.rankRows(rows, matches, {
      ...DEFAULT_STAGE_CONFIG,
      tiebreakers: ['POINTS', 'GAMES_DIFF', 'HEAD_TO_HEAD'],
    });
    expect(gamesFirst.map((r) => r.participationKey)).toEqual([2, 1]);
  });

  it('marks rows as isTied when all automatic tiebreakers remain equal', () => {
    const rows = [
      row({ participationKey: 1, points: 3, setsDiff: 0, gamesDiff: 0, rankingPosition: null }),
      row({ participationKey: 2, points: 3, setsDiff: 0, gamesDiff: 0, rankingPosition: null }),
    ];
    const ranked = service.rankRows(rows, [], {
      ...DEFAULT_STAGE_CONFIG,
      tiebreakers: ['POINTS', 'SETS_DIFF', 'GAMES_DIFF', 'RANKING'],
    });
    expect(ranked[0].isTied).toBe(true);
    expect(ranked[1].isTied).toBe(true);
  });

  it('respects MANUAL tiebreak order when configured', () => {
    const rows = [
      row({ participationKey: 1, points: 4, manualTiebreakRank: 2 }),
      row({ participationKey: 2, points: 4, manualTiebreakRank: 1 }),
    ];
    const ranked = service.rankRows(rows, [], {
      ...DEFAULT_STAGE_CONFIG,
      tiebreakers: ['POINTS', 'MANUAL'],
    });
    expect(ranked.map((r) => r.participationKey)).toEqual([2, 1]);
  });

  it('swaps global ranking when organizer swaps SETS_DIFF vs GAMES_DIFF across different groups (Scenario 4)', () => {
    const rows = [
      row({ participationKey: 1, label: 'P1', groupStageKey: 10, groupName: 'Grupo A', points: 6, setsDiff: 4, gamesDiff: 6 }),
      row({ participationKey: 2, label: 'P2', groupStageKey: 20, groupName: 'Grupo B', points: 6, setsDiff: 2, gamesDiff: 10 }),
    ];

    const setsFirst = service.rankRows(
      rows,
      [],
      { ...DEFAULT_STAGE_CONFIG, tiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'SETS_DIFF', 'GAMES_DIFF'] },
      { strictCrossGroupH2H: true },
    );
    expect(setsFirst.map((r) => r.participationKey)).toEqual([1, 2]);

    const gamesFirst = service.rankRows(
      rows,
      [],
      { ...DEFAULT_STAGE_CONFIG, tiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'GAMES_DIFF', 'SETS_DIFF'] },
      { strictCrossGroupH2H: true },
    );
    expect(gamesFirst.map((r) => r.participationKey)).toEqual([2, 1]);
  });

  it('skips HEAD_TO_HEAD cleanly for partial 3-way cross-group tie when strictCrossGroupH2H=true (RN-5)', () => {
    const rows = [
      row({ participationKey: 1, groupStageKey: 10, points: 6, gamesDiff: 2 }),
      row({ participationKey: 2, groupStageKey: 10, points: 6, gamesDiff: 4 }),
      row({ participationKey: 3, groupStageKey: 20, points: 6, gamesDiff: 8 }),
    ];
    // Only 1 vs 2 played in Grupo A; 3 is in Grupo B with no H2H against 1 or 2.
    const matches = [
      {
        slot1ParKey: 1,
        slot2ParKey: 2,
        winnerParKey: 1,
        status: 'COMPLETED',
        sets1: 2,
        sets2: 0,
        games1: 12,
        games2: 8,
      },
    ];

    const ranked = service.rankRows(
      rows,
      matches,
      { ...DEFAULT_STAGE_CONFIG, tiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'GAMES_DIFF'] },
      { strictCrossGroupH2H: true },
    );
    // H2H skipped -> falls through to GAMES_DIFF: 3 (+8), 2 (+4), 1 (+2)
    expect(ranked.map((r) => r.participationKey)).toEqual([3, 2, 1]);
  });

  it('normalizes points and diffs by matches played and guards played=0 (Scenario 5)', () => {
    const rows = [
      row({ participationKey: 1, label: 'GrupoA', groupStageKey: 10, played: 3, won: 2, lost: 1, points: 7 }),
      row({ participationKey: 2, label: 'GrupoB', groupStageKey: 20, played: 2, won: 2, lost: 0, points: 6 }),
      row({ participationKey: 3, label: 'SinJugar', groupStageKey: 20, played: 0, won: 0, lost: 0, points: 0 }),
    ];

    const raw = service.rankRows(rows, [], { ...DEFAULT_STAGE_CONFIG, tiebreakers: ['POINTS'] });
    expect(raw.map((r) => r.participationKey)).toEqual([1, 2, 3]);

    const normalized = service.rankRows(
      rows,
      [],
      { ...DEFAULT_STAGE_CONFIG, tiebreakers: ['POINTS'] },
      { normalizeByPlayed: true },
    );
    // 6/2 = 3.00 > 7/3 = 2.33 > 0/0 = 0
    expect(normalized.map((r) => r.participationKey)).toEqual([2, 1, 3]);
  });

  describe('getGlobalStandings() with mocked DataSource', () => {
    const makeService = (handlers: {
      tournament: any;
      rootStages: any[];
      requestedStage?: any;
      fullStages?: any[];
      participations?: any[];
    }) => {
      const findOne = jest.fn(async (entity: any, opts?: any) => {
        if (entity === Tournament) return handlers.tournament;
        if (entity === TournamentStage) {
          return handlers.requestedStage ?? null;
        }
        return null;
      });
      const find = jest.fn(async (entity: any, opts?: any) => {
        if (entity === TournamentStage) {
          if (opts?.where?.tournamentStage_tournamentStageKey) {
            return handlers.rootStages;
          }
          return handlers.fullStages ?? [];
        }
        if (entity === Participation) {
          return handlers.participations ?? [];
        }
        return [];
      });
      return new StandingsService({ manager: { findOne, find } } as unknown as DataSource);
    };

    it('returns global standings for DOUBLES with full pair labels and group metadata (Scenarios 3 & 6)', async () => {
      const dsService = makeService({
        tournament: { tourKey: 7, tourName: 'Copa Dobles', modality: 'DOUBLES', tennisCategory_catKey: 1 },
        rootStages: [
          { tournamentStageKey: 10, stageName: 'Fase de Grupos', format: 'ROUND_ROBIN', stageOrder: 1 },
        ],
        fullStages: [
          {
            tournamentStageKey: 10,
            stageName: 'Fase de Grupos',
            format: 'ROUND_ROBIN',
            stageOrder: 1,
            stageConfig: {
              pointsWin: 3,
              pointsLoss: 1,
              pointsWalkoverWin: 3,
              pointsWalkoverLoss: 0,
              advanceCount: 1,
              bestRunnersUpCount: 0,
              tiebreakers: ['POINTS', 'GAMES_DIFF', 'SETS_DIFF'],
            },
            SubStages: [
              {
                tournamentStageKey: 11,
                stageName: 'Grupo A',
                stageOrder: 1,
                StageParticipations: [
                  { Participation_parKey: 201, seedNumber: 1, manualTiebreakRank: null },
                  { Participation_parKey: 202, seedNumber: 4, manualTiebreakRank: null },
                ],
                matches: [
                  {
                    winnerParticipationKey: 201,
                    recordStatusMatches: [{ matchStatus: { statusName: 'COMPLETED' }, recordStatusMatchDate: new Date(), recordStatusMatchKey: 1 }],
                    playerMatches: [
                      { slotNumber: 1, player_profileKey: null, double_doubleKey: 1 },
                      { slotNumber: 2, player_profileKey: null, double_doubleKey: 2 },
                    ],
                    sets: [
                      { gamesPlayerOne: 6, gamesPlayerTwo: 2, tieBreak: false, superTieBreak: false },
                      { gamesPlayerOne: 6, gamesPlayerTwo: 3, tieBreak: false, superTieBreak: false },
                    ],
                  },
                ],
              },
              {
                tournamentStageKey: 12,
                stageName: 'Grupo B',
                stageOrder: 2,
                StageParticipations: [
                  { Participation_parKey: 203, seedNumber: 2, manualTiebreakRank: null },
                  { Participation_parKey: 204, seedNumber: 3, manualTiebreakRank: null },
                ],
                matches: [
                  {
                    winnerParticipationKey: 203,
                    recordStatusMatches: [{ matchStatus: { statusName: 'COMPLETED' }, recordStatusMatchDate: new Date(), recordStatusMatchKey: 2 }],
                    playerMatches: [
                      { slotNumber: 1, player_profileKey: null, double_doubleKey: 3 },
                      { slotNumber: 2, player_profileKey: null, double_doubleKey: 4 },
                    ],
                    sets: [
                      { gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
                      { gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
                    ],
                  },
                ],
              },
            ],
          },
        ],
        participations: [
          {
            partKey: 201,
            player_profileKey: null,
            double_doubleKey: 1,
            double: { playerDoubles: [{ player: { firstName: 'Ana', firstLastname: 'Gil', playerTennisCategories: [] } }, { player: { firstName: 'Luis', firstLastname: 'Paz', playerTennisCategories: [] } }] },
          },
          {
            partKey: 202,
            player_profileKey: null,
            double_doubleKey: 2,
            double: { playerDoubles: [{ player: { firstName: 'Eva', firstLastname: 'Roa', playerTennisCategories: [] } }, { player: { firstName: 'Sol', firstLastname: 'Diaz', playerTennisCategories: [] } }] },
          },
          {
            partKey: 203,
            player_profileKey: null,
            double_doubleKey: 3,
            double: { playerDoubles: [{ player: { firstName: 'Juan', firstLastname: 'Soto', playerTennisCategories: [] } }, { player: { firstName: 'Mia', firstLastname: 'Cruz', playerTennisCategories: [] } }] },
          },
          {
            partKey: 204,
            player_profileKey: null,
            double_doubleKey: 4,
            double: { playerDoubles: [{ player: { firstName: 'Leo', firstLastname: 'Vera', playerTennisCategories: [] } }, { player: { firstName: 'Max', firstLastname: 'Nieto', playerTennisCategories: [] } }] },
          },
        ],
      });

      const res = await dsService.getGlobalStandings(7, { normalizeByPlayed: true });
      expect(res.modality).toBe('DOUBLES');
      expect(res.scope).toBe('ALL_GROUP_STAGES');
      expect(res.appliedTiebreakers).toEqual(['POINTS', 'GAMES_DIFF', 'SETS_DIFF']);
      expect(res.rows).toHaveLength(4);
      // Both 203 and 201 have 3 pts; 203 has +12 gamesDiff vs 201 +7 gamesDiff
      expect(res.rows[0].participationKey).toBe(203);
      expect(res.rows[0].label).toBe('Juan Soto / Mia Cruz');
      expect(res.rows[0].groupName).toBe('Grupo B');
      expect(res.rows[0].groupPosition).toBe(1);
      expect(res.rows[0].pointsPerMatch).toBe(3);
      expect(res.rows[1].participationKey).toBe(201);
      expect(res.rows[1].label).toBe('Ana Gil / Luis Paz');
      expect(res.rows[1].groupName).toBe('Grupo A');
    });

    it('returns empty rows for a tournament with only SINGLE_ELIMINATION stages (Scenario 6)', async () => {
      const dsService = makeService({
        tournament: { tourKey: 9, tourName: 'Solo Llaves', modality: 'SINGLES', tennisCategory_catKey: 1 },
        rootStages: [
          { tournamentStageKey: 30, stageName: 'Cuadro Final', format: 'SINGLE_ELIMINATION', stageOrder: 1 },
        ],
      });
      const res = await dsService.getGlobalStandings(9);
      expect(res.rows).toEqual([]);
      expect(res.availableStages).toEqual([]);
      expect(res.referenceStageKey).toBeNull();
    });

    it('throws 400 when stageKey points to a non-group stage and 404 when missing', async () => {
      const badStageService = makeService({
        tournament: { tourKey: 9, tourName: 'Solo Llaves', modality: 'SINGLES', tennisCategory_catKey: 1 },
        rootStages: [],
        requestedStage: { tournamentStageKey: 30, format: 'SINGLE_ELIMINATION', tournamentStage_tournamentStageKey: null },
      });
      await expect(badStageService.getGlobalStandings(9, { stageKey: 30 })).rejects.toThrow(
        BadRequestException,
      );

      const missingTourService = makeService({ tournament: null, rootStages: [] });
      await expect(missingTourService.getGlobalStandings(999)).rejects.toThrow(NotFoundException);

      const missingStageService = makeService({
        tournament: { tourKey: 9, tourName: 'T', modality: 'SINGLES', tennisCategory_catKey: 1 },
        rootStages: [],
        requestedStage: null,
      });
      await expect(missingStageService.getGlobalStandings(9, { stageKey: 888 })).rejects.toThrow(
        NotFoundException,
      );
    });

    it('computes effectiveness percentages and detailed participant stats (tie-breaks, oriented score, per-stage)', async () => {
      const ds = {
        manager: {
          findOne: jest.fn(async (entity: any) => {
            if (entity === Tournament) {
              return {
                tourKey: 7,
                tourName: 'Copa Stats',
                modality: 'SINGLES',
                tennisCategory_catKey: 1,
                tennisCategory: { categoryName: '7ma' },
              };
            }
            return null;
          }),
          find: jest.fn(async (entity: any) => {
            if (entity === Participation) {
              return [
                {
                  partKey: 1,
                  tournament_tourKey: 7,
                  player_profileKey: 10,
                  double_doubleKey: null,
                  player: { profileKey: 10, firstName: 'Carlos', firstLastname: 'Mendoza', playerTennisCategories: [] },
                },
                {
                  partKey: 2,
                  tournament_tourKey: 7,
                  player_profileKey: 20,
                  double_doubleKey: null,
                  player: { profileKey: 20, firstName: 'Luis', firstLastname: 'Paz', playerTennisCategories: [] },
                },
              ];
            }
            if (entity === TournamentStage) {
              return [
                {
                  tournamentStageKey: 10,
                  stageName: 'Fase de Grupos',
                  format: 'ROUND_ROBIN',
                  stageOrder: 1,
                  tournamentStage_tournamentStageKey: null,
                  matches: [],
                },
                {
                  tournamentStageKey: 11,
                  stageName: 'Grupo A',
                  format: 'ROUND_ROBIN',
                  stageOrder: 1,
                  tournamentStage_tournamentStageKey: 10,
                  matches: [
                    {
                      matchKey: 100,
                      roundNumber: 1,
                      matchOrder: 1,
                      isBye: false,
                      isWalkover: false,
                      isRetired: false,
                      winnerParticipationKey: 1,
                      playerMatches: [
                        { slotNumber: 1, player_profileKey: 20, double_doubleKey: null },
                        { slotNumber: 2, player_profileKey: 10, double_doubleKey: null },
                      ],
                      recordStatusMatches: [
                        { dateRecordStatusMatch: new Date(), matchStatus: { statusName: 'COMPLETED' } },
                      ],
                      sets: [
                        { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 7, tieBreak: true, tiePlayerOne: 5, tiePlayerTwo: 7 },
                        { setNumber: 2, gamesPlayerOne: 2, gamesPlayerTwo: 6 },
                      ],
                    },
                  ],
                },
              ];
            }
            return [];
          }),
        },
      } as unknown as DataSource;

      const statsService = new StandingsService(ds);
      const stats = await statsService.getParticipantTournamentStats(7, 1);

      expect(stats.totals.played).toBe(1);
      expect(stats.totals.won).toBe(1);
      expect(stats.totals.lost).toBe(0);
      expect(stats.totals.winPct).toBe(100);
      expect(stats.totals.setsPlayed).toBe(2);
      expect(stats.totals.setsWon).toBe(2);
      expect(stats.totals.setsWinPct).toBe(100);
      expect(stats.totals.tiebreaksWon).toBe(1);
      expect(stats.totals.gamesPlayed).toBe(21);
      expect(stats.totals.gamesWon).toBe(13);
      expect(stats.totals.gamesLost).toBe(8);
      expect(stats.totals.gamesDiff).toBe(5);
      expect(stats.totals.gamesWinPct).toBe(61.9);
      expect(stats.stages).toHaveLength(1);
      expect(stats.stages[0].stageName).toBe('Fase de Grupos');
      expect(stats.matches[0].opponentLabel).toBe('Luis Paz');
      expect(stats.matches[0].outcome).toBe('WIN');
      expect(stats.matches[0].scoreFormatted).toBe('7-6(5) 6-2');
    });
  });
});
