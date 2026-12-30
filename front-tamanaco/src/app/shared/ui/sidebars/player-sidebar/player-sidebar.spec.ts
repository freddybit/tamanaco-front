import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../features/auth/services/auth.service';
import { PlayerPortalService } from '../../../../features/player-portal/services/player-portal.service';
import { PlayerSidebar } from './player-sidebar';

describe('PlayerSidebar (SPEC-039)', () => {
  let fixture: ComponentFixture<PlayerSidebar>;
  let component: PlayerSidebar;
  let canBackoffice: ReturnType<typeof signal<boolean>>;
  let logoutSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    canBackoffice = signal(false);
    logoutSpy = vi.fn();
    await TestBed.configureTestingModule({
      imports: [PlayerSidebar],
      providers: [
        provideRouter([]),
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ playerKey: 101 }),
            displayName: signal('Carlos Mendoza'),
            primaryRole: signal('Jugador'),
            canAccessBackoffice: canBackoffice,
            hasPermission: () => true,
            logout: logoutSpy,
          },
        },
        {
          provide: PlayerPortalService,
          useValue: {
            pendingActionableCount: signal(2),
            refreshPendingCount: vi.fn(),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayerSidebar);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders user info, portal navigation links, and 4 icon-only mobile quick links', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Carlos Mendoza');
    expect(el.textContent).toContain('Mis Torneos');
    expect(el.textContent).toContain('Resultados pendientes');
    expect(el.textContent).toContain('Explorar Torneos');
    expect(el.textContent).toContain('Directorio');
    expect(el.textContent).toContain('Mi Estado de Cuenta');
    expect(el.textContent).toContain('Mi Perfil y Seguridad');

    const userCardLink = el.querySelector('.user-card a') as HTMLAnchorElement;
    expect(userCardLink.getAttribute('href')).toBe('/portal/players/101');
    const links = Array.from(el.querySelectorAll('aside a')) as HTMLAnchorElement[];
    const securityLink = links.find((a) => a.textContent?.includes('Mi Perfil y Seguridad'));
    expect(securityLink?.getAttribute('href')).toBe('/portal/profile');

    const bottomLinks = Array.from(el.querySelectorAll('.mob-bottom-nav a')) as HTMLAnchorElement[];
    expect(bottomLinks.map((a) => a.getAttribute('href'))).toEqual([
      '/portal/my-tournaments',
      '/portal/tournaments',
      '/portal/players',
      '/portal/account',
    ]);
    expect(bottomLinks.every((a) => (a.textContent?.trim() ?? '') === '')).toBe(true);
  });

  it('opens/closes mobile drawer and calls logout', () => {
    const el = fixture.nativeElement as HTMLElement;
    const menuBtn = el.querySelector('.mob-menu-btn') as HTMLButtonElement;
    menuBtn.click();
    fixture.detectChanges();
    expect(component.mobileMenuOpen()).toBe(true);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.mobileMenuOpen()).toBe(false);

    (el.querySelector('.logout-btn') as HTMLButtonElement).click();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  it('shows Vista administrador link only when canAccessBackoffice is true', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/backoffice/tournaments"]')).toBeNull();

    canBackoffice.set(true);
    fixture.detectChanges();
    const backLink = el.querySelector('a[href="/backoffice/tournaments"]');
    expect(backLink).toBeTruthy();
    expect(backLink?.textContent).toContain('Vista administrador');
  });
});
