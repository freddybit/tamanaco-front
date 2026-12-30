import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { PlayerPortalService } from '../../services/player-portal.service';
import { PortalPendingResults } from './portal-pending-results';

describe('PortalPendingResults (SPEC-040)', () => {
  let fixture: ComponentFixture<PortalPendingResults>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalPendingResults],
      providers: [
        provideRouter([]),
        {
          provide: PlayerPortalService,
          useValue: {
            getPendingResults: vi.fn().mockReturnValue(
              of({
                awaitingMyConfirmation: [
                  {
                    tourKey: 1,
                    tourName: 'Copa Primavera',
                    modality: 'SINGLES',
                    stageName: 'Grupo A',
                    roundNumber: 1,
                    matchKey: 55,
                    matchStatus: 'PENDING',
                    mySlot: 2,
                    slot1Label: 'Carlos',
                    slot2Label: 'Luis',
                    proposal: {
                      proposalKey: 9,
                      matchKey: 55,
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
                    },
                  },
                ],
                submittedByMe: [],
                disputed: [],
                totalActionable: 1,
              }),
            ),
            cancelMatchProposal: vi.fn(),
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), info: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalPendingResults);
    fixture.detectChanges();
  });

  it('renders awaiting confirmation card and zero PDF buttons', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Esperando tu confirmación');
    expect(text).toContain('Copa Primavera');
    expect(text).toContain('Carlos vs Luis');
    expect(text).toContain('Revisar y confirmar');
    expect(text.toLowerCase()).not.toContain('pdf');
  });
});
