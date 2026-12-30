import { TestBed } from '@angular/core/testing';
import { MatchDetailModal } from './match-detail-modal';
import type { MatchNode } from '../../../../features/tournaments/models/tournament.model';

const COMPLETED_MATCH: MatchNode = {
  matchKey: 11,
  stageKey: 20,
  roundNumber: 1,
  matchOrder: 1,
  isBye: false,
  isWalkover: false,
  isRetired: false,
  status: 'COMPLETED',
  scheduledAt: '2026-06-10T15:00:00.000Z',
  pitchName: 'Cancha 1',
  nextWinnerMatchKey: null,
  nextWinnerSlot: null,
  nextLoserMatchKey: null,
  nextLoserSlot: null,
  winnerParticipationKey: 2,
  slots: [
    { slotNumber: 1, participationKey: 1, label: 'Carlos Mendoza', seedNumber: 1, entryType: null },
    { slotNumber: 2, participationKey: 2, label: 'Luis Díaz', seedNumber: 2, entryType: null },
  ],
  sets: [
    { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 7, tieBreak: true, tiePlayerOne: 4, tiePlayerTwo: 7 },
    { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 4 },
    { setNumber: 3, gamesPlayerOne: 7, gamesPlayerTwo: 10, superTieBreak: true },
  ],
};

describe('MatchDetailModal', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MatchDetailModal],
    }).compileComponents();
  });

  it('displays winner, set-by-set scores with tiebreak, sets/games totals, and zero edit/PDF buttons', () => {
    const fixture = TestBed.createComponent(MatchDetailModal);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('match', COMPLETED_MATCH);
    fixture.componentRef.setInput('stageName', 'Fase de Grupos');
    fixture.componentRef.setInput('groupName', 'Grupo A');
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Fase de Grupos · Grupo A · Ronda 1');
    expect(text).toContain('Ganador: Luis Díaz');
    expect(text).toContain('Cancha 1');
    expect(text).toContain('STB');
    // Carlos: 1 set, 19 games (6+6+7); Luis: 2 sets, 21 games (7+4+10)
    const rows = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('.mdm-table tbody tr'),
    );
    expect(rows.length).toBe(2);
    expect(rows[0].textContent).toContain('Carlos Mendoza');
    expect(rows[0].textContent).toContain('19');
    expect(rows[1].classList.contains('is-winner')).toBe(true);
    expect(rows[1].textContent).toContain('21');
    expect(text.toLowerCase()).not.toContain('pdf');
    expect(text.toLowerCase()).not.toContain('guardar');
  });

  it('shows pending notice when no winner or sets are present', () => {
    const fixture = TestBed.createComponent(MatchDetailModal);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('match', {
      ...COMPLETED_MATCH,
      status: 'PENDING',
      winnerParticipationKey: null,
      sets: [],
    });
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Partido pendiente de resultado oficial.');
    expect(text).toContain('Aún no se han cargado parciales');
    expect(text).not.toContain('Descargar flyer');
  });

  it('shows flyer download button only when canDownloadFlyer is true and emits match (SPEC-041)', () => {
    const fixture = TestBed.createComponent(MatchDetailModal);
    fixture.componentRef.setInput('open', true);
    fixture.componentRef.setInput('match', COMPLETED_MATCH);
    fixture.componentRef.setInput('canDownloadFlyer', true);
    const emitted: MatchNode[] = [];
    fixture.componentInstance.downloadFlyer.subscribe((m) => emitted.push(m));
    fixture.detectChanges();

    const btn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button'),
    ).find((b) => b.textContent?.includes('Descargar flyer'));
    expect(btn).toBeTruthy();
    btn!.click();
    expect(emitted[0]?.matchKey).toBe(COMPLETED_MATCH.matchKey);
  });
});
