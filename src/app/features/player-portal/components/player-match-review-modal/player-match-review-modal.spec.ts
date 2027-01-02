import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { PlayerPortalService } from '../../services/player-portal.service';
import { PlayerMatchReviewModal } from './player-match-review-modal';

describe('PlayerMatchReviewModal (SPEC-040 / TAM-9)', () => {
  let fixture: ComponentFixture<PlayerMatchReviewModal>;
  let component: PlayerMatchReviewModal;
  const confirmMatchProposal = vi.fn().mockReturnValue(of({ proposal: {}, officialResult: {} }));
  const disputeMatchProposal = vi.fn().mockReturnValue(of({ proposalKey: 1, status: 'DISPUTED' }));

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [PlayerMatchReviewModal],
      providers: [
        { provide: PlayerPortalService, useValue: { confirmMatchProposal, disputeMatchProposal } },
        { provide: ToastService, useValue: { success: vi.fn(), info: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayerMatchReviewModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 1);
    fixture.componentRef.setInput('matchKey', 50);
    fixture.componentRef.setInput('slot1Label', 'Carlos');
    fixture.componentRef.setInput('slot2Label', 'Luis');
    fixture.componentRef.setInput('proposal', {
      proposalKey: 9,
      matchKey: 50,
      proposerSlot: 1,
      proposedByName: 'Carlos',
      proposedStatus: 'COMPLETED',
      proposedWinnerSlot: 1,
      proposedSets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 }],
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
    fixture.detectChanges();
  });

  it('confirms proposed result on 1 click', () => {
    component.confirm();
    expect(confirmMatchProposal).toHaveBeenCalledWith(1, 50);
  });

  it('requires dispute reason and validates optional counter-score before sending', () => {
    component.disputeMode.set(true);
    fixture.detectChanges();

    component.submitDispute();
    expect(disputeMatchProposal).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('motivo');

    component.disputeReason.set('Fue 4-6');
    component.includeCounter.set(true);

    // Tied set without TB should fail validation
    component.counterSets.set([{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 6 }]);
    component.submitDispute();
    expect(disputeMatchProposal).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('empatado');

    // Valid counter score succeeds
    component.counterSets.set([{ setNumber: 1, gamesPlayerOne: 4, gamesPlayerTwo: 6 }]);
    component.submitDispute();
    expect(disputeMatchProposal).toHaveBeenCalledWith(
      1,
      50,
      expect.objectContaining({
        disputeReason: 'Fue 4-6',
        counterResult: expect.objectContaining({
          status: 'COMPLETED',
          sets: [expect.objectContaining({ gamesPlayerOne: 4, gamesPlayerTwo: 6 })],
        }),
      }),
    );
  });

  it('enforces mutual exclusion between TB and STB in counter-score sets', () => {
    component.onCounterTieBreakToggle(0, true);
    expect(component.counterSets()[0].tieBreak).toBe(true);
    expect(component.counterSets()[0].superTieBreak).toBe(false);

    component.onCounterSuperTieBreakToggle(0, true);
    expect(component.counterSets()[0].superTieBreak).toBe(true);
    expect(component.counterSets()[0].tieBreak).toBe(false);
  });
});
