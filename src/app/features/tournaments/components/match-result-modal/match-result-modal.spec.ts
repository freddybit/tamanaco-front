import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ClubService } from '../../../../shared/services/club.service';
import { VenueService } from '../../../../shared/services/venue.service';
import type { Club } from '../../../../shared/models/club.model';
import type { HeadquartersItem, PitchItem } from '../../../../shared/models/venue.model';
import { MatchResultModal } from './match-result-modal';
import { TournamentsService } from '../../services/tournaments.service';
import type { MatchNode } from '../../models/tournament.model';

describe('MatchResultModal (SPEC-034 / TAM-19)', () => {
  let fixture: ComponentFixture<MatchResultModal>;
  let component: MatchResultModal;
  let recordMatchResult: ReturnType<typeof vi.fn>;
  let scheduleMatch: ReturnType<typeof vi.fn>;
  let rescheduleMatch: ReturnType<typeof vi.fn>;
  let getHeadquarters: ReturnType<typeof vi.fn>;
  let getPitches: ReturnType<typeof vi.fn>;
  let getClubs: ReturnType<typeof vi.fn>;

  const mockClubs: Club[] = [{ clubKey: 10, clubName: 'Club Tamanaco', Place_placeKey: 1 }];
  const mockHeadquarters: HeadquartersItem[] = [
    { headquartersKey: 5, name: 'Sede Principal', address: 'Av. Principal', place_placeKey: 1 },
  ];
  const mockPitches: PitchItem[] = [
    {
      pitchKey: 101,
      pitchNumber: 1,
      description: 'Cancha Central HQ',
      place_placeKey: 1,
      club_clubKey: null,
      headquarters_headquartersKey: 5,
      headquarters: { headquartersKey: 5, name: 'Sede Principal' },
    },
    {
      pitchKey: 202,
      pitchNumber: 2,
      description: 'Cancha Club 2',
      place_placeKey: 1,
      club_clubKey: 10,
      headquarters_headquartersKey: null,
      club: { clubKey: 10, clubName: 'Club Tamanaco' },
    },
  ];

  const doublesMatch: MatchNode = {
    matchKey: 20,
    stageKey: 5,
    roundNumber: 1,
    matchOrder: 1,
    isBye: false,
    isWalkover: false,
    isRetired: false,
    status: 'PENDING',
    pitchKey: 101,
    pitchName: 'Cancha Central HQ',
    matchDate: '2027-01-10',
    matchTime: '18:30:00',
    scheduleStatus: 'PENDING_CONFIRMATION',
    scheduledAt: new Date().toISOString(),
    slot1ConfirmedAt: new Date().toISOString(),
    slot2ConfirmedAt: null,
    slot1RescheduleCount: 2,
    slot2RescheduleCount: 1,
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
    scheduleMatch = vi.fn().mockReturnValue(
      of({
        matchKey: 20,
        pitchKey: 202,
        pitchName: 'Cancha Club 2',
        matchDate: '2027-01-12',
        matchTime: '19:00',
        scheduleStatus: 'PENDING_CONFIRMATION',
        scheduledAt: new Date().toISOString(),
        slot1ConfirmedAt: null,
        slot2ConfirmedAt: null,
        slot1RescheduleCount: 2,
        slot2RescheduleCount: 1,
      }),
    );
    rescheduleMatch = vi.fn().mockReturnValue(
      of({
        matchKey: 20,
        pitchKey: null,
        pitchName: null,
        matchDate: null,
        matchTime: null,
        scheduleStatus: null,
        scheduledAt: null,
        slot1ConfirmedAt: null,
        slot2ConfirmedAt: null,
        slot1RescheduleCount: 3,
        slot2RescheduleCount: 1,
        status: 'PENDING',
        reason: 'SLOT_1',
        counterIncremented: true,
      }),
    );
    getHeadquarters = vi.fn().mockReturnValue(of(mockHeadquarters));
    getPitches = vi.fn().mockReturnValue(of(mockPitches));
    getClubs = vi.fn().mockReturnValue(of(mockClubs));

    await TestBed.configureTestingModule({
      imports: [MatchResultModal],
      providers: [
        {
          provide: TournamentsService,
          useValue: {
            recordMatchResult,
            scheduleMatch,
            rescheduleMatch,
            updateManualMatch: vi.fn().mockReturnValue(of({})),
          },
        },
        { provide: ClubService, useValue: { findAll: getClubs } },
        { provide: VenueService, useValue: { getHeadquarters, getPitches } },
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

  it('separates Programación and Resultado into independent tabs (TAM-19)', () => {
    const el = fixture.nativeElement as HTMLElement;
    const tabs = Array.from(el.querySelectorAll('nav.modal-tabs [role="tab"]')) as HTMLButtonElement[];
    expect(tabs.map((t) => t.textContent?.trim())).toEqual(['Programación', 'Resultado']);

    // Default Resultado tab has no scheduling fields
    expect(el.querySelector('app-match-schedule-tab')).toBeNull();
    expect(el.querySelector('.result-form')).toBeTruthy();

    // Switch to Programación tab: no score/sets form
    tabs[0].click();
    fixture.detectChanges();

    expect(el.querySelector('app-match-schedule-tab')).toBeTruthy();
    expect(el.querySelector('.result-form')).toBeNull();
    expect(el.textContent).toContain('Pendiente de confirmación');
    expect(el.textContent).toContain('Reprog.: 2');
    expect(el.textContent).toContain('Reprog.: 1');
    expect(el.textContent).toContain('Reprogramar por Ana Gil / Luis Paz');
    expect(el.textContent).toContain('Reprogramar por Juan Soto / María Pérez');
    expect(el.textContent).toContain('Reprogramar por Tamanaco');
  });

  it('filters pitches by XOR origin (Sede vs Club) and saves schedule payload (TAM-19)', () => {
    const el = fixture.nativeElement as HTMLElement;
    const savedSpy = vi.fn();
    component.saved.subscribe(savedSpy);

    component.activeTab.set('schedule');
    fixture.detectChanges();

    // Initial pitch 101 belongs to HQ 5 -> only HQ pitch in select
    const pitchSelect = () =>
      el.querySelector('select[aria-label="Seleccionar cancha"]') as HTMLSelectElement;
    expect(Array.from(pitchSelect().options).map((o) => o.text.trim())).toContain('Cancha Central HQ');
    expect(Array.from(pitchSelect().options).map((o) => o.text.trim())).not.toContain('Cancha Club 2');

    // Switch origin to Club
    const clubRadio = Array.from(
      el.querySelectorAll('.origin-pills [role="radio"]'),
    ).find((b) => b.textContent?.includes('Club')) as HTMLButtonElement;
    clubRadio.click();
    fixture.detectChanges();

    const clubSelect = el.querySelector('select[aria-label="Seleccionar club"]') as HTMLSelectElement;
    clubSelect.value = '10';
    clubSelect.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(Array.from(pitchSelect().options).map((o) => o.text.trim())).toContain('Cancha Club 2');
    expect(Array.from(pitchSelect().options).map((o) => o.text.trim())).not.toContain('Cancha Central HQ');

    pitchSelect().value = '202';
    pitchSelect().dispatchEvent(new Event('change'));
    const dateInput = el.querySelector('input[aria-label="Fecha del partido"]') as HTMLInputElement;
    dateInput.value = '2027-01-12';
    dateInput.dispatchEvent(new Event('input'));
    const timeInput = el.querySelector('input[aria-label="Hora del partido"]') as HTMLInputElement;
    timeInput.value = '19:00';
    timeInput.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const submitBtn = el.querySelector('button[type="submit"]') as HTMLButtonElement;
    submitBtn.click();
    fixture.detectChanges();

    expect(scheduleMatch).toHaveBeenCalledWith(2, 20, {
      pitchKey: 202,
      matchDate: '2027-01-12',
      matchTime: '19:00',
    });
    expect(savedSpy).toHaveBeenCalledTimes(1);
  });

  it('triggers rescheduleMatch for SLOT_1, SLOT_2 and CLUB (TAM-19)', () => {
    const el = fixture.nativeElement as HTMLElement;
    component.activeTab.set('schedule');
    fixture.detectChanges();

    const buttons = Array.from(el.querySelectorAll('.resched-actions button')) as HTMLButtonElement[];
    expect(buttons).toHaveLength(3);

    buttons[0].click();
    expect(rescheduleMatch).toHaveBeenCalledWith(2, 20, 'SLOT_1');

    buttons[1].click();
    expect(rescheduleMatch).toHaveBeenCalledWith(2, 20, 'SLOT_2');

    buttons[2].click();
    expect(rescheduleMatch).toHaveBeenCalledWith(2, 20, 'CLUB');
  });

  it('shows catalog error with retry when loading venues fails (TAM-19)', () => {
    getPitches.mockReturnValueOnce(throwError(() => ({ error: { message: 'Error cargando canchas' } })));
    component.activeTab.set('schedule');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Error cargando canchas');
    expect(el.textContent).toContain('Reintentar');
  });
});
