import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { GroupsBoard } from './groups-board';
import { TournamentsService } from '../../services/tournaments.service';
import { ToastService } from '../../../../shared/services/toast.service';
import type { TournamentGraph } from '../../models/tournament.model';

describe('GroupsBoard (SPEC-035)', () => {
  let fixture: ComponentFixture<GroupsBoard>;
  let component: GroupsBoard;

  const graph: TournamentGraph = {
    stages: [
      {
        tournamentStageKey: 10,
        stageName: 'Fase de Grupos',
        tournamentStageType: 'ROUND_ROBIN',
        stageOrder: 1,
        format: 'ROUND_ROBIN',
        controlMode: 'SEMI_MANUAL',
        status: 'IN_PROGRESS',
        stageConfig: { advanceCount: 1, tiebreakers: ['POINTS', 'GAMES_DIFF'] },
        tournament_tourKey: 7,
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
        tournament_tourKey: 7,
        parentStageKey: 10,
        topologicalLevel: 0,
        participants: [],
        matches: [],
      },
    ],
    links: [],
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [GroupsBoard],
      providers: [
        {
          provide: TournamentsService,
          useValue: {
            getStandings: vi.fn().mockReturnValue(
              of({
                stageKey: 10,
                stageName: 'Fase de Grupos',
                appliedTiebreakers: ['POINTS', 'GAMES_DIFF'],
                advanceCount: 1,
                bestRunnersUpCount: 0,
                bestRunnersUp: [],
                groups: [
                  {
                    groupStageKey: 11,
                    groupName: 'Grupo A',
                    rows: [
                      {
                        participationKey: 1,
                        label: 'Carlos Mendoza',
                        seedNumber: 1,
                        position: 1,
                        played: 1,
                        won: 1,
                        lost: 0,
                        walkoverWins: 0,
                        walkoverLosses: 0,
                        setsWon: 2,
                        setsLost: 0,
                        setsDiff: 2,
                        gamesWon: 12,
                        gamesLost: 4,
                        gamesDiff: 8,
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
              }),
            ),
            getGlobalStandings: vi.fn().mockReturnValue(
              of({
                tourKey: 7,
                tourName: 'Copa Tamanaco',
                modality: 'SINGLES',
                scope: 'SINGLE_STAGE',
                stageKeys: [10],
                availableStages: [{ stageKey: 10, stageName: 'Fase de Grupos', format: 'ROUND_ROBIN' }],
                referenceStageKey: 10,
                referenceStageName: 'Fase de Grupos',
                normalizeByPlayed: false,
                appliedTiebreakers: ['POINTS', 'GAMES_DIFF'],
                appliedPoints: { pointsWin: 3, pointsLoss: 1, pointsWalkoverWin: 3, pointsWalkoverLoss: 0 },
                rows: [
                  {
                    participationKey: 1,
                    label: 'Carlos Mendoza',
                    seedNumber: 1,
                    position: 1,
                    played: 1,
                    won: 1,
                    lost: 0,
                    walkoverWins: 0,
                    walkoverLosses: 0,
                    setsWon: 2,
                    setsLost: 0,
                    setsDiff: 2,
                    gamesWon: 12,
                    gamesLost: 4,
                    gamesDiff: 8,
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
            ),
            updateStage: vi.fn().mockReturnValue(of({})),
            exportStageStandingsPdf: vi.fn().mockReturnValue(
              of(
                new HttpResponse({
                  body: new Blob(['%PDF-'], { type: 'application/pdf' }),
                  headers: new HttpHeaders({ 'Content-Disposition': 'attachment; filename="tablas.pdf"' }),
                }),
              ),
            ),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(GroupsBoard);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('tourKey', 7);
    fixture.componentRef.setInput('graph', graph);
    fixture.detectChanges();
  });

  it('keeps separate group table intact and supports Global and Both views simultaneously (Scenario 3 / RN-9)', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Grupo A');
    expect(el.querySelector('app-global-standings-table')).toBeNull();

    component.standingsViewMode.set('global');
    fixture.detectChanges();
    expect(el.querySelector('app-global-standings-table')).not.toBeNull();
    expect(el.querySelector('.group-card')).toBeNull();

    component.standingsViewMode.set('both');
    fixture.detectChanges();
    expect(el.querySelector('app-global-standings-table')).not.toBeNull();
    expect(el.querySelector('.group-card')).not.toBeNull();
  });

  it('replaces cryptic Swap button with "Reemplazar / Cambiar" opening ReplaceParticipantModal (SPEC-037 Esc. 7)', () => {
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('Reemplazar / Cambiar');
    expect(text).not.toMatch(/\bSwap\b/);
    expect(component.replacingCtx()).toBeNull();

    const btn = Array.from(el.querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Reemplazar / Cambiar'),
    );
    btn?.click();
    fixture.detectChanges();
    expect(component.replacingCtx()?.outgoing.participationKey).toBe(1);
  });

  it('triggers stage standings PDF download from Exportar Tablas PDF button (SPEC-036 Esc. 1)', () => {
    const createSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:mock');
    const revokeSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const btn = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find(
      (b) => b.textContent?.includes('Exportar Tablas PDF'),
    );
    expect(btn).toBeTruthy();
    btn?.click();
    expect(clickSpy).toHaveBeenCalledTimes(1);

    createSpy.mockRestore();
    revokeSpy.mockRestore();
    clickSpy.mockRestore();
  });
});
