import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import type { PortalTournamentDetail as PortalDetailModel } from '../../../../shared/models/player-portal.model';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { VenueService } from '../../../../shared/services/venue.service';
import { PlayerPortalService } from '../../services/player-portal.service';
import { PortalTournamentDetail } from './portal-tournament-detail';

const MOCK_DETAIL: PortalDetailModel = {
  tournament: {
    tourKey: 7,
    tourName: 'Copa Primavera',
    tourDescription: 'Torneo oficial',
    status: 'IN_PROGRESS',
    modality: 'SINGLES',
    startDate: '2026-06-01T00:00:00Z',
    endDate: '2026-06-15T00:00:00Z',
    logo: '',
    banner: null,
    sponsorImage: null,
    logoUrl: null,
    bannerUrl: null,
    sponsorImageUrl: null,
    primaryColor: '#1E3A8A',
    secondaryColor: '#0EA5E9',
    tertiaryColor: '#10B981',
    categoryName: '2da Categoría',
    participantsCount: 2,
    isEnrolled: true,
    myParticipationKey: 1,
    myLabel: 'Carlos Mendoza',
  },
  isEnrolled: true,
  myParticipationKey: 1,
  participations: [
    { partKey: 1, label: 'Carlos Mendoza', players: [{ profileKey: 10, fullName: 'Carlos Mendoza', photoUrl: null }] },
    { partKey: 2, label: 'Luis Díaz', players: [{ profileKey: 20, fullName: 'Luis Díaz', photoUrl: null }] },
  ],
  graph: {
    stages: [
      {
        tournamentStageKey: 100,
        stageName: 'Fase de Grupos',
        tournamentStageType: 'GROUPS',
        stageOrder: 1,
        format: 'ROUND_ROBIN',
        controlMode: 'AUTO',
        status: 'IN_PROGRESS',
        stageConfig: {},
        tournament_tourKey: 7,
        parentStageKey: null,
        topologicalLevel: 0,
        participants: [],
        matches: [],
      },
      {
        tournamentStageKey: 101,
        stageName: 'Grupo A',
        tournamentStageType: 'GROUP',
        stageOrder: 1,
        format: 'ROUND_ROBIN',
        controlMode: 'AUTO',
        status: 'IN_PROGRESS',
        stageConfig: {},
        tournament_tourKey: 7,
        parentStageKey: 100,
        topologicalLevel: 1,
        participants: [],
        matches: [
          {
            matchKey: 55,
            stageKey: 101,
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
            slots: [
              { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza', seedNumber: 1, entryType: null },
              { slotNumber: 2, participationKey: 2, label: 'Luis Díaz', seedNumber: 2, entryType: null },
            ],
            sets: [
              { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
              { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 2 },
            ],
          },
        ],
      },
    ],
    links: [],
  },
  standingsByStage: [
    {
      stageKey: 100,
      stageName: 'Fase de Grupos',
      appliedTiebreakers: ['POINTS'],
      advanceCount: 1,
      bestRunnersUpCount: 0,
      bestRunnersUp: [],
      groups: [
        {
          groupStageKey: 101,
          groupName: 'Grupo A',
          rows: [
            {
              participationKey: 1,
              groupStageKey: 101,
              groupName: 'Grupo A',
              label: 'Carlos Mendoza',
              seedNumber: 1,
              position: 1,
              played: 1,
              won: 1,
              lost: 0,
              winPct: 100,
              walkoverWins: 0,
              walkoverLosses: 0,
              setsPlayed: 2,
              setsWon: 2,
              setsLost: 0,
              setsDiff: 2,
              setsWinPct: 100,
              gamesPlayed: 18,
              gamesWon: 12,
              gamesLost: 6,
              gamesDiff: 6,
              gamesWinPct: 66.7,
              points: 3,
              rankingPoints: 1,
              manualTiebreakRank: null,
              qualified: true,
              qualifiedVia: null,
              isTied: false,
            },
            {
              participationKey: 2,
              groupStageKey: 101,
              groupName: 'Grupo A',
              label: 'Luis Díaz',
              seedNumber: 2,
              position: 2,
              played: 1,
              won: 0,
              lost: 1,
              winPct: 0,
              walkoverWins: 0,
              walkoverLosses: 0,
              setsPlayed: 2,
              setsWon: 0,
              setsLost: 2,
              setsDiff: -2,
              setsWinPct: 0,
              gamesPlayed: 18,
              gamesWon: 6,
              gamesLost: 12,
              gamesDiff: -6,
              gamesWinPct: 33.3,
              points: 1,
              rankingPoints: 2,
              manualTiebreakRank: null,
              qualified: false,
              qualifiedVia: null,
              isTied: false,
            },
          ],
        },
      ],
    },
  ],
  globalStandings: null,
  myMatches: [],
};

describe('PortalTournamentDetail (themed tables, matrix & match modal)', () => {
  let fixture: ComponentFixture<PortalTournamentDetail>;
  let respondMatchSchedule: ReturnType<typeof vi.fn>;
  let getPortalTournamentDetail: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    respondMatchSchedule = vi.fn().mockReturnValue(of({}));
    getPortalTournamentDetail = vi.fn().mockReturnValue(of(MOCK_DETAIL));
    await TestBed.configureTestingModule({
      imports: [PortalTournamentDetail],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { snapshot: { paramMap: convertToParamMap({ tourKey: '7' }) } },
        },
        {
          provide: PlayerPortalService,
          useValue: {
            getPortalTournamentDetail,
            getPortalParticipantStats: vi.fn(),
            respondMatchSchedule,
          },
        },
        {
          provide: VenueService,
          useValue: {
            getPitches: vi.fn().mockReturnValue(
              of([
                {
                  pitchKey: 3,
                  pitchNumber: 3,
                  description: 'Cancha 3',
                  place_placeKey: 1,
                  club_clubKey: 9,
                  headquarters_headquartersKey: null,
                  club: { clubKey: 9, clubName: 'Club Tamanaco' },
                },
              ]),
            ),
          },
        },
        {
          provide: StorageUploadService,
          useValue: { extractManagedObjectKey: () => null, getMediaBlob: vi.fn() },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalTournamentDetail);
    fixture.detectChanges();
  });

  it('renders themed group standings, cross-matrix, and match table with zero PDF buttons', () => {
    fixture.componentInstance.activeTab.set('groups');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.tour-themed-card')).toBeTruthy();
    expect(el.querySelector('.tour-mx-table')).toBeTruthy();
    expect(el.querySelector('.tour-matches-table')).toBeTruthy();
    expect(el.textContent).toContain('Matriz cruzada');
    expect(el.textContent).toContain('Partidos (1)');
    expect(el.textContent?.toLowerCase()).not.toContain('pdf');
  });

  it('opens read-only match detail modal when clicking a matrix cell or match row', () => {
    fixture.componentInstance.activeTab.set('groups');
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const mxBtn = el.querySelector<HTMLButtonElement>('.tour-mx-btn');
    expect(mxBtn).toBeTruthy();
    mxBtn!.click();
    fixture.detectChanges();

    expect(el.textContent).toContain('Detalle del partido');
    expect(el.textContent).toContain('Ganador: Carlos Mendoza');
    expect(el.textContent).toContain('12');

    fixture.componentInstance.closeMatchDetail();
    fixture.detectChanges();

    const matchRow = el.querySelector<HTMLTableRowElement>('.match-tr');
    expect(matchRow).toBeTruthy();
    matchRow!.click();
    fixture.detectChanges();
    expect(el.textContent).toContain('Ganador: Carlos Mendoza');
  });

  it('allows flyer download only for enrolled player non-BYE matches with both slots (SPEC-041)', () => {
    const cmp = fixture.componentInstance;
    const ownMatch = MOCK_DETAIL.graph.stages[1].matches[0];
    expect(cmp.canDownloadMatchFlyer(ownMatch)).toBe(true);
    expect(cmp.canDownloadMatchFlyer({ ...ownMatch, isBye: true, status: 'BYE' })).toBe(false);
    expect(
      cmp.canDownloadMatchFlyer({
        ...ownMatch,
        slots: [
          ownMatch.slots[0],
          { slotNumber: 2, participationKey: null, label: 'Por definir', seedNumber: null, entryType: null },
        ],
      }),
    ).toBe(false);
    expect(
      cmp.canDownloadMatchFlyer({
        ...ownMatch,
        slots: [
          { slotNumber: 1, participationKey: 2, label: 'Luis Díaz', seedNumber: 2, entryType: null },
          { slotNumber: 2, participationKey: 3, label: 'Otro Jugador', seedNumber: 3, entryType: null },
        ],
      }),
    ).toBe(false);
  });

  it('defaults enrolled players to my-matches and orders tabs properly (TAM-10)', () => {
    expect(fixture.componentInstance.activeTab()).toBe('my-matches');
    const labels = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('nav.ui-tabs button.ui-tab'),
    ).map((btn) => btn.textContent?.trim() ?? '');

    expect(labels.length).toBe(5);
    expect(labels[0]).toContain('Mis Partidos');
    expect(labels[1]).toBe('Grupos');
    expect(labels[2]).toBe('Tabla General');
    expect(labels[3]).toBe('Llaves');
    expect(labels[4]).toContain('Inscritos');
  });

  it('defaults non-enrolled players to groups and omits my-matches tab (TAM-10)', async () => {
    const notEnrolledDetail: PortalDetailModel = {
      ...MOCK_DETAIL,
      isEnrolled: false,
      myParticipationKey: null,
      myMatches: [],
      tournament: {
        ...MOCK_DETAIL.tournament,
        isEnrolled: false,
        myParticipationKey: null,
        myLabel: null,
      },
    };

    await TestBed.resetTestingModule()
      .configureTestingModule({
        imports: [PortalTournamentDetail],
        providers: [
          provideRouter([]),
          {
            provide: ActivatedRoute,
            useValue: { snapshot: { paramMap: convertToParamMap({ tourKey: '7' }) } },
          },
          {
            provide: PlayerPortalService,
            useValue: {
              getPortalTournamentDetail: vi.fn().mockReturnValue(of(notEnrolledDetail)),
              getPortalParticipantStats: vi.fn(),
              respondMatchSchedule: vi.fn(),
            },
          },
          {
            provide: VenueService,
            useValue: { getPitches: vi.fn().mockReturnValue(of([])) },
          },
          {
            provide: StorageUploadService,
            useValue: { extractManagedObjectKey: () => null, getMediaBlob: vi.fn() },
          },
          {
            provide: ToastService,
            useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
          },
        ],
      })
      .compileComponents();

    const f = TestBed.createComponent(PortalTournamentDetail);
    f.detectChanges();

    expect(f.componentInstance.activeTab()).toBe('groups');
    const labels = Array.from(
      (f.nativeElement as HTMLElement).querySelectorAll('nav.ui-tabs button.ui-tab'),
    ).map((btn) => btn.textContent?.trim() ?? '');

    expect(labels.length).toBe(4);
    expect(labels[0]).toBe('Grupos');
    expect(labels[1]).toBe('Tabla General');
    expect(labels[2]).toBe('Llaves');
    expect(labels[3]).toContain('Inscritos');
  });

  it('shows schedule info and Confirmar / No confirmo in Mis Partidos and hides them after response (TAM-19)', () => {
    const recentIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
    const detailWithSchedule: PortalDetailModel = {
      ...MOCK_DETAIL,
      myMatches: [
        {
          matchKey: 99,
          stageKey: 101,
          stageName: 'Grupo A',
          stageFormat: 'ROUND_ROBIN',
          roundNumber: 2,
          matchOrder: 1,
          isBye: false,
          isWalkover: false,
          isRetired: false,
          status: 'PENDING',
          mySlot: 1,
          pitchKey: 3,
          pitchName: 'Cancha 3',
          matchDate: '2027-01-15',
          matchTime: '17:30:00',
          scheduleStatus: 'PENDING_CONFIRMATION',
          scheduledAt: recentIso,
          slot1ConfirmedAt: null,
          slot2ConfirmedAt: null,
          nextWinnerMatchKey: null,
          nextWinnerSlot: null,
          nextLoserMatchKey: null,
          nextLoserSlot: null,
          winnerParticipationKey: null,
          slots: [
            { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza', seedNumber: 1, entryType: null },
            { slotNumber: 2, participationKey: 2, label: 'Luis Díaz', seedNumber: 2, entryType: null },
          ],
          sets: [],
        },
      ],
    };

    getPortalTournamentDetail.mockReturnValue(of(detailWithSchedule));
    fixture.componentInstance.loadDetail();
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Club Tamanaco');
    expect(el.textContent).toContain('Cancha 3');
    expect(el.textContent).toContain('15/01/2027');
    expect(el.textContent).toContain('17:30');
    expect(el.textContent).toContain('Pendiente de confirmación');

    const declineBtn = Array.from(el.querySelectorAll('button')).find(
      (b) => b.textContent?.trim() === 'No confirmo',
    ) as HTMLButtonElement;
    expect(declineBtn).toBeTruthy();

    declineBtn.click();
    expect(respondMatchSchedule).toHaveBeenCalledWith(7, 99, 'DECLINE');

    // Simulate declined status -> buttons hidden
    detailWithSchedule.myMatches[0].scheduleStatus = 'DECLINED';
    fixture.componentInstance.loadDetail();
    fixture.detectChanges();

    expect(el.textContent).toContain('Horario rechazado');
    expect(
      Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Confirmar'),
    ).toBe(false);
    expect(
      Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'No confirmo'),
    ).toBe(false);
  });
});
