import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import { PlayersService } from '../../services/players.service';
import { DetailsPlayer } from './details-player';

describe('DetailsPlayer (SPEC-031)', () => {
  let fixture: ComponentFixture<DetailsPlayer>;
  let permissions: string[];

  beforeEach(async () => {
    permissions = ['players:read', 'players:update', 'payments:read'];
    const playerMock = {
      findById: vi.fn().mockReturnValue(
        of({
          profileKey: 10,
          firstName: 'Carlos',
          firstLastname: 'Mendoza',
          sex: 'M',
          birthday: '1995-05-12T00:00:00Z',
          identityDocument: { type: 'V', docNumber: '28100201' },
          emails: [{ emailKey: 1, address: 'carlos@tamanaco.com' }],
          phones: [{ phoneKey: 1, areaCode: '+58', operatorCode: '414', phoneNumber: '1234567' }],
          playerClubs: [{ playerClubKey: 1, Player_profileKey: 10, Club_clubKey: 1, club: { clubKey: 1, clubName: 'Sede Principal' } }],
          playerTennisCategories: [
            { plaTenCatKey: 1, rankingPoints: 400, lastUpdate: '2026-12-01', player_profileKey: 10, tennisCategory_catKey: 2, tennisCategory: { catKey: 2, categoryName: '2da Categoría', ranking: { rankingKey: 1, name: 'Liga Tamanaco' } } },
            { plaTenCatKey: 2, rankingPoints: 100, lastUpdate: null, player_profileKey: 10, tennisCategory_catKey: 5, tennisCategory: { catKey: 5, categoryName: 'Dobles A', ranking: { rankingKey: 2, name: 'Ranking Dobles' } } },
          ],
          playerStatus: [{ playerStatusKey: 1, playerStatusDate: '2026-12-01', Status_statusKey: 1, Player_profileKey: 10, status: { statusKey: 1, statusName: 'Al día' } }],
          account: { accountKey: 9, accountNumber: 100010, statusAccount: 'ACTIVE', balance: -20, creditLimit: 50, currency: 'USD', lastPaymentDate: '2026-12-01' },
          stats: { statsKey: 1, matchesPlayed: 10, matchesWon: 7, matchesLost: 3, averageMatchesWon: 0.7, setsWon: 15, setsLost: 8, averageSetsWon: 0.65, gamesWon: 102, gamesLost: 78, averageGamesWon: 0.56 },
          photoOne: 'players/hero.webp',
          photoOneUrl: 'https://cdn.tamanaco.test/players/hero.webp',
          photoTwo: 'players/second.webp',
          photoTwoUrl: 'https://cdn.tamanaco.test/players/second.webp',
        }),
      ),
      getPlayerMatches: vi.fn().mockReturnValue(
        of({
          profileKey: 10,
          summary: { total: 0, played: 0, won: 0, lost: 0, pending: 0, byes: 0 },
          matches: [],
        }),
      ),
    };

    await TestBed.configureTestingModule({
      imports: [DetailsPlayer],
      providers: [
        provideRouter([]),
        { provide: PlayersService, useValue: playerMock },
        { provide: AuthService, useValue: { hasPermission: (slug: string) => permissions.includes(slug) } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(DetailsPlayer);
    fixture.componentRef.setInput('id', '10');
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('renders unified branding, all categories, contact info, stats, and RBAC actions', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Tamanaco Asociación Deportiva');
    expect(text).not.toContain('Club Tamanaco');
    expect(text).toContain('Carlos Mendoza');
    expect(text).toContain('2da Categoría');
    expect(text).toContain('Dobles A');
    expect(text).toContain('Liga Tamanaco');
    expect(text).toContain('Ranking Dobles');
    expect(text).toContain('400 pts');
    expect(text).toContain('Verificado: 01/12/2026');
    expect(text).toContain('Verificado: —');
    expect(text).toContain('carlos@tamanaco.com');
    expect(text).toContain('70%');
    expect(text).toContain('Editar jugador');
    expect(text).toContain('Ver relación de cuenta');
    expect(text).toContain('Fotografía secundaria');
    const imgs = Array.from(
      fixture.nativeElement.querySelectorAll('img'),
    ) as HTMLImageElement[];
    expect(imgs.some((img) => img.src.includes('https://cdn.tamanaco.test/players/hero.webp'))).toBe(true);
    expect(imgs.some((img) => img.src.includes('https://cdn.tamanaco.test/players/second.webp'))).toBe(true);
  });
});
