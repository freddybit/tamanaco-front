import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { TournamentsService } from '../../services/tournaments.service';
import { TournamentDisputesBoard } from './tournament-disputes-board';

describe('TournamentDisputesBoard (SPEC-040)', () => {
  let fixture: ComponentFixture<TournamentDisputesBoard>;
  const resolveDispute = vi.fn().mockReturnValue(of({ proposal: {}, officialResult: {} }));

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [TournamentDisputesBoard],
      providers: [
        {
          provide: TournamentsService,
          useValue: {
            getTournamentDisputes: vi.fn().mockReturnValue(
              of([
                {
                  proposalKey: 9,
                  matchKey: 50,
                  stageKey: 1,
                  stageName: 'Grupo A',
                  roundNumber: 1,
                  slot1Label: 'Carlos',
                  slot2Label: 'Luis',
                  proposerSlot: 1,
                  proposedByName: 'Carlos',
                  proposedStatus: 'COMPLETED',
                  proposedWinnerSlot: 1,
                  proposedSets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 }],
                  status: 'DISPUTED',
                  respondedByName: 'Luis',
                  respondedAt: '2026-12-29T18:00:00Z',
                  disputeReason: 'Fue 4-6',
                  counterStatus: 'COMPLETED',
                  counterWinnerSlot: 2,
                  counterSets: [{ setNumber: 1, gamesPlayerOne: 4, gamesPlayerTwo: 6 }],
                  hasCounterResult: true,
                  resolvedByName: null,
                  resolvedAt: null,
                  resolutionSource: null,
                  adminNote: null,
                  createdAt: null,
                  updatedAt: null,
                },
              ]),
            ),
            resolveDispute,
          },
        },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(TournamentDisputesBoard);
    fixture.componentRef.setInput('tourKey', 1);
    fixture.componentRef.setInput('canResolve', true);
    fixture.detectChanges();
  });

  it('renders Version A vs B and resolves ACCEPT_COUNTER', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Versión A');
    expect(el.textContent).toContain('Versión B');
    expect(el.textContent).toContain('Fue 4-6');

    const btns = Array.from(el.querySelectorAll('footer button')) as HTMLButtonElement[];
    btns.find((b) => b.textContent?.includes('Aceptar versión B'))?.click();
    expect(resolveDispute).toHaveBeenCalledWith(1, 9, { mode: 'ACCEPT_COUNTER', adminNote: undefined });
  });
});
