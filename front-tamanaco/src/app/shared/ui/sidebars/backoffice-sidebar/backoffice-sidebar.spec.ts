import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../../../../features/auth/services/auth.service';
import { BackofficeSidebar } from './backoffice-sidebar';

describe('BackofficeSidebar (SPEC-015 & SPEC-018)', () => {
  let component: BackofficeSidebar;
  let fixture: ComponentFixture<BackofficeSidebar>;
  let permissions: string[];
  let logoutSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    permissions = ['backoffice:access', 'players:read', 'players:create', 'payments:read'];
    logoutSpy = vi.fn();

    const mockAuthService = {
      displayName: signal('Staff Club'),
      primaryRole: signal('Staff'),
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

  it('renders short mobile tab label "Perfil" and closes previous submenu when opening another', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.tab-label')?.textContent?.trim()).toBe('Perfil');

    const buttons = el.querySelectorAll('.dropdown-btn');
    (buttons[0] as HTMLButtonElement).click();
    (buttons[1] as HTMLButtonElement).click();
    expect(el.querySelectorAll('.sub-menu.show').length).toBe(1);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(el.querySelectorAll('.sub-menu.show').length).toBe(0);

    (buttons[0] as HTMLButtonElement).click();
    expect(el.querySelectorAll('.sub-menu.show').length).toBe(1);
    document.body.click();
    expect(el.querySelectorAll('.sub-menu.show').length).toBe(0);
  });
});
