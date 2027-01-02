import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { AuthService } from '../../../auth/services/auth.service';
import { PlayerPortalService } from '../../services/player-portal.service';
import { PortalProfile } from './portal-profile';

describe('PortalProfile (SPEC-039)', () => {
  let fixture: ComponentFixture<PortalProfile>;
  let component: PortalProfile;
  const deactivateMyProfile = vi.fn().mockReturnValue(of({ deactivated: true }));
  const logout = vi.fn();

  beforeEach(async () => {
    vi.clearAllMocks();
    await TestBed.configureTestingModule({
      imports: [PortalProfile],
      providers: [
        {
          provide: PlayerPortalService,
          useValue: {
            getMyProfile: () =>
              of({
                profileKey: 101,
                firstName: 'Carlos',
                secondName: null,
                firstLastname: 'Mendoza',
                secondLastname: null,
                birthday: '1998-05-10',
                sex: 'Masculino',
                photoOne: null,
                photoTwo: null,
                photoOneUrl: null,
                photoTwoUrl: null,
                place_placeKey: null,
                identityDocument: { type: 'V', docNumber: '28100201' },
                emails: [{ emailKey: 1, address: 'carlos@tamanaco.com' }],
                phones: [],
                playerClubs: [{ club: { clubKey: 1, clubName: 'Tamanaco' } }],
                playerTennisCategories: [
                  {
                    rankingPoints: 400,
                    tennisCategory: { catKey: 2, categoryName: 'Segunda', ranking: { name: 'FVT' } },
                  },
                ],
                stats: null,
              }),
            listClubs: () => of([{ clubKey: 1, clubName: 'Tamanaco' }]),
            listPlaces: () => of([]),
            updateMyProfile: vi.fn(),
            updateMyEmail: vi.fn(),
            updateMyPassword: vi.fn(),
            deactivateMyProfile,
          },
        },
        {
          provide: AuthService,
          useValue: {
            currentUser: signal({ email: 'carlos@tamanaco.com' }),
            refreshSession: () => of(null),
            applyAuthResponse: vi.fn(),
            logout,
          },
        },
        {
          provide: ToastService,
          useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn() },
        },
        {
          provide: StorageUploadService,
          useValue: { compressAndUpload: vi.fn() },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PortalProfile);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('displays tennis categories and ranking as read-only', () => {
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Categorías y ranking (solo lectura)');
    expect(text).toContain('Segunda · 400 pts');
  });

  it('requires confirmation checkbox and current password before soft-delete', () => {
    component.activeTab.set('security');
    fixture.detectChanges();

    component.openDeactivateModal();
    fixture.detectChanges();

    component.confirmDeactivate();
    expect(deactivateMyProfile).not.toHaveBeenCalled();
    expect(component.deactivateError()).toContain('casilla');

    component.deactivateForm.patchValue({ confirmed: true, currentPassword: '' });
    component.confirmDeactivate();
    expect(deactivateMyProfile).not.toHaveBeenCalled();
    expect(component.deactivateError()).toContain('contraseña');

    component.deactivateForm.patchValue({ confirmed: true, currentPassword: 'Secret123!' });
    component.confirmDeactivate();
    expect(deactivateMyProfile).toHaveBeenCalledWith({ currentPassword: 'Secret123!' });
    expect(logout).toHaveBeenCalledTimes(1);
  });
});
