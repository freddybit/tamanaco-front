import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { MatchFlyerModal } from './match-flyer-modal';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { ToastService } from '../../../../shared/services/toast.service';
import type { MatchNode, TournamentDetail, TournamentGraph } from '../../models/tournament.model';

describe('MatchFlyerModal', () => {
  let fixture: ComponentFixture<MatchFlyerModal>;
  let component: MatchFlyerModal;
  let toast: { success: ReturnType<typeof vi.fn>; info: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
  let storageMock: {
    extractManagedObjectKey: ReturnType<typeof vi.fn>;
    getMediaBlob: ReturnType<typeof vi.fn>;
  };

  const tournament: TournamentDetail = {
    tourKey: 7,
    tourName: 'Copa Apertura Tamanaco 2026',
    tourDescription: null,
    startDate: '2026-12-20',
    endDate: '2026-12-30',
    status: 'IN_PROGRESS',
    modality: 'SINGLES',
    defaultFee: 25,
    logo: '/images/logos/tamanaco-logo.png',
    sponsorImageUrl: 'https://cdn.example.com/sponsor.png',
    primaryColor: '#1E3A8A',
    secondaryColor: '#06B6D4',
    tertiaryColor: '#FACC15',
    tennisCategory: { catKey: 1, categoryName: '1ra Categoría' },
    participations: [
      {
        partKey: 1,
        tournament_tourKey: 7,
        tournamentAmount: 25,
        startDate: null,
        endDate: null,
        player_profileKey: 10,
        double_doubleKey: null,
        label: 'Carlos Mendoza',
        players: [
          { profileKey: 10, fullName: 'Carlos Mendoza', docNumber: null, delinquencyStatus: 'Al día', rankingPosition: 1, photoUrl: null },
        ],
        charges: [],
      },
      {
        partKey: 2,
        tournament_tourKey: 7,
        tournamentAmount: 25,
        startDate: null,
        endDate: null,
        player_profileKey: 20,
        double_doubleKey: null,
        label: 'Mateo Briceño',
        players: [
          { profileKey: 20, fullName: 'Mateo Briceño', docNumber: null, delinquencyStatus: 'Al día', rankingPosition: 2, photoUrl: null },
        ],
        charges: [],
      },
    ],
  };

  const finishedMatch: MatchNode = {
    matchKey: 50,
    stageKey: 10,
    roundNumber: 1,
    matchOrder: 1,
    isBye: false,
    isWalkover: false,
    isRetired: false,
    status: 'COMPLETED',
    scheduledAt: null,
    pitchName: 'Cancha 2',
    nextWinnerMatchKey: 51,
    nextWinnerSlot: 1,
    nextLoserMatchKey: null,
    nextLoserSlot: null,
    winnerParticipationKey: 1,
    slots: [
      { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza', seedNumber: 1, entryType: 'MANUAL' },
      { slotNumber: 2, participationKey: 2, label: 'Mateo Briceño', seedNumber: 2, entryType: 'MANUAL' },
    ],
    sets: [
      { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 3 },
      { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
    ],
  };

  const pendingMatch: MatchNode = {
    ...finishedMatch,
    matchKey: 51,
    roundNumber: 2,
    status: 'PENDING',
    winnerParticipationKey: null,
    sets: [],
  };

  const graph: TournamentGraph = {
    stages: [
      {
        tournamentStageKey: 10,
        stageName: 'Cuadro Principal',
        tournamentStageType: 'KNOCKOUT',
        stageOrder: 1,
        format: 'SINGLE_ELIMINATION',
        controlMode: 'SEMI_MANUAL',
        status: 'IN_PROGRESS',
        stageConfig: {},
        tournament_tourKey: 7,
        parentStageKey: null,
        topologicalLevel: 0,
        participants: [],
        matches: [finishedMatch, pendingMatch],
      },
    ],
    links: [],
  };

  beforeEach(async () => {
    toast = { success: vi.fn(), info: vi.fn(), error: vi.fn() };
    storageMock = {
      extractManagedObjectKey: vi.fn((url: string) =>
        url.includes('sponsor.png') ? 'tournaments/sponsors/s1.webp' : null,
      ),
      getMediaBlob: vi.fn().mockReturnValue(of(new Blob(['webp'], { type: 'image/webp' }))),
    };
    await TestBed.configureTestingModule({
      imports: [MatchFlyerModal],
      providers: [
        { provide: ToastService, useValue: toast },
        { provide: StorageUploadService, useValue: storageMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(MatchFlyerModal);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tournament', tournament);
    fixture.componentRef.setInput('graph', graph);
    fixture.componentRef.setInput('match', finishedMatch);
    fixture.detectChanges();
  });

  it('renders finished match preview with tournament theme CSS variables, sponsor and initials fallback', () => {
    const el = fixture.nativeElement as HTMLElement;
    const text = el.textContent ?? '';
    expect(text).toContain('Copa Apertura Tamanaco 2026');
    expect(text).toContain('SEMIFINAL');
    expect(text).toContain('Carlos Mendoza');
    expect(text).toContain('Mateo Briceño');
    expect(text).toContain('6-3   6-4');
    expect(text).toContain('FINALIZADO');
    expect(text).toContain('Presentado por');
    expect(text).toContain('CM');

    const vars = component.flyerThemeVars();
    expect(vars['--t-primary']).toBe('#1E3A8A');
    expect(vars['--t-secondary']).toBe('#06B6D4');
    expect(vars['--t-tertiary']).toBe('#FACC15');
    expect(component.flyerFilename()).toBe('Flyer_Partido_Carlos_Mendoza_vs_Mateo_Briceno.png');
  });

  it('renders upcoming match panel with live schedule/court inputs and hides sponsor on load error', () => {
    fixture.componentRef.setInput('match', pendingMatch);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('PRÓXIMO PARTIDO');
    expect(el.textContent).toContain('Cancha 2');

    component.customSchedule.set('Sáb 30 Dic · 4:00 PM');
    component.customCourt.set('Cancha Central');
    component.markImageFailed('https://cdn.example.com/sponsor.png');
    fixture.detectChanges();

    expect(el.textContent).toContain('Sáb 30 Dic · 4:00 PM');
    expect(el.textContent).toContain('Cancha Central');
    expect(el.textContent).not.toContain('Presentado por');
  });

  it('exports PNG via canvas and triggers download anchor', async () => {
    const mockCtx = {
      save: vi.fn(),
      restore: vi.fn(),
      beginPath: vi.fn(),
      closePath: vi.fn(),
      moveTo: vi.fn(),
      lineTo: vi.fn(),
      arc: vi.fn(),
      arcTo: vi.fn(),
      clip: vi.fn(),
      fill: vi.fn(),
      stroke: vi.fn(),
      fillRect: vi.fn(),
      strokeRect: vi.fn(),
      fillText: vi.fn(),
      drawImage: vi.fn(),
      setLineDash: vi.fn(),
      measureText: vi.fn().mockReturnValue({ width: 120 }),
      createLinearGradient: vi.fn().mockReturnValue({ addColorStop: vi.fn() }),
      createRadialGradient: vi.fn().mockReturnValue({ addColorStop: vi.fn() }),
      font: '',
      fillStyle: '',
      strokeStyle: '',
      lineWidth: 1,
      textAlign: 'center',
      textBaseline: 'middle',
      shadowColor: '',
      shadowBlur: 0,
    };

    const getCtxSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'getContext')
      .mockReturnValue(mockCtx as unknown as CanvasRenderingContext2D);
    const toBlobSpy = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb) => cb(new Blob(['png'], { type: 'image/png' })));
    const createUrlSpy = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:flyer');
    const revokeUrlSpy = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new Error('CORS blocked'));
    const origImage = globalThis.Image;
    class MockImage {
      onload: (() => void) | null = null;
      onerror: (() => void) | null = null;
      set src(_val: string) {
        setTimeout(() => this.onerror?.(), 0);
      }
    }
    vi.stubGlobal('Image', MockImage);

    await component.downloadPng();

    expect(storageMock.extractManagedObjectKey).toHaveBeenCalledWith(
      'https://cdn.example.com/sponsor.png',
    );
    expect(storageMock.getMediaBlob).toHaveBeenCalledWith('tournaments/sponsors/s1.webp');
    expect(fetchSpy).not.toHaveBeenCalled();
    expect(toBlobSpy).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(toast.success).toHaveBeenCalled();

    vi.stubGlobal('Image', origImage);
    getCtxSpy.mockRestore();
    toBlobSpy.mockRestore();
    createUrlSpy.mockRestore();
    revokeUrlSpy.mockRestore();
    clickSpy.mockRestore();
    fetchSpy.mockRestore();
  });
});
