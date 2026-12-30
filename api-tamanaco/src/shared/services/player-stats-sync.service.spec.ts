import { EntityManager } from 'typeorm';
import { PlayerStatsSyncService } from './player-stats-sync.service';
import { Stats } from '../entities/stats.entity';
import { PlayerDouble } from '../../players/entities/player-double.entity';
import { PlayerMatch } from '../../tournaments/entities/player-match.entity';
import { Match } from '../../tournaments/entities/match.entity';

function buildMockManager(opts: {
  playerDoubles?: any[];
  playerMatchKeys?: number[];
  matches?: any[];
  existingStats?: any[];
}) {
  const pmQb = {
    select: jest.fn().mockReturnThis(),
    where: jest.fn().mockReturnThis(),
    orWhere: jest.fn().mockReturnThis(),
    getRawMany: jest.fn().mockResolvedValue(
      (opts.playerMatchKeys ?? []).map((matchKey) => ({ matchKey })),
    ),
  };

  const manager = {
    find: jest.fn(async (entity: any) => {
      if (entity === PlayerDouble) return opts.playerDoubles ?? [];
      if (entity === Match) return opts.matches ?? [];
      if (entity === Stats) return opts.existingStats ?? [];
      return [];
    }),
    getRepository: jest.fn((entity: any) => {
      if (entity === PlayerMatch) {
        return { createQueryBuilder: () => pmQb };
      }
      return {};
    }),
    update: jest.fn().mockResolvedValue({ affected: 1 }),
    save: jest.fn(async (_e, d) => d),
    create: jest.fn((_e, d) => d),
  } as unknown as jest.Mocked<EntityManager>;

  return manager;
}

