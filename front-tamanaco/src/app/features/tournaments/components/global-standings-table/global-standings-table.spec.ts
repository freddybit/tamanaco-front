import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GlobalStandingsTable } from './global-standings-table';
import { TournamentsService } from '../../services/tournaments.service';
import type { GlobalStandingsResponse } from '../../models/tournament.model';

describe('GlobalStandingsTable (SPEC-035)', () => {
  let fixture: ComponentFixture<GlobalStandingsTable>;
  let component: GlobalStandingsTable;
  let getGlobalStandings: ReturnType<typeof vi.fn>;

  const sampleResponse: GlobalStandingsResponse = {
    tourKey: 7,
    tourName: 'Copa Tamanaco',
    modality: 'SINGLES',
    scope: 'ALL_GROUP_STAGES',
    stageKeys: [10],
    availableStages: [{ stageKey: 10, stageName: 'Fase de Grupos', format: 'ROUND_ROBIN' }],
    referenceStageKey: 10,
    referenceStageName: 'Fase de Grupos',
    normalizeByPlayed: false,
    appliedTiebreakers: ['POINTS', 'HEAD_TO_HEAD', 'GAMES_DIFF'],
    appliedPoints: { pointsWin: 3, pointsLoss: 1, pointsWalkoverWin: 3, pointsWalkoverLoss: 0 },
    rows: [
      {
        participationKey: 1,
        label: 'Carlos Mendoza',
        seedNumber: 1,
        position: 1,
        played: 3,
        won: 2,
        lost: 1,
        walkoverWins: 0,
        walkoverLosses: 0,
        setsWon: 5,
        setsLost: 2,
        setsDiff: 3,
        gamesWon: 36,
        gamesLost: 24,
        gamesDiff: 12,
        points: 7,
        pointsPerMatch: 2.33,
        setsDiffPerMatch: 1,
        gamesDiffPerMatch: 4,
        rankingPosition: 5,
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
      {
        participationKey: 2,
        label: 'Luis Paz',
        seedNumber: 2,
        position: 2,
        played: 2,
        won: 2,
        lost: 0,
        walkoverWins: 0,
        walkoverLosses: 0,
        setsWon: 4,
        setsLost: 0,
        setsDiff: 4,
        gamesWon: 24,
        gamesLost: 8,
        gamesDiff: 16,
        points: 6,
        pointsPerMatch: 3,
        setsDiffPerMatch: 2,
        gamesDiffPerMatch: 8,
        rankingPosition: 8,
        manualTiebreakRank: null,
        qualified: true,
        qualifiedVia: 'GROUP',
        isTied: false,
        groupStageKey: 12,
        groupName: 'Grupo B',
        groupPosition: 1,
        stageKey: 10,
        stageName: 'Fase de Grupos',
      },
    ],
  };

  beforeEach(async () => {
    getGlobalStandings = vi.fn().mockReturnValue(of(sampleResponse));
    await TestBed.configureTestingModule({
      imports: [GlobalStandingsTable],
      providers: [{ provide: TournamentsService, useValue: { getGlobalStandings } }],
    }).compileComponents();

    fixture = TestBed.createComponent(GlobalStandingsTable);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('tourKey', 7);
    fixture.detectChanges();
  });

  it('renders global standings with group origin, tiebreakers and H2H notice (Scenario 3)', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Carlos Mendoza');
    expect(text).toContain('Grupo A');
    expect(text).toContain('Grupo B');
    expect(text).toContain('H2H se omite entre grupos distintos');
    expect(text).not.toContain('Pts/PJ');
  });

  it('requests normalized standings and shows Pts/PJ column when toggle is enabled (Scenario 5)', () => {
    component.normalizeByPlayed.set(true);
    fixture.detectChanges();

    expect(getGlobalStandings).toHaveBeenLastCalledWith(7, {
      stageKey: null,
      normalizeByPlayed: true,
    });
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Pts/PJ');
    expect(text).toContain('3.00');
  });

  it('shows empty state when tournament has no group stages (Scenario 6)', () => {
    getGlobalStandings.mockReturnValue(
      of({ ...sampleResponse, referenceStageKey: null, availableStages: [], rows: [] }),
    );
    component.reload();
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Sin fases de grupos o sistema suizo');
  });
});
