import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { Player } from '../../../../shared/models/player.model';

import { PlayersTable } from './players-table';

const MOCK_PLAYERS: Player[] = [
  {
    profileKey: 1,
    firstName: 'Carlos',
    firstLastname: 'Mendoza',
    sex: 'M',
    identityDocument: { docKey: 10, type: 'V', docNumber: '28.100.201' },
    emails: [{ emailKey: 100, address: 'carlos.mendoza@tamanaco.com' }],
    playerTennisCategories: [],
    playerClubs: [],
  },
  {
    profileKey: 2,
    firstName: 'Ana',
    firstLastname: 'Gómez',
    sex: 'F',
    identityDocument: { docKey: 11, type: 'E', docNumber: '99887766' },
    emails: [{ emailKey: 101, address: 'ana.gomez@club.com' }],
    playerTennisCategories: [],
    playerClubs: [],
  },
];

describe('PlayersTable (TAM-1)', () => {
  let component: PlayersTable;
  let fixture: ComponentFixture<PlayersTable>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PlayersTable],
      providers: [provideRouter([])],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayersTable);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('players', MOCK_PLAYERS);
    fixture.detectChanges();
  });

  it('should create and display formatted identity documents', () => {
    expect(component).toBeTruthy();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('V-28.100.201');
    expect(text).toContain('E-99887766');
  });

  it('filters partially by docNumber ignoring dashes, dots, spaces and case', () => {
    const input = fixture.nativeElement.querySelector('input[type="text"]') as HTMLInputElement;

    const search = (value: string) => {
      input.value = value;
      input.dispatchEvent(new Event('input'));
      fixture.detectChanges();
    };

    search('28100');
    expect(component.table.getPrePaginationRowModel().rows.map((r) => r.original.profileKey)).toEqual([1]);

    search('v-28.100 201');
    expect(component.table.getPrePaginationRowModel().rows.map((r) => r.original.profileKey)).toEqual([1]);

    search('28.100.201');
    expect(component.table.getPrePaginationRowModel().rows.map((r) => r.original.profileKey)).toEqual([1]);

    search('e-9988');
    expect(component.table.getPrePaginationRowModel().rows.map((r) => r.original.profileKey)).toEqual([2]);
  });

  it('filters by full name and email address', () => {
    const input = fixture.nativeElement.querySelector('input[type="text"]') as HTMLInputElement;

    input.value = 'carlos mendoza';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.table.getPrePaginationRowModel().rows.map((r) => r.original.profileKey)).toEqual([1]);

    input.value = 'ANA.GOMEZ@CLUB.COM';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(component.table.getPrePaginationRowModel().rows.map((r) => r.original.profileKey)).toEqual([2]);
  });

  it('renders empty state when no players match and clears filter on action click', () => {
    const input = fixture.nativeElement.querySelector('input[type="text"]') as HTMLInputElement;
    input.value = 'no-existe-xyz';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-empty-state')).toBeTruthy();
    expect(el.textContent).toContain('No se encontraron jugadores');

    const clearBtn = el.querySelector('app-empty-state button') as HTMLButtonElement;
    expect(clearBtn).toBeTruthy();
    clearBtn.click();
    fixture.detectChanges();

    expect(component.table.getPrePaginationRowModel().rows.length).toBe(2);
  });
});
