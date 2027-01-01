import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { StagePipelineMap } from './stage-pipeline-map';
import { TournamentsService } from '../../services/tournaments.service';
import { ToastService } from '../../../../shared/services/toast.service';
import type { TournamentGraph } from '../../models/tournament.model';

describe('StagePipelineMap (SPEC-037 Esc. 2 & 7)', () => {
  let fixture: ComponentFixture<StagePipelineMap>;
  let component: StagePipelineMap;
  let deleteStageSpy: ReturnType<typeof vi.fn>;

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
        stageConfig: {},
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
        matches: [
          {
            matchKey: 1,
            stageKey: 11,
            roundNumber: 1,
            matchOrder: 1,
            isBye: false,
            isWalkover: false,
            isRetired: false,
            status: 'COMPLETED',
            nextWinnerMatchKey: null,
            nextWinnerSlot: null,
            nextLoserMatchKey: null,
            nextLoserSlot: null,
            winnerParticipationKey: 1,
            slots: [],
            sets: [],
          },
        ],
      },
    ],
    links: [{ stageLinkKey: 99, sourceStageKey: 10, targetStageKey: 20, linkType: 'QUALIFIERS', linkRule: {} }],
  };

  beforeEach(async () => {
    deleteStageSpy = vi.fn().mockReturnValue(
      of({
        message: 'Fase #10 eliminada exitosamente',
        deletedStageKey: 10,
        deletedSubStagesCount: 1,
        deletedMatchesCount: 1,
        deletedLinksCount: 1,
      }),
    );

    await TestBed.configureTestingModule({
      imports: [StagePipelineMap],
      providers: [
        { provide: TournamentsService, useValue: { deleteStage: deleteStageSpy } },
        { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StagePipelineMap);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('tourKey', 7);
    fixture.componentRef.setInput('modality', 'DOUBLES');
    fixture.componentRef.setInput('graph', graph);
    fixture.detectChanges();
  });

  it('uses human-readable labels without technical jargon like (Pipeline DAG) or + Pase', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Mapa de Fases del Torneo');
    expect(text).not.toContain('(Pipeline DAG)');
    expect(text).not.toContain('+ Pase');
    expect(text).toContain('Agregar pareja');
    expect(text).toContain('Generar partidos');
    expect(text).toContain('Ir a la fase');
    expect(text).toContain('Genera base y permite ajustar cruces.');
  });

  it('opens explicit confirmation modal with cascade counts before deleting a stage', () => {
    component.requestDeleteStage(graph.stages[0]);
    fixture.detectChanges();

    expect(component.deleteStageImpact()).toEqual({
      subStagesCount: 1,
      matchesCount: 1,
      playedMatchesCount: 1,
      linksCount: 1,
    });
    expect(deleteStageSpy).not.toHaveBeenCalled();

    component.confirmDeleteStage();
    expect(deleteStageSpy).toHaveBeenCalledWith(7, 10);
  });
});
