import { BadRequestException, NotFoundException } from '@nestjs/common';
import { TournamentsPdfExportService } from './tournaments-pdf-export.service';
import type { TournamentRepository } from '../repositories/tournament.repository';
import type { StagesService } from './stages.service';
import type { StandingsService } from './standings.service';

describe('TournamentsPdfExportService (SPEC-036 Esc. 1-4 & 6)', () => {
  let service: TournamentsPdfExportService;
  let repo: jest.Mocked<TournamentRepository>;
  let stagesService: jest.Mocked<StagesService>;
  let standingsService: jest.Mocked<StandingsService>;

  const baseTour = {
    tourKey: 7,
    tourName: 'Copa Tamanaco',
    modality: 'DOUBLES',
    primaryColor: '#1E40AF',
    secondaryColor: '#84CC16',
    tennisCategory: { catKey: 1, categoryName: '7ma Dobles' },
  };

  beforeEach(() => {
    repo = {
      findById: jest.fn().mockResolvedValue(baseTour),
    } as unknown as jest.Mocked<TournamentRepository>;

    stagesService = {
      getTournamentGraph: jest.fn().mockResolvedValue({
        stages: [
          {
            tournamentStageKey: 10,
            stageName: 'Fase de Grupos',
            format: 'ROUND_ROBIN',
            parentStageKey: null,
            stageConfig: { pointsWin: 3, pointsLoss: 1, pointsWalkoverWin: 3, pointsWalkoverLoss: 0 },
            matches: [],
          },
          {
            tournamentStageKey: 20,
            stageName: 'Cuadro Final',
            format: 'SINGLE_ELIMINATION',
            parentStageKey: null,
            stageConfig: {},
            matches: [
              {
                matchKey: 101,
                roundNumber: 1,
                matchOrder: 1,
                isBye: false,
                isWalkover: false,
                isRetired: false,
                status: 'COMPLETED',
                nextWinnerMatchKey: 103,
                nextWinnerSlot: 1,
                nextLoserMatchKey: null,
                nextLoserSlot: null,
                winnerParticipationKey: 1,
                slots: [
                  { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza / Valentina Herrera', seedNumber: 1, entryType: null },
                  { slotNumber: 2, participationKey: 2, label: 'Luis Díaz / Ana Gómez', seedNumber: null, entryType: null },
                ],
                sets: [
                  { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
                  { setNumber: 2, gamesPlayerOne: 7, gamesPlayerTwo: 6, tieBreak: true, tiePlayerOne: 7, tiePlayerTwo: 5 },
                ],
              },
              {
                matchKey: 102,
                roundNumber: 1,
                matchOrder: 2,
                isBye: true,
                isWalkover: false,
                isRetired: false,
                status: 'BYE',
                nextWinnerMatchKey: 103,
                nextWinnerSlot: 2,
                nextLoserMatchKey: null,
                nextLoserSlot: null,
                winnerParticipationKey: 3,
                slots: [
                  { slotNumber: 1, participationKey: 3, label: 'Diego Navarro / Sofía León', seedNumber: 2, entryType: 'RANKING_BYE' },
                  { slotNumber: 2, participationKey: null, label: 'BYE', seedNumber: null, entryType: null },
                ],
                sets: [],
              },
              {
                matchKey: 103,
                roundNumber: 2,
                matchOrder: 1,
                isBye: false,
                isWalkover: true,
                isRetired: false,
                status: 'WALKOVER',
                nextWinnerMatchKey: null,
                nextWinnerSlot: null,
                nextLoserMatchKey: null,
                nextLoserSlot: null,
                winnerParticipationKey: 1,
                slots: [
                  { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza / Valentina Herrera', seedNumber: 1, entryType: null },
                  { slotNumber: 2, participationKey: 3, label: 'Diego Navarro / Sofía León', seedNumber: 2, entryType: null },
                ],
                sets: [],
              },
            ],
          },
          {
            tournamentStageKey: 21,
            stageName: 'Llave Vacía',
            format: 'SINGLE_ELIMINATION',
            parentStageKey: null,
            stageConfig: {},
            matches: [],
          },
        ],
        links: [],
      }),
    } as unknown as jest.Mocked<StagesService>;

    standingsService = {
      getStageStandings: jest.fn().mockResolvedValue({
        stageKey: 10,
        stageName: 'Fase de Grupos',
        appliedTiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'SETS_DIFF'],
        advanceCount: 1,
        bestRunnersUpCount: 0,
        groups: [
          {
            groupStageKey: 11,
            groupName: 'Grupo A',
            rows: [
              {
                participationKey: 1,
                label: 'Carlos Mendoza / Valentina Herrera',
                seedNumber: 1,
                position: 1,
                played: 1,
                won: 1,
                lost: 0,
                winPct: 100,
                walkoverWins: 0,
                walkoverLosses: 0,
                setsPlayed: 2,
                setsWon: 2,
                setsLost: 0,
                setsDiff: 2,
                setsWinPct: 100,
                gamesPlayed: 16,
                gamesWon: 12,
                gamesLost: 4,
                gamesDiff: 8,
                gamesWinPct: 75,
                points: 3,
                rankingPosition: 1,
                manualTiebreakRank: null,
                qualified: true,
                qualifiedVia: 'GROUP',
                isTied: false,
                groupStageKey: 11,
                groupName: 'Grupo A',
              },
            ],
          },
        ],
        bestRunnersUp: [],
      }),
      getGlobalStandings: jest.fn().mockResolvedValue({
        tourKey: 7,
        tourName: 'Copa Tamanaco',
        modality: 'DOUBLES',
        scope: 'ALL_GROUP_STAGES',
        stageKeys: [10],
        availableStages: [{ stageKey: 10, stageName: 'Fase de Grupos', format: 'ROUND_ROBIN' }],
        referenceStageKey: 10,
        referenceStageName: 'Fase de Grupos',
        normalizeByPlayed: true,
        appliedTiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'GAMES_DIFF'],
        appliedPoints: { pointsWin: 3, pointsLoss: 1, pointsWalkoverWin: 3, pointsWalkoverLoss: 0 },
        rows: [
          {
            participationKey: 1,
            label: 'Carlos Mendoza / Valentina Herrera',
            seedNumber: 1,
            position: 1,
            played: 1,
            won: 1,
            lost: 0,
            winPct: 100,
            walkoverWins: 0,
            walkoverLosses: 0,
            setsPlayed: 2,
            setsWon: 2,
            setsLost: 0,
            setsDiff: 2,
            setsWinPct: 100,
            gamesPlayed: 16,
            gamesWon: 12,
            gamesLost: 4,
            gamesDiff: 8,
            gamesWinPct: 75,
            points: 3,
            pointsPerMatch: 3,
            setsDiffPerMatch: 2,
            gamesDiffPerMatch: 8,
            rankingPosition: 1,
            manualTiebreakRank: null,
            qualified: true,
            qualifiedVia: 'GROUP',
            isTied: false,
            groupStageKey: 11,
            groupName: 'Grupo A',
            groupPosition: 1,
            stageKey: 10,
            stageName: 'Fase de Grupos',
          },
        ],
      }),
    } as unknown as jest.Mocked<StandingsService>;

    service = new TournamentsPdfExportService(repo, stagesService, standingsService);
  });

  it('generates a valid %PDF- for stage standings with tablas-*.pdf filename and embeds consolidated global standings (Esc. 1)', async () => {
    const result = await service.exportStageStandingsPdf(7, 10);
    expect(standingsService.getGlobalStandings).toHaveBeenCalledWith(7, {
      stageKey: 10,
      normalizeByPlayed: false,
    });
    expect(result.contentType).toBe('application/pdf');
    expect(result.filename).toMatch(/^tablas-Copa-Tamanaco-Fase-de-Grupos-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(result.buffer.length).toBeGreaterThan(1500);
  });

  it('falls back cleanly to institutional palette when optional secondary/tertiary colors are null', async () => {
    repo.findById.mockResolvedValue({
      ...baseTour,
      primaryColor: '#DC2626',
      secondaryColor: null,
      tertiaryColor: null,
    } as any);
    const result = await service.exportBracketPdf(7, 20);
    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(result.buffer.length).toBeGreaterThan(1000);
  });

  it('generates a valid %PDF- for global standings with normalizeByPlayed (Esc. 2)', async () => {
    const result = await service.exportGlobalStandingsPdf(7, { normalizeByPlayed: true });
    expect(standingsService.getGlobalStandings).toHaveBeenCalledWith(7, {
      stageKey: undefined,
      normalizeByPlayed: true,
    });
    expect(result.contentType).toBe('application/pdf');
    expect(result.filename).toMatch(/^tabla-general-Copa-Tamanaco-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
  });

  it('generates a valid %PDF- Landscape bracket for Doubles including light primaryColor #FACC15 (Esc. 3 & 4)', async () => {
    repo.findById.mockResolvedValue({ ...baseTour, primaryColor: '#FACC15' } as any);
    const result = await service.exportBracketPdf(7, 20);
    expect(result.contentType).toBe('application/pdf');
    expect(result.filename).toMatch(/^llave-Copa-Tamanaco-Cuadro-Final-\d{4}-\d{2}-\d{2}\.pdf$/);
    expect(result.buffer.subarray(0, 5).toString('ascii')).toBe('%PDF-');
    expect(result.buffer.length).toBeGreaterThan(1000);
  });

  it('rejects incompatible formats, empty brackets (400) and missing records (404) (Esc. 6)', async () => {
    await expect(service.exportStageStandingsPdf(7, 20)).rejects.toThrow(BadRequestException);
    await expect(service.exportBracketPdf(7, 10)).rejects.toThrow(BadRequestException);
    await expect(service.exportBracketPdf(7, 21)).rejects.toThrow(BadRequestException);
    await expect(service.exportBracketPdf(7, 999)).rejects.toThrow(NotFoundException);

    repo.findById.mockResolvedValue(null);
    await expect(service.exportGlobalStandingsPdf(999)).rejects.toThrow(NotFoundException);
  });
});
