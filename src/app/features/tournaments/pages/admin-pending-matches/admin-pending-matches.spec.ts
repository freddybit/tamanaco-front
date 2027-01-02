import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { AuthService } from '../../../auth/services/auth.service';
import { AdminPendingMatchesResponse } from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { AdminPendingMatches } from './admin-pending-matches';

describe('AdminPendingMatches (TAM-13)', () => {
  let component: AdminPendingMatches;
  let fixture: ComponentFixture<AdminPendingMatches>;
  let permissions: string[];
  let tournamentsServiceMock: {
    getAdminPendingMatches: ReturnType<typeof vi.fn>;
    recordResult: ReturnType<typeof vi.fn>;
  };

  const mockResponse: AdminPendingMatchesResponse = {
    items: [
      {
        tourKey: 1,
        tourName: 'Copa Tamanaco',
        modality: 'SINGLES',
        branch: 'MALE',
        stageKey: 10,
        stageName: 'Grupo A',
        roundNumber: 1,
        matchOrder: 1,
        matchKey: 101,
        status: 'PENDING',
        isBye: false,
        isWalkover: false,
        isRetired: false,
        scheduledAt: '2027-01-03T14:00:00Z',
        pitchName: 'Cancha 1',
        slot1Label: 'Carlos Mendoza',
        slot2Label: 'Luis Gomez',
        slots: [
          { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza' },
          { slotNumber: 2, participationKey: 2, label: 'Luis Gomez' },
        ],
        sets: [],
        hasPendingProposal: true,
        proposalStatus: 'PENDING_CONFIRMATION',
        activeProposal: {
          proposalKey: 55,
          status: 'PENDING_CONFIRMATION',
          proposerSlot: 1,
          proposedByName: 'Carlos Mendoza',
          proposedStatus: 'COMPLETED',
          proposedWinnerSlot: 1,
          proposedSets: [
            { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
            { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 2 },
          ],
        },
      },
      {
        tourKey: 2,
        tourName: 'Abierto Femenino',
        modality: 'SINGLES',
        branch: 'FEMALE',
        stageKey: 20,
        stageName: 'Semifinal',
        roundNumber: 2,
        matchOrder: 1,
        matchKey: 202,
        status: 'PENDING',
        isBye: false,
        isWalkover: false,
        isRetired: false,
        scheduledAt: null,
        pitchName: null,
        slot1Label: 'Ana Perez',
        slot2Label: 'Sofia Rojas',
        slots: [
          { slotNumber: 1, participationKey: 3, label: 'Ana Perez' },
          { slotNumber: 2, participationKey: 4, label: 'Sofia Rojas' },
        ],
        sets: [],
        hasPendingProposal: false,
        proposalStatus: 'DISPUTED',
        activeProposal: {
          proposalKey: 66,
          status: 'DISPUTED',
          proposerSlot: 1,
          proposedByName: 'Ana Perez',
          proposedStatus: 'COMPLETED',
          proposedWinnerSlot: 1,
          proposedSets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 3 }],
          disputeReason: 'El segundo set terminó 6-4',
        },
      },
      {
        tourKey: 1,
        tourName: 'Copa Tamanaco',
        modality: 'SINGLES',
        branch: 'MALE',
        stageKey: 10,
        stageName: 'Grupo A',
        roundNumber: 2,
        matchOrder: 2,
        matchKey: 103,
        status: 'PENDING',
        isBye: false,
        isWalkover: false,
        isRetired: false,
        scheduledAt: null,
        pitchName: null,
        slot1Label: 'Diego Ruiz',
        slot2Label: 'Mario Silva',
        slots: [
          { slotNumber: 1, participationKey: 5, label: 'Diego Ruiz' },
          { slotNumber: 2, participationKey: 6, label: 'Mario Silva' },
        ],
        sets: [],
        hasPendingProposal: false,
        proposalStatus: null,
        activeProposal: null,
      },
    ],
    summary: {
      total: 3,
      pendingConfirmationCount: 1,
      disputedCount: 1,
      awaitingPlayCount: 1,
    },
    tournaments: [
      { tourKey: 1, tourName: 'Copa Tamanaco', pendingCount: 2, pendingConfirmationCount: 1 },
      { tourKey: 2, tourName: 'Abierto Femenino', pendingCount: 1, pendingConfirmationCount: 0 },
    ],
  };

  beforeEach(async () => {
    permissions = ['tournaments:read', 'matches:update'];
    tournamentsServiceMock = {
      getAdminPendingMatches: vi.fn().mockReturnValue(of(mockResponse)),
      recordResult: vi.fn().mockReturnValue(of({})),
    };

    await TestBed.configureTestingModule({
      imports: [AdminPendingMatches],
      providers: [
        provideRouter([]),
        { provide: TournamentsService, useValue: tournamentsServiceMock },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: AuthService, useValue: { hasPermission: (slug: string) => permissions.includes(slug) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminPendingMatches);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('loads pending matches distinguishing pending confirmation, disputed and awaiting play', () => {
    expect(tournamentsServiceMock.getAdminPendingMatches).toHaveBeenCalledWith(undefined);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Copa Tamanaco');
    expect(text).toContain('Abierto Femenino');
    expect(text).toContain('Por confirmar');
    expect(text).toContain('En disputa');
    expect(text).toContain('Pendiente');
    expect(text).toContain('6-4 6-2');
    expect(text).toContain('El segundo set terminó 6-4');
  });

  it('filters by tournament via API query param and preserves tournament facet options', () => {
    tournamentsServiceMock.getAdminPendingMatches.mockReturnValueOnce(
      of({
        items: [mockResponse.items[1]],
        summary: { total: 1, pendingConfirmationCount: 0, disputedCount: 1, awaitingPlayCount: 0 },
        tournaments: [mockResponse.tournaments[1]],
      }),
    );

    component.onTournamentFilterChange('2');
    fixture.detectChanges();

    expect(tournamentsServiceMock.getAdminPendingMatches).toHaveBeenLastCalledWith(2);
    expect(component.tournamentsFacet().length).toBe(2);
    expect(component.items().length).toBe(1);
  });

  it('opens MatchResultModal only when user has matches:update and reloads after save', () => {
    component.openResultModal(mockResponse.items[0]);
    fixture.detectChanges();
    expect(component.modalOpen()).toBe(true);
    expect(component.selectedMatchNode()?.matchKey).toBe(101);

    component.onResultSaved();
    expect(component.modalOpen()).toBe(false);
    expect(tournamentsServiceMock.getAdminPendingMatches).toHaveBeenCalledTimes(2);
  });

  it('hides edit action buttons when user lacks matches:update', async () => {
    fixture.destroy();
    permissions = ['tournaments:read'];
    const readonlyFixture = TestBed.createComponent(AdminPendingMatches);
    readonlyFixture.detectChanges();
    await readonlyFixture.whenStable();

    const text = readonlyFixture.nativeElement.textContent as string;
    expect(text).not.toContain('Editar resultado');
    expect(text).not.toContain('Cargar resultado');
  });
});
