import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../features/auth/services/auth.service';
import { BackofficeSidebar } from './backoffice-sidebar';

describe('BackofficeSidebar (SPEC-015 & SPEC-018)', () => {
  let component: BackofficeSidebar;
  let fixture: ComponentFixture<BackofficeSidebar>;
  let permissions: string[];
  let canSelfProfile: ReturnType<typeof signal<boolean>>;
  let logoutSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    permissions = ['backoffice:access', 'players:read', 'players:create', 'payments:read'];
    canSelfProfile = signal(false);
    logoutSpy = vi.fn();

    const mockAuthService = {
      displayName: signal('Staff Club'),
      primaryRole: signal('Staff'),
      canAccessSelfProfile: canSelfProfile,
      hasPermission: (slug: string) => permissions.includes(slug),
      logout: logoutSpy,
    };

    await TestBed.configureTestingModule({
      imports: [BackofficeSidebar],
      providers: [
        provideRouter([]),
        { provide: AuthService, useValue: mockAuthService },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(BackofficeSidebar);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('renders authenticated user name and role dynamically without hardcoded values', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Staff Club');
    expect(el.textContent).toContain('Staff');
    expect(el.textContent).not.toContain('Freddy');
  });

  it('filters navigation items by user permissions including Finanzas and hides Cuentas from STAFF', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Jugadores');
    expect(el.textContent).toContain('Registrar jugador');
    expect(el.textContent).toContain('Finanzas');
    expect(el.textContent).not.toContain('Torneos');
    expect(el.textContent).not.toContain('Gestor de cuentas');
    expect(el.querySelector('a[href="/backoffice/accounts"]')).toBeNull();
  });

  it('SPEC-028: shows Cuentas link only when user has accounts:read permission (ADMIN)', async () => {
    fixture.destroy();
    permissions = ['backoffice:access', 'accounts:read', 'accounts:manage'];
    const adminFixture = TestBed.createComponent(BackofficeSidebar);
    adminFixture.detectChanges();
    await adminFixture.whenStable();
    const el = adminFixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Cuentas');
    expect(el.textContent).toContain('Gestor de cuentas');
    expect(el.querySelector('a[href="/backoffice/accounts"]')).toBeTruthy();
  });

  it('TAM-13: shows Partidos pendientes link only when user has tournaments:read permission', async () => {
    expect(
      (fixture.nativeElement as HTMLElement).querySelector(
        'a[href="/backoffice/tournaments/pending-matches"]',
      ),
    ).toBeNull();

    fixture.destroy();
    permissions = ['backoffice:access', 'tournaments:read'];
    const staffFixture = TestBed.createComponent(BackofficeSidebar);
    staffFixture.detectChanges();
    await staffFixture.whenStable();
    const el = staffFixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/backoffice/tournaments/pending-matches"]')).toBeTruthy();
    expect(el.textContent).toContain('Partidos pendientes');
  });

  it('invokes AuthService.logout() when clicking Desconectarse', () => {
    const logoutBtn = (fixture.nativeElement as HTMLElement).querySelector(
      '.logout-btn',
    ) as HTMLButtonElement | null;
    expect(logoutBtn).toBeTruthy();
    logoutBtn?.click();
    expect(logoutSpy).toHaveBeenCalledTimes(1);
  });

  it('renders Tamanaco brand logo header linking to /backoffice/tournaments', () => {
    const el = fixture.nativeElement as HTMLElement;
    const brandLink = el.querySelector('a.sidebar-brand') as HTMLAnchorElement | null;
    const logoImg = brandLink?.querySelector('img.brand-logo') as HTMLImageElement | null;

    expect(brandLink).toBeTruthy();
    expect(brandLink?.getAttribute('href')).toBe('/backoffice/tournaments');
    expect(brandLink?.getAttribute('title')).toBe('Tamanaco Asociación Deportiva');
    expect(logoImg?.getAttribute('src')).toBe('/images/logos/tamanaco-logo.webp');
    expect(brandLink?.textContent).toContain('Tamanaco');
    expect(brandLink?.textContent).toContain('Asociación Deportiva');
  });

  it('renders mobile header drawer and icon-only bottom navigation respecting RBAC', () => {
    const el = fixture.nativeElement as HTMLElement;
    const header = el.querySelector('.mob-header') as HTMLElement | null;
    const menuBtn = header?.querySelector('.mob-menu-btn') as HTMLButtonElement | null;
    const sidebar = el.querySelector('#sidebar') as HTMLElement | null;
    const mobLogo = header?.querySelector('.mob-brand img') as HTMLImageElement | null;

    expect(header).toBeTruthy();
    expect(mobLogo?.getAttribute('src')).toBe('/images/logos/tamanaco-logo.webp');
    expect(header?.textContent).toContain('Tamanaco');
    expect(component.mobileMenuOpen()).toBe(false);
    expect(sidebar?.classList.contains('mob-open')).toBe(false);

    menuBtn?.click();
    fixture.detectChanges();
    expect(component.mobileMenuOpen()).toBe(true);
    expect(sidebar?.classList.contains('mob-open')).toBe(true);

    const backdrop = el.querySelector('.mob-backdrop') as HTMLElement | null;
    expect(backdrop).toBeTruthy();
    backdrop?.click();
    fixture.detectChanges();
    expect(component.mobileMenuOpen()).toBe(false);
    expect(sidebar?.classList.contains('mob-open')).toBe(false);

    menuBtn?.click();
    fixture.detectChanges();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    fixture.detectChanges();
    expect(component.mobileMenuOpen()).toBe(false);

    const buttons = el.querySelectorAll('.dropdown-btn');
    (buttons[0] as HTMLButtonElement).click();
    (buttons[1] as HTMLButtonElement).click();
    expect(el.querySelectorAll('.sub-menu.show').length).toBe(1);

    document.body.click();
    expect(el.querySelectorAll('.sub-menu.show').length).toBe(0);

    const bottomLinks = Array.from(el.querySelectorAll('.mob-bottom-nav a')) as HTMLAnchorElement[];
    expect(bottomLinks.length).toBe(2); // STAFF has players:read & payments:read only
    expect(bottomLinks.map((a) => a.getAttribute('href'))).toEqual([
      '/backoffice/players',
      '/backoffice/finances',
    ]);
    expect(bottomLinks.every((a) => (a.textContent?.trim() ?? '') === '')).toBe(true);
    expect(el.querySelector('.mob-bottom-nav a[href="/backoffice/accounts"]')).toBeNull();
  });

  it('shows Vista de jugador right above Desconectarse only when canAccessSelfProfile is true', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('a[href="/portal/my-tournaments"]')).toBeNull();

    canSelfProfile.set(true);
    fixture.detectChanges();

    const profileSubmenu = el.querySelector('.sub-menu div') as HTMLElement;
    const items = Array.from(profileSubmenu.querySelectorAll('li'));
    expect(items.length).toBe(2);
    expect(items[0].querySelector('a')?.getAttribute('href')).toBe('/portal/my-tournaments');
    expect(items[0].textContent).toContain('Vista de jugador');
    expect(items[1].textContent).toContain('Desconectarse');
  });
});
