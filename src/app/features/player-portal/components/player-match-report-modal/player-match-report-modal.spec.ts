import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { PlayerPortalService } from '../../services/player-portal.service';
import { PlayerMatchReportModal } from './player-match-report-modal';

describe('PlayerMatchReportModal (TAM-9)', () => {
  let fixture: ComponentFixture<PlayerMatchReportModal>;
  let component: PlayerMatchReportModal;
  const proposeMatchResult = vi.fn().mockReturnValue(of({ proposalKey: 1 }));
  const updateMatchProposal = vi.fn().mockReturnValue(of({ proposalKey: 1 }));

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [PlayerMatchReportModal],
      providers: [
        { provide: PlayerPortalService, useValue: { proposeMatchResult, updateMatchProposal } },
        { provide: ToastService, useValue: { success: vi.fn(), info: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayerMatchReportModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 1);
    fixture.componentRef.setInput('matchKey', 77);
    fixture.componentRef.setInput('slot1Label', 'Luis');
    fixture.componentRef.setInput('slot2Label', 'Pedro');
    fixture.detectChanges();
  });

  it('enforces mutual exclusion between TB and STB and set limits 1..5', () => {
    component.onTieBreakToggle(0, true);
    expect(component.sets()[0].tieBreak).toBe(true);
    expect(component.sets()[0].superTieBreak).toBe(false);

    component.onSuperTieBreakToggle(0, true);
    expect(component.sets()[0].superTieBreak).toBe(true);
    expect(component.sets()[0].tieBreak).toBe(false);

    component.addSet();
    component.addSet();
    component.addSet();
    component.addSet(); // should cap at 5
    expect(component.sets().length).toBe(5);

    for (let i = 0; i < 6; i++) {
      component.removeSet(0);
    }
    expect(component.sets().length).toBe(1);
  });

  it('shows tie warning preview when sets are tied in COMPLETED mode', () => {
    component.sets.set([
      { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
      { setNumber: 2, gamesPlayerOne: 4, gamesPlayerTwo: 6 },
    ]);
    fixture.detectChanges();

    expect(component.winnerPreview().isTie).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Empate en sets');
  });

  it('submits new proposal and updates existing proposal via segmented status control', () => {
    component.selectStatus('WALKOVER');
    component.winnerSlot.set(2);
    component.submit();

    expect(proposeMatchResult).toHaveBeenCalledWith(1, 77, {
      status: 'WALKOVER',
      winnerSlot: 2,
      sets: [],
    });

    fixture.componentRef.setInput('editingProposal', {
      proposalKey: 9,
      matchKey: 77,
      proposerSlot: 1,
      proposedByName: 'Luis',
      proposedStatus: 'COMPLETED',
      proposedWinnerSlot: 1,
      proposedSets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 3 }],
      status: 'PENDING_CONFIRMATION',
      respondedByName: null,
      respondedAt: null,
      disputeReason: null,
      counterStatus: null,
      counterWinnerSlot: null,
      counterSets: null,
      resolvedByName: null,
      resolvedAt: null,
      resolutionSource: null,
      adminNote: null,
      createdAt: null,
      updatedAt: null,
    });
    fixture.componentRef.setInput('open', false);
    fixture.detectChanges();
    fixture.componentRef.setInput('open', true);
    fixture.detectChanges();

    expect(component.isEditMode()).toBe(true);
    component.submit();
    expect(updateMatchProposal).toHaveBeenCalledWith(
      1,
      77,
      expect.objectContaining({ status: 'COMPLETED' }),
    );
  });
});