describe('PlayerStatsSyncService (SPEC-041)', () => {
  const service = new PlayerStatsSyncService();

  it('computes unified Singles + Doubles totals, excludes BYE, counts WO/RETIRED and calculates streaks', async () => {
    const matches = [
      // M1: Win Singles (2026-01-01) -> streak 1
      {
        matchKey: 1,
        roundNumber: 1,
        isBye: false,
        tournamentStage: { tournament_tourKey: 1 },
        recordStatusMatches: [
          { dateRecordStatusMatch: new Date('2026-01-01'), recordStatusMatchKey: 1, matchStatus: { statusName: 'COMPLETED' } },
        ],
        playerMatches: [
          { slotNumber: 1, player_profileKey: 10, double_doubleKey: null, matchDate: new Date('2026-01-01') },
          { slotNumber: 2, player_profileKey: 20, double_doubleKey: null, matchDate: new Date('2026-01-01') },
        ],
        sets: [
          { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4, tieBreak: false, superTieBreak: false },
          { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 3, tieBreak: false, superTieBreak: false },
        ],
        winnerParticipation: { player_profileKey: 10, double_doubleKey: null },
      },
      // M2: BYE (must be excluded)
      {
        matchKey: 2,
        roundNumber: 1,
        isBye: true,
        tournamentStage: { tournament_tourKey: 1 },
        recordStatusMatches: [
          { dateRecordStatusMatch: new Date('2026-01-02'), recordStatusMatchKey: 2, matchStatus: { statusName: 'BYE' } },
        ],
        playerMatches: [
          { slotNumber: 1, player_profileKey: 10, double_doubleKey: null, matchDate: new Date('2026-01-02') },
        ],
        sets: [],
        winnerParticipation: { player_profileKey: 10, double_doubleKey: null },
      },
      // M3: Win WALKOVER (no sets, 2026-01-03) -> streak 2
      {
        matchKey: 3,
        roundNumber: 2,
        isBye: false,
        tournamentStage: { tournament_tourKey: 1 },
        recordStatusMatches: [
          { dateRecordStatusMatch: new Date('2026-01-03'), recordStatusMatchKey: 3, matchStatus: { statusName: 'WALKOVER' } },
        ],
        playerMatches: [
          { slotNumber: 2, player_profileKey: 10, double_doubleKey: null, matchDate: new Date('2026-01-03') },
          { slotNumber: 1, player_profileKey: 21, double_doubleKey: null, matchDate: new Date('2026-01-03') },
        ],
        sets: [],
        winnerParticipation: { player_profileKey: 10, double_doubleKey: null },
      },
      // M4: Win Doubles with super tie-break (2026-01-04) -> streak 3 (best = 3)
      {
        matchKey: 4,
        roundNumber: 1,
        isBye: false,
        tournamentStage: { tournament_tourKey: 2 },
        recordStatusMatches: [
          { dateRecordStatusMatch: new Date('2026-01-04'), recordStatusMatchKey: 4, matchStatus: { statusName: 'COMPLETED' } },
        ],
        playerMatches: [
          { slotNumber: 1, player_profileKey: null, double_doubleKey: 77, matchDate: new Date('2026-01-04') },
          { slotNumber: 2, player_profileKey: null, double_doubleKey: 88, matchDate: new Date('2026-01-04') },
        ],
        sets: [
          { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4, tieBreak: false, superTieBreak: false },
          { setNumber: 2, gamesPlayerOne: 4, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false },
          { setNumber: 3, gamesPlayerOne: 10, gamesPlayerTwo: 7, tieBreak: false, superTieBreak: true },
        ],
        winnerParticipation: { player_profileKey: null, double_doubleKey: 77 },
      },
      // M5: Loss Singles (2026-01-05) -> streak 0
      {
        matchKey: 5,
        roundNumber: 2,
        isBye: false,
        tournamentStage: { tournament_tourKey: 2 },
        recordStatusMatches: [
          { dateRecordStatusMatch: new Date('2026-01-05'), recordStatusMatchKey: 5, matchStatus: { statusName: 'RETIRED' } },
        ],
        playerMatches: [
          { slotNumber: 1, player_profileKey: 10, double_doubleKey: null, matchDate: new Date('2026-01-05') },
          { slotNumber: 2, player_profileKey: 22, double_doubleKey: null, matchDate: new Date('2026-01-05') },
        ],
        sets: [
          { setNumber: 1, gamesPlayerOne: 2, gamesPlayerTwo: 5, tieBreak: false, superTieBreak: false },
        ],
        winnerParticipation: { player_profileKey: 22, double_doubleKey: null },
      },
      // M6: Win Singles (2026-01-06) -> streak 1
      {
        matchKey: 6,
        roundNumber: 3,
        isBye: false,
        tournamentStage: { tournament_tourKey: 2 },
        recordStatusMatches: [
          { dateRecordStatusMatch: new Date('2026-01-06'), recordStatusMatchKey: 6, matchStatus: { statusName: 'COMPLETED' } },
        ],
        playerMatches: [
          { slotNumber: 2, player_profileKey: 10, double_doubleKey: null, matchDate: new Date('2026-01-06') },
          { slotNumber: 1, player_profileKey: 23, double_doubleKey: null, matchDate: new Date('2026-01-06') },
        ],
        sets: [
          { setNumber: 1, gamesPlayerOne: 3, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false },
          { setNumber: 2, gamesPlayerOne: 4, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false },
        ],
        winnerParticipation: { player_profileKey: 10, double_doubleKey: null },
      },
      // M7: PENDING (must be excluded)
      {
        matchKey: 7,
        roundNumber: 4,
        isBye: false,
        tournamentStage: { tournament_tourKey: 2 },
        recordStatusMatches: [
          { dateRecordStatusMatch: new Date('2026-01-07'), recordStatusMatchKey: 7, matchStatus: { statusName: 'PENDING' } },
        ],
        playerMatches: [
          { slotNumber: 1, player_profileKey: 10, double_doubleKey: null, matchDate: new Date('2026-01-07') },
        ],
        sets: [],
        winnerParticipation: null,
      },
    ];

    const manager = buildMockManager({
      playerDoubles: [{ player_profileKey: 10, double_doubleKey: 77 }],
      playerMatchKeys: [1, 2, 3, 4, 5, 6, 7],
      matches,
      existingStats: [{ statsKey: 500, player_profileKey: 10 }],
    });

    const statsMap = await service.computeForPlayers(manager, [10]);
    const st = statsMap.get(10)!;

    expect(st.matchesPlayed).toBe(5);
    expect(st.matchesWon).toBe(4);
    expect(st.matchesLost).toBe(1);
    expect(st.averageMatchesWon).toBe(80);
    // Sets: M1 (2-0) + M3 (0-0) + M4 (2-1) + M5 (0-1) + M6 (2-0) = 6-2
    expect(st.setsWon).toBe(6);
    expect(st.setsLost).toBe(2);
    expect(st.averageSetsWon).toBe(75);
    // Games: M1 (12-7) + M4 (20-17) + M5 (2-5) + M6 (12-7) = 46-36
    expect(st.gamesWon).toBe(46);
    expect(st.gamesLost).toBe(36);
    expect(st.currentWinStreak).toBe(1);
    expect(st.bestWinStreak).toBe(3);

    await service.syncPlayersStatsWithManager(manager, [10]);
    expect(manager.update).toHaveBeenCalledWith(
      Stats,
      { statsKey: 500 },
      expect.objectContaining({
        matchesPlayed: 5,
        matchesWon: 4,
        matchesLost: 1,
        averageMatchesWon: 80,
      }),
    );
  });

  it('inserts a Stats row when player has none yet and resets current streak to 0 after loss', async () => {
    const manager = buildMockManager({
      playerMatchKeys: [1],
      matches: [
        {
          matchKey: 1,
          roundNumber: 1,
          isBye: false,
          tournamentStage: { tournament_tourKey: 1 },
          recordStatusMatches: [
            { dateRecordStatusMatch: new Date('2026-02-01'), recordStatusMatchKey: 1, matchStatus: { statusName: 'COMPLETED' } },
          ],
          playerMatches: [
            { slotNumber: 1, player_profileKey: 11, double_doubleKey: null, matchDate: new Date('2026-02-01') },
            { slotNumber: 2, player_profileKey: 12, double_doubleKey: null, matchDate: new Date('2026-02-01') },
          ],
          sets: [
            { setNumber: 1, gamesPlayerOne: 2, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false },
          ],
          winnerParticipation: { player_profileKey: 12, double_doubleKey: null },
        },
      ],
      existingStats: [],
    });

    const statsMap = await service.computeForPlayers(manager, [11]);
    expect(statsMap.get(11)).toEqual(
      expect.objectContaining({
        matchesPlayed: 1,
        matchesWon: 0,
        matchesLost: 1,
        currentWinStreak: 0,
        bestWinStreak: 0,
      }),
    );

    await service.syncPlayersStatsWithManager(manager, [11]);
    expect(manager.save).toHaveBeenCalledWith(
      Stats,
      expect.objectContaining({
        player_profileKey: 11,
        matchesPlayed: 1,
        matchesLost: 1,
      }),
    );
  });
});
