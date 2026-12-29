import {
  buildMatchFlyerData,
  buildMatchFlyerFilename,
  deriveMatchPhaseSubtitle,
  formatFlyerSets,
  getPersonInitials,
} from './match-flyer-renderer.util';
import type { MatchNode, TournamentDetail, TournamentGraph } from '../models/tournament.model';

describe('match-flyer-renderer.util', () => {
  const baseTournament: TournamentDetail = {
    tourKey: 1,
    tourName: 'Copa Apertura Tamanaco 2026',
    tourDescription: null,
    startDate: '2026-12-20',
    endDate: '2026-12-30',
    status: 'IN_PROGRESS',
    modality: 'SINGLES',
    defaultFee: 25,
    logo: '/images/logos/tamanaco-logo.png',
    primaryColor: '#041162',
    secondaryColor: '#0ea5e9',
    tertiaryColor: '#facc15',
    sponsorImageUrl: 'https://cdn.example.com/sponsor.png',
    tennisCategory: { catKey: 1, categoryName: '1ra Categoría Masculino' },
    participations: [
      {
        partKey: 10,
        tournament_tourKey: 1,
        tournamentAmount: 25,
        startDate: null,
        endDate: null,
        player_profileKey: 100,
        double_doubleKey: null,
        label: 'Carlos Mendoza',
        players: [
          {
            profileKey: 100,
            fullName: 'Carlos Mendoza',
            docNumber: 'V-1',
            delinquencyStatus: 'Al día',
            rankingPosition: 1,
            photoUrl: 'https://cdn.example.com/carlos.webp',
          },
        ],
        charges: [],
      },
      {
        partKey: 20,
        tournament_tourKey: 1,
        tournamentAmount: 25,
        startDate: null,
        endDate: null,
        player_profileKey: 200,
        double_doubleKey: null,
        label: 'Mateo Briceño',
        players: [
          {
            profileKey: 200,
            fullName: 'Mateo Briceño',
            docNumber: 'V-2',
            delinquencyStatus: 'Al día',
            rankingPosition: 2,
            photoUrl: null,
          },
        ],
        charges: [],
      },
    ],
  };

  const semifinalMatch: MatchNode = {
    matchKey: 5,
    stageKey: 3,
    roundNumber: 1,
    matchOrder: 1,
    isBye: false,
    isWalkover: false,
    isRetired: false,
    status: 'COMPLETED',
    scheduledAt: '2026-12-29T20:00:00.000Z',
    pitchName: 'Cancha 1',
    nextWinnerMatchKey: 6,
    nextWinnerSlot: 1,
    nextLoserMatchKey: null,
    nextLoserSlot: null,
    winnerParticipationKey: 10,
    slots: [
      { slotNumber: 1, participationKey: 10, label: 'Carlos Mendoza', seedNumber: 1, entryType: 'MANUAL' },
      { slotNumber: 2, participationKey: 20, label: 'Mateo Briceño', seedNumber: 2, entryType: 'MANUAL' },
    ],
    sets: [
      { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 3 },
      { setNumber: 2, gamesPlayerOne: 7, gamesPlayerTwo: 6, tieBreak: true, tiePlayerOne: 7, tiePlayerTwo: 4 },
    ],
  };

  const finalMatch: MatchNode = {
    ...semifinalMatch,
    matchKey: 6,
    roundNumber: 2,
    status: 'PENDING',
    winnerParticipationKey: null,
    sets: [],
  };

  const knockoutGraph: TournamentGraph = {
    stages: [
      {
        tournamentStageKey: 3,
        stageName: 'Llave Principal',
        tournamentStageType: 'KNOCKOUT',
        stageOrder: 1,
        format: 'SINGLE_ELIMINATION',
        controlMode: 'SEMI_MANUAL',
        status: 'IN_PROGRESS',
        stageConfig: {},
        tournament_tourKey: 1,
        parentStageKey: null,
        topologicalLevel: 0,
        participants: [],
        matches: [semifinalMatch, finalMatch],
      },
    ],
    links: [],
  };

  it('builds safe PNG filenames stripping accents and handling Doubles slashes', () => {
    expect(buildMatchFlyerFilename('Carlos Mendoza', 'Mateo Briceño')).toBe(
      'Flyer_Partido_Carlos_Mendoza_vs_Mateo_Briceno.png',
    );
    expect(buildMatchFlyerFilename('José A. / Luis P.', 'Andrés R. / Diego M.')).toBe(
      'Flyer_Partido_Jose_A_Luis_P_vs_Andres_R_Diego_M.png',
    );
    expect(buildMatchFlyerFilename('', '   ')).toBe('Flyer_Partido_Jugador_1_vs_Jugador_2.png');
  });

  it('extracts stylized initials properly', () => {
    expect(getPersonInitials('Carlos Mendoza')).toBe('CM');
    expect(getPersonInitials('Ana')).toBe('AN');
    expect(getPersonInitials('')).toBe('??');
  });

  it('derives phase subtitles for Final, Semifinal and Group stages', () => {
    expect(deriveMatchPhaseSubtitle(semifinalMatch, knockoutGraph, baseTournament)).toBe(
      'SEMIFINAL · 1RA CATEGORÍA MASCULINO · SINGLES',
    );
    expect(deriveMatchPhaseSubtitle(finalMatch, knockoutGraph, baseTournament)).toBe(
      'FINAL · 1RA CATEGORÍA MASCULINO · SINGLES',
    );

    const groupGraph: TournamentGraph = {
      stages: [
        {
          tournamentStageKey: 10,
          stageName: 'Fase de Grupos',
          tournamentStageType: 'ROUND_ROBIN',
          stageOrder: 1,
          format: 'ROUND_ROBIN',
          controlMode: 'SEMI_MANUAL',
          status: 'IN_PROGRESS',
          stageConfig: {},
          tournament_tourKey: 1,
          parentStageKey: null,
          topologicalLevel: 0,
          participants: [],
          matches: [],
        },
        {
          tournamentStageKey: 11,
          stageName: 'Grupo A',
          tournamentStageType: 'GROUP',
          stageOrder: 1,
          format: 'ROUND_ROBIN',
          controlMode: 'SEMI_MANUAL',
          status: 'IN_PROGRESS',
          stageConfig: {},
          tournament_tourKey: 1,
          parentStageKey: 10,
          topologicalLevel: 0,
          participants: [],
          matches: [],
        },
      ],
      links: [],
    };
    expect(
      deriveMatchPhaseSubtitle({ ...semifinalMatch, stageKey: 11, roundNumber: 2 }, groupGraph, {
        ...baseTournament,
        modality: 'DOUBLES',
      }),
    ).toBe('GRUPO A · RONDA 2 · 1RA CATEGORÍA MASCULINO · DOBLES');
  });

  it('formats sets with tie-breaks, walkover and retired statuses', () => {
    expect(formatFlyerSets(semifinalMatch)).toBe('6-3   7-6(4)');
    expect(formatFlyerSets({ ...semifinalMatch, isWalkover: true, sets: [] })).toBe('W.O.');
    expect(formatFlyerSets({ ...semifinalMatch, isRetired: true })).toBe('6-3   7-6(4) (RET)');
    expect(formatFlyerSets(finalMatch)).toBe('');
  });

  it('builds finished and pending flyer data preserving photos, fallbacks and overrides', () => {
    const finished = buildMatchFlyerData(semifinalMatch, baseTournament, knockoutGraph);
    expect(finished.isFinished).toBe(true);
    expect(finished.statusBadgeText).toBe('FINALIZADO');
    expect(finished.slot1.isWinner).toBe(true);
    expect(finished.slot1.players[0].photoUrl).toBe('https://cdn.example.com/carlos.webp');
    expect(finished.slot2.players[0].photoUrl).toBeNull();
    expect(finished.primaryColor).toBe('#041162');
    expect(finished.secondaryColor).toBe('#0EA5E9');
    expect(finished.tertiaryColor).toBe('#FACC15');

    const pending = buildMatchFlyerData(finalMatch, baseTournament, knockoutGraph, {
      scheduleText: 'Dom 30 Dic · 5:00 PM',
      courtText: 'Cancha Central',
    });
    expect(pending.isFinished).toBe(false);
    expect(pending.statusBadgeText).toBe('PRÓXIMO PARTIDO');
    expect(pending.scheduleLine).toBe('Dom 30 Dic · 5:00 PM');
    expect(pending.courtLine).toBe('Cancha Central');
  });
});
