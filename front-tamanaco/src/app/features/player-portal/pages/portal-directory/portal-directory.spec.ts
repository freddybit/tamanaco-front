import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { PlayerPortalService } from '../../services/player-portal.service';
import { PortalDirectory } from './portal-directory';

describe('PortalDirectory (SPEC-039)', () => {
  let fixture: ComponentFixture<PortalDirectory>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalDirectory],
      providers: [
        provideRouter([]),
        {
          provide: PlayerPortalService,
          useValue: {
            listDirectory: () =>
              of([
                {
                  profileKey: 202,
                  firstName: 'Ana',
                  secondName: null,
                  firstLastname: 'Pérez',
                  secondLastname: null,
                  fullName: 'Ana Pérez',
                  sex: 'Femenino',
                  age: 26,
                  photoOneUrl: null,
                  identityDocument: { type: 'V', docNumber: '26111222' },
                  clubs: [{ clubKey: 1, clubName: 'Tamanaco' }],
                  tennisCategories: [{ catKey: 1, categoryName: 'Primera', rankingName: 'FVT', rankingPosition: 3 }],
                  stats: null,
                },
              ]),
            listClubs: () => of([{ clubKey: 1, clubName: 'Tamanaco' }]),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalDirectory);
    fixture.detectChanges();
  });

  it('renders public directory cards with age and identity document without private contacts', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Ana Pérez');
    expect(text).toContain('26 años');
    expect(text).toContain('V-26111222');
    expect(text).toContain('Primera');
    expect(text).not.toContain('Moroso');
    expect(text).not.toContain('@');
  });
});
