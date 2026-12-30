import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { PlayerMatchHistory } from './player-match-history';
import type { PlayerMatchHistoryResponse } from '../../../models/player-portal.model';

const SAMPLE_HISTORY: PlayerMatchHistoryResponse = {
  profileKey: 10,
  summary: {
    total: 3,
    played: 2,
    won: 1,
    lost: 1,
    pending: 1,
    byes: 0,
  },
  matches: [
    {
      matchKey: 1,
      tourKey: 100,
      tourName: 'Copa Tamanaco',
      modality: 'DOUBLES',
      stageKey: 1,
      stageName: 'Final',
      stageFormat: 'KNOCKOUT',
      roundNumber: 3,
      matchOrder: 1,
      matchDate: '2026-06-01T14:00:00.000Z',
      status: 'COMPLETED',
      outcome: 'WIN',
      isBye: false,
      isWalkover: false,
      isRetired: false,
      partner: { profileKey: 20, fullName: 'Luis Díaz', isActive: true },
      opponents: [
        { profileKey: 30, fullName: 'Ana Pérez', isActive: false },
        { profileKey: 40, fullName: 'Elena Gómez', isActive: true },
      ],
      opponentLabel: 'Ana Pérez / Elena Gómez',
      scoreFormatted: '7-6(4), 6-4',
      setsFor: 2,
      setsAgainst: 0,
      gamesFor: 13,
      gamesAgainst: 10,
    },
    {
      matchKey: 2,
      tourKey: 101,
      tourName: 'Abierto Verano',
      modality: 'SINGLES',
      stageKey: 2,
      stageName: 'Grupo A',
      stageFormat: 'GROUPS',
      roundNumber: 1,
      matchOrder: 1,
      matchDate: '2026-05-10T12:00:00.000Z',
      status: 'COMPLETED',
      outcome: 'LOSS',
      isBye: false,
      isWalkover: false,
      isRetired: false,
      partner: null,
      opponents: [{ profileKey: 40, fullName: 'Elena Gómez', isActive: true }],
      opponentLabel: 'Elena Gómez',
      scoreFormatted: '3-6, 4-6',
      setsFor: 0,
      setsAgainst: 2,
      gamesFor: 7,
      gamesAgainst: 12,
    },
    {
      matchKey: 3,
      tourKey: 101,
      tourName: 'Abierto Verano',
      modality: 'SINGLES',
      stageKey: 2,
      stageName: 'Grupo A',
      stageFormat: 'GROUPS',
      roundNumber: 2,
      matchOrder: 2,
      matchDate: null,
      status: 'PENDING',
      outcome: 'PENDING',
      isBye: false,
      isWalkover: false,
      isRetired: false,
      partner: null,
      opponents: [],
      opponentLabel: 'Por definir',
      scoreFormatted: '—',
      setsFor: 0,
      setsAgainst: 0,
      gamesFor: 0,
      gamesAgainst: 0,
    },
  ],
};

describe('PlayerMatchHistory', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlayerMatchHistory],
      providers: [provideRouter([])],
    }).compileComponents();
  });

  it('excludes pending matches and renders doubles partner, tournament links, active/inactive opponent links, and zero PDF buttons', () => {
    const fixture = TestBed.createComponent(PlayerMatchHistory);
    fixture.componentRef.setInput('history', SAMPLE_HISTORY);
    fixture.componentRef.setInput('tournamentRoutePrefix', '/portal/tournaments');
    fixture.componentRef.setInput('playerRoutePrefix', '/portal/players');
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    // PENDING match (matchKey: 3) is excluded — only 2 finished matches shown
    expect(el.querySelectorAll('.mh-item').length).toBe(2);
    expect(el.textContent).not.toContain('Pendientes');
    expect(el.textContent).not.toContain('Por definir');
    expect(el.textContent).toContain('Copa Tamanaco');
    expect(el.textContent).toContain('Dobles');
    expect(el.textContent).toContain('7-6(4), 6-4');
    expect(el.textContent).toContain('Pareja:');
    expect(el.textContent).toContain('Luis Díaz');

    // Active players get links, inactive opponent (Ana Pérez) renders as plain text
    const links = Array.from(el.querySelectorAll('a')).map((a) => ({
      text: a.textContent?.trim(),
      href: a.getAttribute('href'),
    }));
    expect(links.some((l) => l.text === 'Copa Tamanaco' && l.href === '/portal/tournaments/100')).toBe(true);
    expect(links.some((l) => l.text === 'Luis Díaz' && l.href === '/portal/players/20')).toBe(true);
    expect(links.some((l) => l.text === 'Elena Gómez' && l.href === '/portal/players/40')).toBe(true);
    expect(links.some((l) => l.text === 'Ana Pérez')).toBe(false);
    expect(el.textContent).toContain('Ana Pérez');

    // Zero PDF/export controls
    expect(el.textContent?.toLowerCase()).not.toContain('pdf');
    expect(el.textContent?.toLowerCase()).not.toContain('exportar');
  });

  it('filters by outcome and by tournament', () => {
    const fixture = TestBed.createComponent(PlayerMatchHistory);
    fixture.componentRef.setInput('history', SAMPLE_HISTORY);
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    const tourSelect = el.querySelector<HTMLSelectElement>('.mh-tour-select');
    expect(tourSelect).toBeTruthy();

    // Filter to Victorias
    const winBtn = el.querySelector<HTMLButtonElement>('.mh-chip.is-win');
    winBtn?.click();
    fixture.detectChanges();
    expect(el.querySelectorAll('.mh-item').length).toBe(1);
    expect(el.textContent).toContain('Victoria');

    // Reset to ALL and filter by tournament 101 (only 1 finished match in 101)
    el.querySelector<HTMLButtonElement>('.mh-chip')?.click();
    tourSelect!.value = '101';
    tourSelect!.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(el.querySelectorAll('.mh-item').length).toBe(1);
    expect(el.querySelector('.mh-list')?.textContent).not.toContain('Copa Tamanaco');
  });

  it('renders empty state when there are no finished matches', () => {
    const fixture = TestBed.createComponent(PlayerMatchHistory);
    fixture.componentRef.setInput('history', {
      profileKey: 10,
      summary: { total: 0, played: 0, won: 0, lost: 0, pending: 0, byes: 0 },
      matches: [],
    });
    fixture.detectChanges();

    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.mh-item').length).toBe(0);
    expect(el.textContent).toContain('Aún no hay partidos finalizados registrados para este jugador.');
  });

  it('renders current and best win streak pills based on chronological matches (SPEC-041)', () => {
    const fixture = TestBed.createComponent(PlayerMatchHistory);
    fixture.componentRef.setInput('history', {
      ...SAMPLE_HISTORY,
      summary: {
        ...SAMPLE_HISTORY.summary,
        currentWinStreak: 2,
        bestWinStreak: 4,
      },
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Racha: 2');
    expect(text).toContain('Mejor: 4');
    expect(fixture.nativeElement.querySelector('.ui-streak-pill.is-hot')).toBeTruthy();
  });
});
