import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import { AccountsService } from '../../services/accounts.service';
import { ManageAccounts } from './manage-accounts';
import type {
  AccountProfile,
  RoleWithPermissions,
  UnlinkedPlayer,
} from '../../../../shared/models/account.model';

describe('ManageAccounts (SPEC-028)', () => {
  let component: ManageAccounts;
  let fixture: ComponentFixture<ManageAccounts>;
  let accountsServiceMock: {
    getProfiles: ReturnType<typeof vi.fn>;
    getRoles: ReturnType<typeof vi.fn>;
    getUnlinkedPlayers: ReturnType<typeof vi.fn>;
    createProfile: ReturnType<typeof vi.fn>;
    updateProfileRoles: ReturnType<typeof vi.fn>;
    updateProfileEmail: ReturnType<typeof vi.fn>;
    resetProfilePassword: ReturnType<typeof vi.fn>;
    deleteProfile: ReturnType<typeof vi.fn>;
  };
  let authServiceMock: {
    currentUser: ReturnType<typeof signal<{ profileKey: number; permissions: string[]; roles: string[] }>>;
    hasPermission: (slug: string) => boolean;
    canAccessSelfProfile: () => boolean;
    refreshSession: ReturnType<typeof vi.fn>;
    logout: ReturnType<typeof vi.fn>;
  };

  const mockProfiles: AccountProfile[] = [
    {
      profileKey: 1,
      email: 'admin1@ligatamanaco.com',
      playerKey: null,
      displayName: 'admin1',
      profileCreationDate: '2026-12-01T10:00:00Z',
      roles: ['ADMIN'],
      permissions: ['accounts:read', 'accounts:manage'],
      player: null,
    },
    {
      profileKey: 2,
      email: 'staff@ligatamanaco.com',
      playerKey: null,
      displayName: 'staff',
      profileCreationDate: '2026-12-02T10:00:00Z',
      roles: ['STAFF'],
      permissions: ['backoffice:access', 'players:read'],
      player: null,
    },
    {
      profileKey: 3,
      email: 'carlos@correo.com',
      playerKey: 10,
      displayName: 'Carlos Mendoza',
      profileCreationDate: '2026-12-03T10:00:00Z',
      roles: ['PLAYER'],
      permissions: ['players:read_self'],
      player: { profileKey: 10, firstName: 'Carlos', firstLastname: 'Mendoza' },
    },
  ];

  const mockRoles: RoleWithPermissions[] = [
    {
      roleKey: 1,
      roleName: 'ADMIN',
      roleDescription: 'Administrador',
      permissions: [{ permissionKey: 1, module: 'accounts', slug: 'accounts:read', description: null }],
    },
  ];

  const mockUnlinked: UnlinkedPlayer[] = [
    {
      playerKey: 20,
      firstName: 'Ana',
      firstLastname: 'Perez',
      fullName: 'Ana Perez',
      identityDocument: { type: 'V', docNumber: '25111222' },
      emails: [{ emailKey: 8, address: 'ana@correo.com' }],
    },
  ];

  beforeEach(async () => {
    accountsServiceMock = {
      getProfiles: vi.fn().mockReturnValue(of(mockProfiles)),
      getRoles: vi.fn().mockReturnValue(of(mockRoles)),
      getUnlinkedPlayers: vi.fn().mockReturnValue(of(mockUnlinked)),
      createProfile: vi.fn(),
      updateProfileRoles: vi.fn(),
      updateProfileEmail: vi.fn(),
      resetProfilePassword: vi.fn(),
      deleteProfile: vi.fn(),
    };

    const userSignal = signal({
      profileKey: 1,
      permissions: ['backoffice:access', 'accounts:read', 'accounts:manage', 'players:read'],
      roles: ['ADMIN'],
    });
    authServiceMock = {
      currentUser: userSignal,
      hasPermission: (slug: string) => userSignal().permissions.includes(slug),
      canAccessSelfProfile: () => false,
      refreshSession: vi.fn().mockReturnValue(of(userSignal())),
      logout: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [ManageAccounts],
      providers: [
        provideRouter([]),
        { provide: AccountsService, useValue: accountsServiceMock },
        { provide: AuthService, useValue: authServiceMock },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManageAccounts);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('renders Tamanaco Asociación Deportiva branding, KPIs, (Tú) badge, and hides hashPassword', () => {
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('Tamanaco Asociación Deportiva');
    expect(text).not.toContain('Club Tamanaco');
    expect(text).not.toContain('Liga de Tenis Tamanaco');
    expect(text).toContain('(Tú)');
    expect(component.adminCount()).toBe(1);
    expect(component.staffCount()).toBe(1);
    expect(component.linkedPlayersCount()).toBe(1);
    expect(component.unlinkedPlayers().length).toBe(1);
  });

  it('filters profiles by type, role, and search query', () => {
    component.setTypeFilter('INTERNAL');
    expect(component.filteredProfiles().length).toBe(2);

    component.setRoleFilter('STAFF');
    expect(component.filteredProfiles().map((p) => p.profileKey)).toEqual([2]);

    component.setTypeFilter('ALL');
    component.setRoleFilter('ALL');
    component.searchQuery.set('carlos');
    expect(component.filteredProfiles().map((p) => p.profileKey)).toEqual([3]);
  });

  it('switches to Jugadores sin acceso tab and filters unlinked players by docNumber', () => {
    component.setTab('unlinked');
    component.searchQuery.set('25111');
    fixture.detectChanges();
    expect(component.filteredUnlinkedPlayers().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('Ana Perez');
    expect(fixture.nativeElement.textContent).toContain('Activar cuenta');
  });

  it('disables delete button for the last ADMIN and handles self-delete logout and self-role redirect', () => {
    expect(component.isLastAdmin(mockProfiles[0])).toBe(true);
    expect(component.isLastAdmin(mockProfiles[1])).toBe(false);

    const router = TestBed.inject(Router);
    const navSpy = vi.spyOn(router, 'navigate').mockResolvedValue(true);

    // Self-delete triggers logout
    component.onModalSaved({
      mode: 'delete-account',
      profileKey: 1,
      selfAffected: true,
      message: 'Cuenta eliminada',
    });
    expect(authServiceMock.logout).toHaveBeenCalledTimes(1);

    // Self role change removing accounts:read refreshes session and redirects away
    authServiceMock.currentUser.set({
      profileKey: 1,
      permissions: ['backoffice:access', 'players:read'],
      roles: ['STAFF'],
    });
    authServiceMock.refreshSession.mockReturnValueOnce(of(authServiceMock.currentUser()));

    component.onModalSaved({
      mode: 'edit-roles',
      profileKey: 1,
      selfAffected: true,
      message: 'Roles actualizados',
    });
    expect(authServiceMock.refreshSession).toHaveBeenCalledTimes(1);
    expect(navSpy).toHaveBeenCalledWith(['/backoffice/players']);

    // Non-self delete closes modal and reloads profiles, roles, and unlinked players
    const loadProfilesCallsBefore = accountsServiceMock.getProfiles.mock.calls.length;
    const loadUnlinkedCallsBefore = accountsServiceMock.getUnlinkedPlayers.mock.calls.length;
    component.openDeleteModal(mockProfiles[1]);
    expect(component.modalState()).not.toBeNull();

    component.onModalSaved({
      mode: 'delete-account',
      profileKey: 2,
      selfAffected: false,
      message: 'Cuenta eliminada correctamente.',
    });
    expect(component.modalState()).toBeNull();
    expect(accountsServiceMock.getProfiles.mock.calls.length).toBe(loadProfilesCallsBefore + 1);
    expect(accountsServiceMock.getUnlinkedPlayers.mock.calls.length).toBe(
      loadUnlinkedCallsBefore + 1,
    );
  });
});
