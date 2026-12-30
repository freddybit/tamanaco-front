import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { describe, expect, it, vi } from 'vitest';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { ToastService } from '../../../../shared/services/toast.service';
import type { TournamentSummaryResponse } from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { TournamentSummaryModal } from './tournament-summary-modal';

const MOCK_SUMMARY: TournamentSummaryResponse = {
  tournament: {
    tourKey: 7,
    tourName: 'Open Tamanaco',
    status: 'COMPLETED',
    modality: 'SINGLES',
    categoryName: '1ra',
    startDate: '2026-03-01T00:00:00.000Z',
    endDate: '2026-03-10T00:00:00.000Z',
    logo: '/images/logos/tamanaco-logo.png',
    logoUrl: '/images/logos/tamanaco-logo.png',
    sponsorImage: null,
    sponsorImageUrl: null,
    primaryColor: '#041162',
    secondaryColor: '#0EA5E9',
    tertiaryColor: '#FACC15',
  },
  isPreliminary: false,
  participantsCount: 8,
  totals: {
    totalScheduledMatches: 7,
    matchesPlayed: 7,
    matchesPending: 0,
    walkovers: 0,
    retirements: 0,
    totalSets: 16,
    totalGames: 142,
  },
  podiumSource: 'ELIMINATION_FINAL',
  champion: {
    participationKey: 1,
    label: 'Carlos Mendoza',
    players: [{ profileKey: 101, fullName: 'Carlos Mendoza', photoUrl: null }],
  },
  runnerUp: {
    participationKey: 2,
    label: 'Ana Pérez',
    players: [{ profileKey: 102, fullName: 'Ana Pérez', photoUrl: null }],
  },
  closestMatch: {
    matchKey: 9,
    stageName: 'Llave Principal',
    roundNumber: 3,
    slot1Label: 'Carlos Mendoza',
    slot2Label: 'Ana Pérez',
    winnerLabel: 'Carlos Mendoza',
    scoreFormatted: '6-4, 4-6, [10-8]',
    setsCount: 3,
    tieBreaksCount: 1,
    totalGamesDiff: 1,
    isRetired: false,
  },
};

describe('TournamentSummaryModal (SPEC-041)', () => {
  it('loads and renders official podium, closest match and totals', async () => {
    const getTournamentSummary = vi.fn().mockReturnValue(of(MOCK_SUMMARY));

    await TestBed.configureTestingModule({
      imports: [TournamentSummaryModal],
      providers: [
        { provide: TournamentsService, useValue: { getTournamentSummary } },
        { provide: StorageUploadService, useValue: { extractManagedObjectKey: () => null, getMediaBlob: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TournamentSummaryModal);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 7);
    fixture.detectChanges();

    expect(getTournamentSummary).toHaveBeenCalledWith(7);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('RESUMEN OFICIAL');
    expect(text).toContain('Carlos Mendoza');
    expect(text).toContain('Ana Pérez');
    expect(text).toContain('6-4, 4-6, [10-8]');
    expect(text).toContain('142');
  });

  it('shows preliminary badge and Por definir when unresolved', async () => {
    const prelim: TournamentSummaryResponse = {
      ...MOCK_SUMMARY,
      isPreliminary: true,
      podiumSource: 'PENDING',
      champion: null,
      runnerUp: null,
      closestMatch: null,
    };
    await TestBed.configureTestingModule({
      imports: [TournamentSummaryModal],
      providers: [
        { provide: TournamentsService, useValue: { getTournamentSummary: () => of(prelim) } },
        { provide: StorageUploadService, useValue: { extractManagedObjectKey: () => null, getMediaBlob: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TournamentSummaryModal);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 7);
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('RESUMEN PRELIMINAR');
    expect(text).toContain('Por definir');
    expect(text).toContain('Sin partidos con marcador aún');
  });

  it('renders error state when request fails', async () => {
    await TestBed.configureTestingModule({
      imports: [TournamentSummaryModal],
      providers: [
        {
          provide: TournamentsService,
          useValue: {
            getTournamentSummary: () =>
              throwError(() => ({ error: { message: 'Sin permiso' } })),
          },
        },
        { provide: StorageUploadService, useValue: { extractManagedObjectKey: () => null, getMediaBlob: vi.fn() } },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() } },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(TournamentSummaryModal);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('tourKey', 7);
    fixture.detectChanges();

    expect(fixture.nativeElement.textContent).toContain('Sin permiso');
  });
});
