import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { StageWizardModal } from './stage-wizard-modal';
import { TournamentsService } from '../../services/tournaments.service';
import { ToastService } from '../../../../shared/services/toast.service';
import type { ParticipationDetail, TournamentStageNode } from '../../models/tournament.model';

describe('StageWizardModal (SPEC-035)', () => {
  let fixture: ComponentFixture<StageWizardModal>;
  let component: StageWizardModal;
  let createStage: ReturnType<typeof vi.fn>;
  let assignParticipants: ReturnType<typeof vi.fn>;
  let createLink: ReturnType<typeof vi.fn>;
  let toastSuccess: ReturnType<typeof vi.fn>;

  const participations: ParticipationDetail[] = [
    {
      partKey: 101,
      tournament_tourKey: 7,
      tournamentAmount: 20,
      startDate: null,
      endDate: null,
      player_profileKey: 1,
      double_doubleKey: null,
      label: 'Carlos Mendoza',
      players: [{ profileKey: 1, fullName: 'Carlos Mendoza', docNumber: '123456', delinquencyStatus: 'Al día', rankingPosition: 1 }],
      charges: [],
    },
    {
      partKey: 102,
      tournament_tourKey: 7,
      tournamentAmount: 20,
      startDate: null,
      endDate: null,
      player_profileKey: 2,
      double_doubleKey: null,
      label: 'Ana Gil',
      players: [{ profileKey: 2, fullName: 'Ana Gil', docNumber: '654321', delinquencyStatus: 'Al día', rankingPosition: 2 }],
      charges: [],
    },
  ];

  const existingStages: TournamentStageNode[] = [
    {
      tournamentStageKey: 10,
      stageName: 'Fase A',
      tournamentStageType: 'ROUND_ROBIN',
      stageOrder: 1,
      format: 'ROUND_ROBIN',
      controlMode: 'AUTO',
      status: 'DRAFT',
      stageConfig: {},
      tournament_tourKey: 7,
      parentStageKey: null,
      topologicalLevel: 0,
      participants: [],
      matches: [],
    },
    {
      tournamentStageKey: 20,
      stageName: 'Fase B',
      tournamentStageType: 'SINGLE_ELIMINATION',
      stageOrder: 2,
      format: 'SINGLE_ELIMINATION',
      controlMode: 'SEMI_MANUAL',
      status: 'DRAFT',
      stageConfig: {},
      tournament_tourKey: 7,
      parentStageKey: null,
      topologicalLevel: 1,
      participants: [],
      matches: [],
    },
  ];

  beforeEach(async () => {
    createStage = vi.fn().mockReturnValue(
      of({ tournamentStageKey: 30, stageName: 'Liga Inicial', format: 'ROUND_ROBIN', controlMode: 'SEMI_MANUAL' }),
    );
    assignParticipants = vi.fn().mockReturnValue(of({}));
    createLink = vi.fn().mockReturnValue(of({}));
    toastSuccess = vi.fn();

    await TestBed.configureTestingModule({
      imports: [StageWizardModal],
      providers: [
        { provide: TournamentsService, useValue: { createStage, assignParticipants, createLink } },
        { provide: ToastService, useValue: { success: toastSuccess, warning: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(StageWizardModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('mode', 'create');
    fixture.componentRef.setInput('tourKey', 7);
    fixture.componentRef.setInput('existingStages', existingStages);
    fixture.componentRef.setInput('existingLinks', [
      { stageLinkKey: 1, sourceStageKey: 10, targetStageKey: 20, linkType: 'QUALIFIERS', linkRule: {} },
    ]);
    fixture.componentRef.setInput('participations', participations);
    fixture.detectChanges();
  });

  it('creates a custom ROUND_ROBIN stage with configured rules and all participants (Scenario 1)', async () => {
    const savedSpy = vi.fn();
    component.saved.subscribe(savedSpy);

    component.basicForm.controls.stageName.setValue('Liga Inicial');
    component.selectFormat('ROUND_ROBIN');
    component.selectControlMode('SEMI_MANUAL');
    component.nextStep();

    component.rulesForm.controls.groupCount.setValue(3);
    component.rulesForm.controls.advanceCount.setValue(2);
    component.nextStep();

    component.selectAllParticipants();
    component.nextStep();

    await component.submit();

    expect(createStage).toHaveBeenCalledWith(
      7,
      expect.objectContaining({
        stageName: 'Liga Inicial',
        format: 'ROUND_ROBIN',
        controlMode: 'SEMI_MANUAL',
        stageConfig: expect.objectContaining({ groupCount: 3, advanceCount: 2 }),
      }),
    );
    expect(assignParticipants).toHaveBeenCalledWith(
      7,
      30,
      expect.arrayContaining([
        expect.objectContaining({ participationKey: 101 }),
        expect.objectContaining({ participationKey: 102 }),
      ]),
    );
    expect(toastSuccess).toHaveBeenCalled();
    expect(savedSpy).toHaveBeenCalled();
  });

  it('blocks cycle-creating draft links in Step 4 and warns clearly (Scenario 2)', () => {
    component.basicForm.controls.stageName.setValue('Nueva Fase');
    component.draftLinks.set([{ id: 1, direction: 'INCOMING', otherStageKey: 20, linkType: 'QUALIFIERS' }]);
    component.linkDirection.set('OUTGOING');
    component.linkOtherStageKey.set(10);

    const check = component.draftLinkCheck();
    expect(check.ok).toBe(false);
    expect(check.reason).toContain('ciclo');
  });

  it('retries only failed link without duplicating created stage on partial failure (RN-1)', async () => {
    createLink.mockReturnValueOnce(throwError(() => ({ error: { message: 'Fallo temporal' } })));

    component.basicForm.controls.stageName.setValue('Liga Parcial');
    component.draftLinks.set([{ id: 9, direction: 'INCOMING', otherStageKey: 10, linkType: 'QUALIFIERS' }]);

    await component.submit();

    expect(createStage).toHaveBeenCalledTimes(1);
    expect(component.createdStageKey()).toBe(30);
    expect(component.partialWarning()).toContain('ya fue creada');

    createLink.mockReturnValueOnce(of({}));
    await component.submit();

    expect(createStage).toHaveBeenCalledTimes(1);
    expect(createLink).toHaveBeenCalledTimes(2);
    expect(component.partialWarning()).toBeNull();
  });
});
