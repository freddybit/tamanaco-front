import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { VenueService } from '../../../../shared/services/venue.service';
import type { PitchItem } from '../../../../shared/models/venue.model';
import type { PlayerTournamentView } from '../../../tournaments/models/tournament.model';
import { PlayerPortalService } from '../../services/player-portal.service';
import { extractUpcomingMatches, PortalPendingResults } from './portal-pending-results';

const baseProposal = {
  proposalKey: 9,
  matchKey: 55,
  proposerSlot: 1 as const,
  proposedByName: 'Carlos',
  proposedStatus: 'COMPLETED' as const,
  proposedWinnerSlot: 1 as const,
  proposedSets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 }],
  status: 'PENDING_CONFIRMATION' as const,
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
};

const sampleTournaments: PlayerTournamentView[] = [
  {
    tourKey: 1,
    tourName: 'Copa Primavera',
    tourDescription: null,
    status: 'IN_PROGRESS',
    modality: 'SINGLES',
    startDate: null,
    endDate: null,
    categoryName: '3ra',
    myParticipationKey: 100,
    myLabel: 'Luis',
    links: [],
    standings: [],
    stages: [
      {
        tournamentStageKey: 10,
        stageName: 'Grupo A',
        tournamentStageType: 'GROUP',
        stageOrder: 1,
        format: 'ROUND_ROBIN',
        controlMode: 'AUTO',
        status: 'IN_PROGRESS',
        stageConfig: {},
        tournament_tourKey: 1,
        parentStageKey: null,
        topologicalLevel: 0,
        participants: [],
        matches: [
          {
            matchKey: 55, // has active proposal -> should be excluded from upcoming
            stageKey: 10,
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
              { slotNumber: 1, participationKey: 200, label: 'Carlos', seedNumber: null, entryType: null },
              { slotNumber: 2, participationKey: 100, label: 'Luis', seedNumber: null, entryType: null },
            ],
            sets: [],
          },
          {
            matchKey: 77,
            stageKey: 10,
            roundNumber: 2,
            matchOrder: 1,
            isBye: false,
            isWalkover: false,
            isRetired: false,
            status: 'IN_PROGRESS',
            scheduledAt: '2027-01-05T15:00:00Z',
            pitchName: 'Cancha 2',
            nextWinnerMatchKey: null,
            nextWinnerSlot: null,
            nextLoserMatchKey: null,
            nextLoserSlot: null,
            winnerParticipationKey: null,
            slots: [
              { slotNumber: 1, participationKey: 100, label: 'Luis', seedNumber: null, entryType: null },
              { slotNumber: 2, participationKey: 300, label: 'Pedro', seedNumber: null, entryType: null },
            ],
            sets: [],
          },
        ],
      },
    ],
  },
  {
    tourKey: 2,
    tourName: 'Open Verano',
    tourDescription: null,
    status: 'IN_PROGRESS',
    modality: 'SINGLES',
    startDate: null,
    endDate: null,
    categoryName: '2da',
    myParticipationKey: 500,
    myLabel: 'Luis',
    links: [],
    standings: [],
    stages: [
      {
        tournamentStageKey: 20,
        stageName: 'Cuartos',
        tournamentStageType: 'KNOCKOUT',
        stageOrder: 1,
        format: 'SINGLE_ELIMINATION',
        controlMode: 'AUTO',
        status: 'IN_PROGRESS',
        stageConfig: {},
        tournament_tourKey: 2,
        parentStageKey: null,
        topologicalLevel: 0,
        participants: [],
        matches: [
          {
            matchKey: 88,
            stageKey: 20,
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
              { slotNumber: 1, participationKey: 500, label: 'Luis', seedNumber: null, entryType: null },
              { slotNumber: 2, participationKey: null, label: 'Por definir', seedNumber: null, entryType: null },
            ],
            sets: [],
          },
        ],
      },
    ],
  },
];

