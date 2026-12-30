import { NotFoundException } from '@nestjs/common';
import { DataSource } from 'typeorm';
import { TournamentSummaryService } from './tournament-summary.service';
import { Tournament } from '../entities/tournament.entity';
import { Participation } from '../entities/participation.entity';
import { StagesService } from './stages.service';
import { StandingsService } from './standings.service';

describe('TournamentSummaryService (SPEC-041)', () => {
  const buildService = (opts: {
    tournament: any | null;
    participations?: any[];
    stages?: any[];
    globalStandings?: any;
  }) => {
    const tourQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      getOne: jest.fn().mockResolvedValue(opts.tournament),
    };
    const partQb = {
      leftJoinAndSelect: jest.fn().mockReturnThis(),
      where: jest.fn().mockReturnThis(),
      orderBy: jest.fn().mockReturnThis(),
      getMany: jest.fn().mockResolvedValue(opts.participations ?? []),
    };
    const dataSource = {
      getRepository: jest.fn((entity: any) => {
        if (entity === Tournament) return { createQueryBuilder: () => tourQb };
        if (entity === Participation) return { createQueryBuilder: () => partQb };
        return {};
      }),
    } as unknown as DataSource;

    const stagesService = {
      getTournamentGraph: jest.fn().mockResolvedValue({
        stages: opts.stages ?? [],
        links: [],
      }),
    } as unknown as StagesService;

    const standingsService = {
      getGlobalStandings: jest.fn().mockResolvedValue(
        opts.globalStandings ?? { rows: [] },
      ),
    } as unknown as StandingsService;

    return new TournamentSummaryService(dataSource, stagesService, standingsService);
  };

  const baseParticipations = [
    {
      partKey: 1,
      player: { profileKey: 101, firstName: 'Carlos', firstLastname: 'Mendoza', photoOne: null },
      double: null,
    },
    {
      partKey: 2,
      player: { profileKey: 102, firstName: 'Ana', firstLastname: 'Pérez', photoOne: null },
      double: null,
    },
  ];

  it('throws 404 when tournament does not exist', async () => {
    const svc = buildService({ tournament: null });
    await expect(svc.getTournamentSummary(999)).rejects.toThrow(NotFoundException);
  });

  it('computes official podium from elimination final and picks closest 3-set STB match ignoring BYE and WO without sets', async () => {
    const svc = buildService({
      tournament: {
        tourKey: 10,
        tourName: 'Open Tamanaco 2026',
        status: 'COMPLETED',
        modality: 'SINGLES',
        primaryColor: '#041162',
        logo: '/images/logos/tamanaco-logo.png',
        tennisCategory: { categoryName: '1ra' },
      },
      participations: baseParticipations,
      stages: [
        {
          tournamentStageKey: 2,
          parentStageKey: null,
          stageName: 'Eliminación Directa',
          format: 'SINGLE_ELIMINATION',
          stageOrder: 1,
          matches: [
            // BYE (ignored)
            {
              matchKey: 1,
              roundNumber: 1,
              matchOrder: 1,
              isBye: true,
              status: 'BYE',
              slots: [{ slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza' }],
              sets: [],
              winnerParticipationKey: 1,
            },
            // WO without sets (counted in played/walkovers, ignored for closestMatch)
            {
              matchKey: 2,
              roundNumber: 1,
              matchOrder: 2,
              isBye: false,
              isWalkover: true,
              status: 'WALKOVER',
              slots: [
                { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza' },
                { slotNumber: 2, participationKey: 2, label: 'Ana Pérez' },
              ],
              sets: [],
              winnerParticipationKey: 1,
            },
            // Straight sets blowout
            {
              matchKey: 3,
              roundNumber: 2,
              matchOrder: 1,
              isBye: false,
              status: 'COMPLETED',
              slots: [
                { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza' },
                { slotNumber: 2, participationKey: 2, label: 'Ana Pérez' },
              ],
              sets: [
                { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 1, tieBreak: false, superTieBreak: false },
                { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 1, tieBreak: false, superTieBreak: false },
              ],
              winnerParticipationKey: 1,
            },
            // Final: 3 sets with STB -> MUST be closestMatch and define podium
            {
              matchKey: 4,
              roundNumber: 3,
              matchOrder: 1,
              isBye: false,
              status: 'COMPLETED',
              slots: [
                { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza' },
                { slotNumber: 2, participationKey: 2, label: 'Ana Pérez' },
              ],
              sets: [
                { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4, tieBreak: false, superTieBreak: false },
                { setNumber: 2, gamesPlayerOne: 4, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false },
                { setNumber: 3, gamesPlayerOne: 10, gamesPlayerTwo: 8, tieBreak: false, superTieBreak: true },
              ],
              winnerParticipationKey: 1,
            },
          ],
        },
      ],
    });

    const summary = await svc.getTournamentSummary(10);
    expect(summary.isPreliminary).toBe(false);
    expect(summary.podiumSource).toBe('ELIMINATION_FINAL');
    expect(summary.champion?.label).toBe('Carlos Mendoza');
    expect(summary.runnerUp?.label).toBe('Ana Pérez');
    expect(summary.totals.matchesPlayed).toBe(3);
    expect(summary.totals.walkovers).toBe(1);
    expect(summary.closestMatch?.matchKey).toBe(4);
    expect(summary.closestMatch?.scoreFormatted).toBe('6-4, 4-6, [10-8]');
  });

  it('marks IN_PROGRESS tournament without resolved final as preliminary', async () => {
    const svc = buildService({
      tournament: {
        tourKey: 11,
        tourName: 'Copa Verano',
        status: 'IN_PROGRESS',
        modality: 'SINGLES',
        primaryColor: '#041162',
        logo: '/images/logos/tamanaco-logo.png',
      },
      participations: baseParticipations,
      stages: [
        {
          tournamentStageKey: 1,
          parentStageKey: null,
          stageName: 'Llave Principal',
          format: 'SINGLE_ELIMINATION',
          stageOrder: 1,
          matches: [
            {
              matchKey: 10,
              roundNumber: 2,
              matchOrder: 1,
              isBye: false,
              status: 'PENDING',
              slots: [
                { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza' },
                { slotNumber: 2, participationKey: 2, label: 'Ana Pérez' },
              ],
              sets: [],
              winnerParticipationKey: null,
            },
          ],
        },
      ],
    });

    const summary = await svc.getTournamentSummary(11);
    expect(summary.isPreliminary).toBe(true);
    expect(summary.podiumSource).toBe('PENDING');
    expect(summary.champion).toBeNull();
    expect(summary.runnerUp).toBeNull();
    expect(summary.closestMatch).toBeNull();
  });

  it('falls back to global standings for completed league-only tournaments', async () => {
    const svc = buildService({
      tournament: {
        tourKey: 12,
        tourName: 'Liga Club',
        status: 'COMPLETED',
        modality: 'SINGLES',
        primaryColor: '#041162',
        logo: '/images/logos/tamanaco-logo.png',
      },
      participations: baseParticipations,
      stages: [
        {
          tournamentStageKey: 1,
          parentStageKey: null,
          stageName: 'Grupos',
          format: 'ROUND_ROBIN',
          stageOrder: 1,
          matches: [
            {
              matchKey: 20,
              roundNumber: 1,
              matchOrder: 1,
              isBye: false,
              status: 'COMPLETED',
              slots: [
                { slotNumber: 1, participationKey: 2, label: 'Ana Pérez' },
                { slotNumber: 2, participationKey: 1, label: 'Carlos Mendoza' },
              ],
              sets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 2 }],
              winnerParticipationKey: 2,
            },
          ],
        },
      ],
      globalStandings: {
        rows: [
          { participationKey: 2, label: 'Ana Pérez' },
          { participationKey: 1, label: 'Carlos Mendoza' },
        ],
      },
    });

    const summary = await svc.getTournamentSummary(12);
    expect(summary.podiumSource).toBe('STANDINGS');
    expect(summary.isPreliminary).toBe(false);
    expect(summary.champion?.label).toBe('Ana Pérez');
    expect(summary.runnerUp?.label).toBe('Carlos Mendoza');
  });
});
