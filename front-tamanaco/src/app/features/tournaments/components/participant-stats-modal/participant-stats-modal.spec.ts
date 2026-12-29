import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ParticipantStatsModal } from './participant-stats-modal';
import { TournamentsService } from '../../services/tournaments.service';
import type { ParticipantTournamentStats } from '../../models/tournament.model';

describe('ParticipantStatsModal', () => {
  let fixture: ComponentFixture<ParticipantStatsModal>;
  let component: ParticipantStatsModal;
  let getParticipantStats: ReturnType<typeof vi.fn>;
  let getMyTournamentStats: ReturnType<typeof vi.fn>;

  const sampleStats: ParticipantTournamentStats = {
    tourKey: 7,
    tourName: 'Copa Tamanaco',
    modality: 'SINGLES',
    categoryName: '1ra',
    participationKey: 42,
    label: 'Carlos Mendoza',
    players: [
      { profileKey: 10, fullName: 'Carlos Mendoza', docNumber: '28100201', rankingPosition: 3 },
    ],
    totals: {
      played: 2,
      won: 2,
      lost: 0,
      winPct: 100,
      walkoverWins: 0,
      walkoverLosses: 0,
      retiredWins: 0,
      retiredLosses: 0,
      byes: 0,
      pending: 1,
      setsPlayed: 5,
      setsWon: 4,
      setsLost: 1,
      setsDiff: 3,
      setsWinPct: 80,
      tiebreaksWon: 1,
      tiebreaksLost: 0,
      superTiebreaksWon: 1,
      superTiebreaksLost: 0,
      gamesPlayed: 42,
      gamesWon: 26,
      gamesLost: 16,
      gamesDiff: 10,
      gamesWinPct: 61.9,
      avgGamesWonPerMatch: 13,
      avgGamesLostPerMatch: 8,
    },
    stages: [
      {
        stageKey: 10,
        stageName: 'Fase de Grupos',
        format: 'ROUND_ROBIN',
        played: 2,
        won: 2,
        lost: 0,
        winPct: 100,
        setsPlayed: 5,
        setsWon: 4,
        setsLost: 1,
        setsDiff: 3,
        setsWinPct: 80,
        gamesPlayed: 42,
        gamesWon: 26,
        gamesLost: 16,
        gamesDiff: 10,
        gamesWinPct: 61.9,
      },
    ],
    matches: [
      {
        matchKey: 101,
        stageKey: 11,
        stageName: 'Grupo A',
        parentStageName: 'Fase de Grupos',
        roundNumber: 1,
        matchOrder: 1,
        opponentParticipationKey: 43,
        opponentLabel: 'Luis Paz',
        status: 'COMPLETED',
        outcome: 'WIN',
        scoreFormatted: '6-4, 7-6(4)',
        setsFor: 2,
        setsAgainst: 0,
        gamesFor: 13,
        gamesAgainst: 10,
        isWalkover: false,
        isRetired: false,
        isBye: false,
      },
    ],
  };

  beforeEach(async () => {
    getParticipantStats = vi.fn().mockReturnValue(of(sampleStats));
    getMyTournamentStats = vi.fn().mockReturnValue(of(sampleStats));

    await TestBed.configureTestingModule({
      imports: [ParticipantStatsModal],
      providers: [
        {
          provide: TournamentsService,
          useValue: { getParticipantStats, getMyTournamentStats },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ParticipantStatsModal);
    component = fixture.componentInstance;
  });

  it('loads admin participant stats and renders KPIs, chips, stages and match history', () => {
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 7);
    fixture.componentRef.setInput('participationKey', 42);
    fixture.detectChanges();

    expect(getParticipantStats).toHaveBeenCalledWith(7, 42);
    expect(getMyTournamentStats).not.toHaveBeenCalled();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Carlos Mendoza');
    expect(text).toContain('100.0%');
    expect(text).toContain('80.0%');
    expect(text).toContain('61.9%');
    expect(text).toContain('Super TB (G-P): 1-0');
    expect(text).toContain('Fase de Grupos');
    expect(text).toContain('Luis Paz');
    expect(text).toContain('6-4, 7-6(4)');
    expect(text).toContain('Victoria');
  });

  it('uses getMyTournamentStats when selfMode is enabled', () => {
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 7);
    fixture.componentRef.setInput('selfMode', true);
    fixture.detectChanges();

    expect(getMyTournamentStats).toHaveBeenCalledWith(7);
    expect(getParticipantStats).not.toHaveBeenCalled();
  });

  it('displays error message when stats request fails', () => {
    getParticipantStats.mockReturnValueOnce(
      throwError(() => ({ error: { message: 'No autorizado' } })),
    );
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 7);
    fixture.componentRef.setInput('participationKey', 42);
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No autorizado');
    expect(component.stats()).toBeNull();
  });
});