describe('PortalPendingResults (SPEC-040 / TAM-9)', () => {
  let fixture: ComponentFixture<PortalPendingResults>;
  let component: PortalPendingResults;
  let getPendingResults: ReturnType<typeof vi.fn>;
  let getMyTournamentsDetailed: ReturnType<typeof vi.fn>;
  let respondMatchSchedule: ReturnType<typeof vi.fn>;
  let getPitches: ReturnType<typeof vi.fn>;

  const mockPitches: PitchItem[] = [
    {
      pitchKey: 2,
      pitchNumber: 2,
      description: 'Cancha 2',
      place_placeKey: 1,
      club_clubKey: null,
      headquarters_headquartersKey: 5,
      headquarters: { headquartersKey: 5, name: 'Sede Principal' },
    },
  ];

  beforeEach(async () => {
    getPendingResults = vi.fn().mockReturnValue(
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
            proposal: baseProposal,
          },
        ],
        submittedByMe: [],
        disputed: [],
        totalActionable: 1,
      }),
    );
    getMyTournamentsDetailed = vi.fn().mockReturnValue(of(sampleTournaments));
    respondMatchSchedule = vi.fn().mockReturnValue(
      of({
        matchKey: 77,
        pitchKey: 2,
        pitchName: 'Cancha 2',
        matchDate: '2027-01-10',
        matchTime: '18:00',
        scheduleStatus: 'PENDING_CONFIRMATION',
        scheduledAt: new Date().toISOString(),
        slot1ConfirmedAt: new Date().toISOString(),
        slot2ConfirmedAt: null,
        slot1RescheduleCount: 0,
        slot2RescheduleCount: 0,
        respondedBySlot: 1,
        action: 'CONFIRM',
      }),
    );
    getPitches = vi.fn().mockReturnValue(of(mockPitches));

    await TestBed.configureTestingModule({
      imports: [PortalPendingResults],
      providers: [
        provideRouter([]),
        {
          provide: PlayerPortalService,
          useValue: {
            getPendingResults,
            getMyTournamentsDetailed,
            respondMatchSchedule,
            cancelMatchProposal: vi.fn().mockReturnValue(of({ cancelled: true, proposalKey: 9 })),
          },
        },
        { provide: VenueService, useValue: { getPitches } },
        { provide: ToastService, useValue: { success: vi.fn(), info: vi.fn(), error: vi.fn() } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalPendingResults);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('extracts upcoming matches excluding matches with active proposals', () => {
    const items = extractUpcomingMatches(sampleTournaments, new Set([55]));
    expect(items.map((i) => i.matchKey)).toEqual([77, 88]);
    expect(items[0].hasBothSlots).toBe(true);
    expect(items[1].hasBothSlots).toBe(false);
  });

  it('renders awaiting confirmation card on Resultados tab and zero PDF buttons', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(component.activeTab()).toBe('results');
    expect(text).toContain('Esperando tu confirmación');
    expect(text).toContain('Copa Primavera');
    expect(text).toContain('Carlos vs Luis');
    expect(text).toContain('Revisar y confirmar');
    expect(text.toLowerCase()).not.toContain('pdf');
  });

  it('switches to Por jugar tab, filters by tournament, and opens report modal', () => {
    component.selectTab('to-play');
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('EN JUEGO AHORA');
    expect(text).toContain('Luis vs Pedro');
    expect(text).toContain('Cancha 2');
    expect(text).toContain('Rival por definir');

    component.selectTournamentFilter(2);
    fixture.detectChanges();
    expect(component.filteredUpcomingMatches().map((m) => m.matchKey)).toEqual([88]);

    component.selectTournamentFilter(null);
    component.openReportUpcoming(component.filteredUpcomingMatches()[0]);
    expect(component.reportModalOpen()).toBe(true);
    expect(component.reportMatchKey()).toBe(77);
  });

  it('shows error state when both endpoints fail', () => {
    getPendingResults.mockReturnValue(throwError(() => ({ error: { message: 'Fallo de red' } })));
    getMyTournamentsDetailed.mockReturnValue(throwError(() => ({ error: { message: 'Fallo' } })));

    component.loadData();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Fallo de red');
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Fallo de red');
  });

  it('shows empty state when no pending results or upcoming matches exist', () => {
    getPendingResults.mockReturnValue(
      of({ awaitingMyConfirmation: [], submittedByMe: [], disputed: [], totalActionable: 0 }),
    );
    getMyTournamentsDetailed.mockReturnValue(of([]));

    component.loadData();
    fixture.detectChanges();

    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Sin partidos por jugar');
  });

  it('shows venue/pitch/date/time and Confirmar / No confirmo within 24h window (TAM-19)', () => {
    const recentIso = new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString();
    const tournaments: PlayerTournamentView[] = [
      {
        ...sampleTournaments[0],
        stages: [
          {
            ...sampleTournaments[0].stages[0],
            matches: [
              {
                ...sampleTournaments[0].stages[0].matches[1],
                matchKey: 77,
                pitchKey: 2,
                pitchName: 'Cancha 2',
                matchDate: '2027-01-10',
                matchTime: '18:00:00',
                scheduleStatus: 'PENDING_CONFIRMATION',
                scheduledAt: recentIso,
                slot1ConfirmedAt: null,
                slot2ConfirmedAt: null,
              },
            ],
          },
        ],
      },
    ];
    getPendingResults.mockReturnValue(
      of({ awaitingMyConfirmation: [], submittedByMe: [], disputed: [], totalActionable: 0 }),
    );
    getMyTournamentsDetailed.mockReturnValue(of(tournaments));
    component.selectTab('to-play');
    component.loadData();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Sede Principal');
    expect(el.textContent).toContain('Cancha 2');
    expect(el.textContent).toContain('10/01/2027');
    expect(el.textContent).toContain('18:00');
    expect(el.textContent).toContain('Pendiente de confirmación');

    const confirmBtn = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'Confirmar',
    ) as HTMLButtonElement;
    const declineBtn = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'No confirmo',
    ) as HTMLButtonElement;
    expect(confirmBtn).toBeTruthy();
    expect(declineBtn).toBeTruthy();

    confirmBtn.click();
    expect(respondMatchSchedule).toHaveBeenCalledWith(1, 77, 'CONFIRM');

    // Simulate player already confirmed -> hides buttons
    tournaments[0].stages[0].matches[0].slot1ConfirmedAt = new Date().toISOString();
    component.loadData();
    fixture.detectChanges();
    expect(el.textContent).toContain('Confirmaste · Esperando rival');
    expect(
      Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Confirmar'),
    ).toBe(false);
  });

  it('hides Confirmar / No confirmo after 24h auto-confirmation window (TAM-19)', () => {
    const expiredIso = new Date(Date.now() - 26 * 60 * 60 * 1000).toISOString();
    const tournaments: PlayerTournamentView[] = [
      {
        ...sampleTournaments[0],
        stages: [
          {
            ...sampleTournaments[0].stages[0],
            matches: [
              {
                ...sampleTournaments[0].stages[0].matches[1],
                matchKey: 77,
                pitchKey: 2,
                pitchName: 'Cancha 2',
                matchDate: '2027-01-10',
                matchTime: '18:00:00',
                scheduleStatus: 'PENDING_CONFIRMATION',
                scheduledAt: expiredIso,
                slot1ConfirmedAt: null,
                slot2ConfirmedAt: null,
              },
            ],
          },
        ],
      },
    ];
    getPendingResults.mockReturnValue(
      of({ awaitingMyConfirmation: [], submittedByMe: [], disputed: [], totalActionable: 0 }),
    );
    getMyTournamentsDetailed.mockReturnValue(of(tournaments));
    component.selectTab('to-play');
    component.loadData();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Horario confirmado');
    expect(
      Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Confirmar'),
    ).toBe(false);
    expect(
      Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'No confirmo'),
    ).toBe(false);
  });
});
