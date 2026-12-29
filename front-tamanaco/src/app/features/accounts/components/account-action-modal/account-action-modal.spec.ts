import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import type { AccountProfile } from '../../../../shared/models/account.model';
import { AccountsService } from '../../services/accounts.service';
import { AccountActionModal } from './account-action-modal';

describe('AccountActionModal (delete-account)', () => {
  let fixture: ComponentFixture<AccountActionModal>;
  let component: AccountActionModal;
  let accountsServiceMock: {
    deleteProfile: ReturnType<typeof vi.fn>;
  };

  const staffProfile: AccountProfile = {
    profileKey: 7,
    email: 'staff@tamanaco.com',
    playerKey: null,
    displayName: 'staff',
    profileCreationDate: '2026-12-01T10:00:00Z',
    roles: ['STAFF'],
    permissions: ['backoffice:access'],
    player: null,
  };

  const playerProfile: AccountProfile = {
    profileKey: 8,
    email: 'carlos@tamanaco.com',
    playerKey: 10,
    displayName: 'Carlos Mendoza',
    profileCreationDate: '2026-12-02T10:00:00Z',
    roles: ['PLAYER'],
    permissions: ['players:read_self'],
    player: { profileKey: 10, firstName: 'Carlos', firstLastname: 'Mendoza' },
  };

  const adminProfile: AccountProfile = {
    profileKey: 1,
    email: 'admin@tamanaco.com',
    playerKey: null,
    displayName: 'admin',
    profileCreationDate: '2026-12-01T10:00:00Z',
    roles: ['ADMIN'],
    permissions: ['accounts:read', 'accounts:manage'],
    player: null,
  };

  beforeEach(async () => {
    accountsServiceMock = {
      deleteProfile: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [AccountActionModal],
      providers: [{ provide: AccountsService, useValue: accountsServiceMock }],
    }).compileComponents();

    fixture = TestBed.createComponent(AccountActionModal);
    component = fixture.componentInstance;
  });

  it('emits saved on successful delete of a linked PLAYER account preserving player message', () => {
    accountsServiceMock.deleteProfile.mockReturnValueOnce(
      of({ message: 'OK', profileKey: 8, preservedPlayerKey: 10 }),
    );
    const savedSpy = vi.fn();
    component.saved.subscribe(savedSpy);

    fixture.componentRef.setInput('state', { mode: 'delete-account', profile: playerProfile });
    fixture.componentRef.setInput('currentProfileKey', 1);
    fixture.componentRef.setInput('adminCount', 2);
    fixture.detectChanges();

    const deleteBtn = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(deleteBtn).not.toBeNull();
    deleteBtn.click();

    expect(accountsServiceMock.deleteProfile).toHaveBeenCalledWith(8);
    expect(savedSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'delete-account',
        profileKey: 8,
        selfAffected: false,
      }),
    );
    expect(savedSpy.mock.calls[0][0].message).toContain('permanecen intactos');
  });

  it('submits edit-roles form via real button click without FormsModule', () => {
    const updateRolesSpy = vi.fn().mockReturnValueOnce(
      of({ ...staffProfile, roles: ['STAFF'] }),
    );
    (accountsServiceMock as Record<string, unknown>)['updateProfileRoles'] = updateRolesSpy;
    const savedSpy = vi.fn();
    component.saved.subscribe(savedSpy);

    fixture.componentRef.setInput('state', { mode: 'edit-roles', profile: staffProfile });
    fixture.componentRef.setInput('currentProfileKey', 1);
    fixture.componentRef.setInput('adminCount', 2);
    fixture.detectChanges();

    const submitBtn = fixture.nativeElement.querySelector(
      'button[type="submit"]',
    ) as HTMLButtonElement;
    expect(submitBtn).not.toBeNull();
    submitBtn.click();

    expect(updateRolesSpy).toHaveBeenCalledWith(7, { roleNames: ['STAFF'] });
    expect(savedSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: 'edit-roles',
        profileKey: 7,
      }),
    );
  });

  it('shows backend 409/500 messages and HTTP 0 network fallback without closing modal', () => {
    fixture.componentRef.setInput('state', { mode: 'delete-account', profile: staffProfile });
    fixture.componentRef.setInput('currentProfileKey', 1);
    fixture.componentRef.setInput('adminCount', 2);
    fixture.detectChanges();

    const closedSpy = vi.fn();
    component.closed.subscribe(closedSpy);

    accountsServiceMock.deleteProfile.mockReturnValueOnce(
      throwError(() => ({ status: 409, error: { message: 'Existen registros asociados.' } })),
    );
    component.submit();
    fixture.detectChanges();

    expect(component.isSubmitting()).toBe(false);
    expect(component.errorMessage()).toBe('Existen registros asociados.');
    expect(closedSpy).not.toHaveBeenCalled();

    accountsServiceMock.deleteProfile.mockReturnValueOnce(
      throwError(() => ({ status: 0, error: null })),
    );
    component.submit();
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('No se pudo conectar con el servidor.');
    expect(closedSpy).not.toHaveBeenCalled();

    accountsServiceMock.deleteProfile.mockReturnValueOnce(
      throwError(() => ({ status: 500, error: 'Internal Server Error' })),
    );
    component.submit();
    fixture.detectChanges();

    expect(component.errorMessage()).toContain('(HTTP 500)');
  });

  it('blocks deleting the last ADMIN and requires confirmation checkbox on self-delete', () => {
    fixture.componentRef.setInput('state', { mode: 'delete-account', profile: adminProfile });
    fixture.componentRef.setInput('currentProfileKey', 1);
    fixture.componentRef.setInput('adminCount', 1);
    fixture.detectChanges();

    component.submit();
    expect(accountsServiceMock.deleteProfile).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('último administrador');

    fixture.componentRef.setInput('adminCount', 2);
    fixture.detectChanges();

    component.submit();
    expect(accountsServiceMock.deleteProfile).not.toHaveBeenCalled();
    expect(component.errorMessage()).toContain('cerrará su sesión');

    accountsServiceMock.deleteProfile.mockReturnValueOnce(
      of({ message: 'OK', profileKey: 1, preservedPlayerKey: null }),
    );
    component.selfConfirmChecked.set(true);
    component.submit();
    expect(accountsServiceMock.deleteProfile).toHaveBeenCalledWith(1);
  });
});
