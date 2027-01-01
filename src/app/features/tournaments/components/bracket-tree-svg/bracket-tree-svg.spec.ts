import { ComponentFixture, TestBed } from '@angular/core/testing';
import { BracketTreeSvg } from './bracket-tree-svg';

describe('BracketTreeSvg (SPEC-022)', () => {
  let fixture: ComponentFixture<BracketTreeSvg>;
  let component: BracketTreeSvg;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [BracketTreeSvg],
    }).compileComponents();

    fixture = TestBed.createComponent(BracketTreeSvg);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('matches', [
      {
        matchKey: 1,
        stageKey: 1,
        roundNumber: 1,
        matchOrder: 1,
        isBye: true,
        isWalkover: false,
        isRetired: false,
        status: 'BYE',
        nextWinnerMatchKey: null,
        nextWinnerSlot: null,
        nextLoserMatchKey: null,
        nextLoserSlot: null,
        winnerParticipationKey: 10,
        slots: [
          { slotNumber: 1, participationKey: 10, label: 'Carlos M.', seedNumber: 1, entryType: 'RANKING_BYE' },
          { slotNumber: 2, participationKey: null, label: 'BYE', seedNumber: null, entryType: null },
        ],
        sets: [],
      },
    ]);
    fixture.detectChanges();
  });

  it('renders seed, BYE label, and ignores clicks when readOnly is true', () => {
    const emitSpy = vi.spyOn(component.matchSelected, 'emit');
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('[1]');
    expect(text).toContain('BYE');

    const card = (fixture.nativeElement as HTMLElement).querySelector('.match-card') as HTMLElement;
    card.click();
    expect(emitSpy).not.toHaveBeenCalled();
  });

  it('emits exportPdf when showExport is enabled and button is clicked (SPEC-036 Esc. 3)', () => {
    const exportSpy = vi.spyOn(component.exportPdf, 'emit');
    fixture.componentRef.setInput('showExport', true);
    fixture.detectChanges();

    const btn = Array.from(
      (fixture.nativeElement as HTMLElement).querySelectorAll('button'),
    ).find((b) => b.textContent?.includes('Exportar Llave PDF'));
    expect(btn).toBeTruthy();
    btn?.click();
    expect(exportSpy).toHaveBeenCalledTimes(1);
  });

  it('emits flyerRequested on non-BYE match without triggering matchSelected', () => {
    fixture.componentRef.setInput('matches', [
      {
        matchKey: 2,
        stageKey: 1,
        roundNumber: 1,
        matchOrder: 2,
        isBye: false,
        isWalkover: false,
        isRetired: false,
        status: 'COMPLETED',
        nextWinnerMatchKey: null,
        nextWinnerSlot: null,
        nextLoserMatchKey: null,
        nextLoserSlot: null,
        winnerParticipationKey: 10,
        slots: [
          { slotNumber: 1, participationKey: 10, label: 'Carlos M.', seedNumber: 1, entryType: 'MANUAL' },
          { slotNumber: 2, participationKey: 20, label: 'Mateo B.', seedNumber: 2, entryType: 'MANUAL' },
        ],
        sets: [{ setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 3 }],
      },
    ]);
    fixture.detectChanges();

    const flyerSpy = vi.spyOn(component.flyerRequested, 'emit');
    const selectSpy = vi.spyOn(component.matchSelected, 'emit');
    const btn = (fixture.nativeElement as HTMLElement).querySelector('.btn-flyer') as HTMLButtonElement | null;
    expect(btn).toBeTruthy();
    btn?.click();

    expect(flyerSpy).toHaveBeenCalledTimes(1);
    expect(selectSpy).not.toHaveBeenCalled();
  });
});
