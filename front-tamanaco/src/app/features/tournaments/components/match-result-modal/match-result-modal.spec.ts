import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MatchResultModal } from './match-result-modal';
import { TournamentsService } from '../../services/tournaments.service';
import type { MatchNode } from '../../models/tournament.model';

describe('MatchResultModal (SPEC-034)', () => {
  let fixture: ComponentFixture<MatchResultModal>;
  let component: MatchResultModal;
  let recordMatchResult: ReturnType<typeof vi.fn>;

  const doublesMatch: MatchNode = {
    matchKey: 20,
    stageKey: 5,
    roundNumber: 1,
    matchOrder: 1,
    isBye: false,
    isWalkover: false,
    isRetired: false,
    status: 'PENDING',
    nextWinnerMatchKey: null,
    nextWinnerSlot: null,
    nextLoserMatchKey: null,
    nextLoserSlot: null,
    winnerParticipationKey: null,
    slots: [
      { slotNumber: 1, participationKey: 201, label: 'Ana Gil / Luis Paz', seedNumber: 1, entryType: 'MANUAL' },
      { slotNumber: 2, participationKey: 202, label: 'Juan Soto / María Pérez', seedNumber: 2, entryType: 'MANUAL' },
    ],
    sets: [],
  };

  beforeEach(async () => {
    recordMatchResult = vi.fn().mockReturnValue(of({}));
    await TestBed.configureTestingModule({
      imports: [MatchResultModal],
      providers: [
        {
          provide: TournamentsService,
          useValue: {
            recordMatchResult,
            updateManualMatch: vi.fn().mockReturnValue(of({})),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MatchResultModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 2);
    fixture.componentRef.setInput('match', doublesMatch);
    fixture.detectChanges();
  });

  it('displays explicit Slot 1 and Slot 2 labels with full Doubles pair names and live winner preview', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Slot 1');
    expect(text).toContain('Ana Gil / Luis Paz');
    expect(text).toContain('Slot 2');
    expect(text).toContain('Juan Soto / María Pérez');
    expect(text).toContain('Ganador actual: Slot 1 — Ana Gil / Luis Paz');

    component.sets.set([
      { setNumber: 1, gamesPlayerOne: 4, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false },
      { setNumber: 2, gamesPlayerOne: 3, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false },
    ]);
    fixture.detectChanges();
    expect(component.computedWinner().slot).toBe(2);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain(
      'Ganador actual: Slot 2 — Juan Soto / María Pérez',
    );
  });

  it('shows selectable radio cards in WALKOVER mode and submits selected winnerSlot 2', () => {
    component.resultStatus.set('WALKOVER');
    fixture.detectChanges();

    const radios = (fixture.nativeElement as HTMLElement).querySelectorAll('[role="radio"]');
    expect(radios).toHaveLength(2);
    (radios[1] as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.winnerSlot()).toBe(2);
    expect(radios[1].getAttribute('aria-checked')).toBe('true');

    component.saveResult();
    expect(recordMatchResult).toHaveBeenCalledWith(2, 20, {
      status: 'WALKOVER',
      winnerSlot: 2,
      sets: [],
    });
  });

  it('warns when sets are tied in COMPLETED mode', () => {
    component.sets.set([
      { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4, tieBreak: false, superTieBreak: false },
      { setNumber: 2, gamesPlayerOne: 4, gamesPlayerTwo: 6, tieBreak: false, superTieBreak: false },
    ]);
    fixture.detectChanges();

    expect(component.computedWinner().isTie).toBe(true);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Empate en sets');
  });
});
