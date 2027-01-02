import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, Subject, throwError } from 'rxjs';
import { Player } from '../../../../shared/models/player.model';
import { ClubService } from '../../../../shared/services/club.service';
import { PlacesService } from '../../../../shared/services/place.service';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { TennisCategoriesService } from '../../../../shared/services/tennis-category.service';
import { AuthService } from '../../../auth/services/auth.service';
import { PlayerCreateForm } from './player-create-form';

describe('PlayerCreateForm (SPEC-031)', () => {
  let fixture: ComponentFixture<PlayerCreateForm>;
  let permissions: ReturnType<typeof signal<string[]>>;

  const clubServiceMock = {
    getOptions: vi.fn().mockReturnValue(of([{ label: 'Tamanaco', value: 1 }])),
    create: vi.fn(),
  };

  const placesServiceMock = {
    findAll: vi.fn().mockReturnValue(of([{ placeKey: 1, name: 'Venezuela', place_placeKey: null }])),
    getOptionsByParent: vi.fn().mockReturnValue(of([{ label: 'Miranda', value: 2 }])),
  };

  const tennisCategoriesMock = {
    getRankingOptions: vi.fn().mockReturnValue(
      of([
        { label: 'FVT', value: 1 },
        { label: 'Club', value: 2 },
      ]),
    ),
    getCategoryOptions: vi.fn().mockImplementation((rankingKey: number) => {
      if (rankingKey === 1) {
        return of([
          { label: '1ra', value: 10 },
          { label: '2da', value: 11 },
        ]);
      }
      if (rankingKey === 2) {
        return of([{ label: 'Master', value: 20 }]);
      }
      return of([]);
    }),
    createRanking: vi.fn(),
    createCategory: vi.fn(),
  };

  const storageUploadMock = {
    compressAndUpload: vi.fn(),
  };

  beforeEach(async () => {
    vi.clearAllMocks();
    permissions = signal<string[]>(['accounts:manage', 'categories:create']);

    await TestBed.configureTestingModule({
      imports: [PlayerCreateForm],
      providers: [
        { provide: ClubService, useValue: clubServiceMock },
        { provide: PlacesService, useValue: placesServiceMock },
        { provide: TennisCategoriesService, useValue: tennisCategoriesMock },
        { provide: StorageUploadService, useValue: storageUploadMock },
        {
          provide: AuthService,
          useValue: {
            hasPermission: (slug: string) => permissions().includes(slug),
          },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(PlayerCreateForm);
    fixture.detectChanges();
  });

  it('renders red asterisks on required fields only and never renders (opcional)', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.querySelectorAll('.optional-tag').length).toBe(0);
    expect(el.textContent).not.toContain('(opcional)');

    const hasAsterisk = (forId: string) =>
      !!el.querySelector(`label[for="${forId}"] .required-mark`);

    expect(hasAsterisk('firstName')).toBe(true);
    expect(hasAsterisk('firstLastname')).toBe(true);
    expect(hasAsterisk('sex')).toBe(true);
    expect(hasAsterisk('docType')).toBe(true);
    expect(hasAsterisk('docNumber')).toBe(true);
    expect(hasAsterisk('email-address-0')).toBe(true);
    expect(hasAsterisk('phone-area-0')).toBe(true);
    expect(hasAsterisk('phone-op-0')).toBe(true);
    expect(hasAsterisk('phone-num-0')).toBe(true);
    expect(hasAsterisk('club-0')).toBe(true);
    expect(hasAsterisk('rankingKey-0')).toBe(true);
    expect(hasAsterisk('categoryKey-0')).toBe(true);

    expect(hasAsterisk('secondName')).toBe(false);
    expect(hasAsterisk('secondLastname')).toBe(false);
    expect(hasAsterisk('birthday')).toBe(false);
    expect(hasAsterisk('countryKey')).toBe(false);
    expect(hasAsterisk('stateKey')).toBe(false);
    expect(hasAsterisk('cityKey')).toBe(false);
    expect(hasAsterisk('photoOne')).toBe(false);
    expect(hasAsterisk('photoTwo')).toBe(false);
  });

  it('allows submitting and preloading a player without geographic location', () => {
    const comp = fixture.componentInstance;
    comp.form.patchValue({
      firstName: 'Luis',
      firstLastname: 'Gomez',
      sex: 'M',
      identityDocuments: { type: 'V', docNumber: '20111222' },
    });
    comp.emails.at(0).patchValue({ address: 'luis@tamanaco.org' });
    comp.phones.at(0).patchValue({ areaCode: '+58', operatorCode: '414', phoneNumber: '1234567' });
    comp.clubs.at(0).setValue(1);
    comp.categories.at(0).patchValue({ rankingKey: 1, tennisCategory_catKey: 10 });

    expect(comp.form.valid).toBe(true);
    const emitSpy = vi.fn();
    comp.formSubmit.subscribe(emitSpy);
    comp.onSubmit();

    expect(emitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Luis',
        place_placeKey: null,
      }),
    );

    const playerWithoutPlace: Player = {
      profileKey: 12,
      firstName: 'Sofia',
      firstLastname: 'Rojas',
      sex: 'F',
      place_placeKey: null,
      place: null,
      identityDocument: { type: 'V', docNumber: '29999888' },
      emails: [{ address: 'sofia@tamanaco.org' }],
      phones: [
        {
          phoneKey: 2,
          Player_profileKey: 12,
          areaCode: '+58',
          operatorCode: '412',
          phoneNumber: '9876543',
        },
      ],
      playerClubs: [{ playerClubKey: 2, Player_profileKey: 12, Club_clubKey: 1 }],
      playerTennisCategories: [
        {
          plaTenCatKey: 5,
          rankingPoints: 2,
          lastUpdate: '2026-01-01',
          player_profileKey: 12,
          tennisCategory_catKey: 10,
          tennisCategory: {
            catKey: 10,
            categoryName: '1ra',
            ranking_rankingKey: 1,
            description: '',
            type: 'OPEN',
          },
        },
      ],
    };

    fixture.componentRef.setInput('initialPlayer', playerWithoutPlace);
    fixture.detectChanges();

    expect(comp.form.controls.countryKey.value).toBeNull();
    expect(comp.form.controls.stateKey.value).toBeNull();
    expect(comp.form.controls.place_placeKey.value).toBeNull();
  });

  it('shows inline catalog creation buttons only for ADMIN permissions', () => {
    const el: HTMLElement = fixture.nativeElement;
    expect(el.textContent).toContain('Nuevo club');
    expect(el.textContent).toContain('Nuevo ranking');
    expect(el.textContent).toContain('Nueva categoría');

    permissions.set(['players:create', 'players:update']);
    fixture.detectChanges();

    expect(el.textContent).not.toContain('Nuevo club');
    expect(el.textContent).not.toContain('Nuevo ranking');
    expect(el.textContent).not.toContain('Nueva categoría');
  });

  it('supports adding/removing multiple categories and blocks duplicate category submissions', () => {
    const comp = fixture.componentInstance;
    expect(comp.categories.length).toBe(1);

    comp.addCategory();
    expect(comp.categories.length).toBe(2);

    comp.categories.at(0).patchValue({ rankingKey: 1, tennisCategory_catKey: 10 });
    comp.categories.at(1).patchValue({ rankingKey: 1, tennisCategory_catKey: 10 });
    fixture.detectChanges();

    expect(comp.hasDuplicateCategories()).toBe(true);
    expect(fixture.nativeElement.querySelector('.duplicate-alert')?.textContent).toContain(
      'misma categoría',
    );

    const emitSpy = vi.fn();
    comp.formSubmit.subscribe(emitSpy);
    comp.onSubmit();
    expect(emitSpy).not.toHaveBeenCalled();

    comp.categories.at(1).patchValue({ rankingKey: 2, tennisCategory_catKey: 20 });
    fixture.detectChanges();
    expect(comp.hasDuplicateCategories()).toBe(false);

    comp.removeCategory(1);
    expect(comp.categories.length).toBe(1);
  });

  it('preloads all player categories on edit and emits tennisCategoriesKeys array', () => {
    const comp = fixture.componentInstance;
    const player: Player = {
      profileKey: 7,
      firstName: 'Ana',
      secondName: 'Maria',
      firstLastname: 'Perez',
      secondLastname: 'Lopez',
      birthday: '1998-05-10',
      sex: 'F',
      place_placeKey: 3,
      place: {
        placeKey: 3,
        name: 'Caracas',
        type: 'CITY',
        place_placeKey: 2,
        place: {
          placeKey: 2,
          name: 'Miranda',
          type: 'STATE',
          place_placeKey: 1,
          place: { placeKey: 1, name: 'Venezuela', type: 'COUNTRY', place_placeKey: null },
        },
      },
      identityDocument: { type: 'V', docNumber: '25123456' },
      emails: [{ address: 'ana@tamanaco.org' }],
      phones: [
        {
          phoneKey: 1,
          Player_profileKey: 7,
          areaCode: '+58',
          operatorCode: '414',
          phoneNumber: '5551234',
        },
      ],
      playerClubs: [{ playerClubKey: 1, Player_profileKey: 7, Club_clubKey: 1 }],
      playerTennisCategories: [
        {
          plaTenCatKey: 1,
          rankingPoints: 3,
          lastUpdate: '2026-01-01',
          player_profileKey: 7,
          tennisCategory_catKey: 10,
          tennisCategory: {
            catKey: 10,
            categoryName: '1ra',
            ranking_rankingKey: 1,
            description: '',
            type: 'OPEN',
          },
        },
        {
          plaTenCatKey: 2,
          rankingPoints: 1,
          lastUpdate: '2026-01-01',
          player_profileKey: 7,
          tennisCategory_catKey: 20,
          tennisCategory: {
            catKey: 20,
            categoryName: 'Master',
            ranking_rankingKey: 2,
            description: '',
            type: 'OPEN',
          },
        },
      ],
    };

    fixture.componentRef.setInput('initialPlayer', player);
    fixture.detectChanges();

    expect(comp.categories.length).toBe(2);
    expect(comp.categories.at(0).getRawValue()).toEqual({
      rankingKey: 1,
      tennisCategory_catKey: 10,
      rankingPoints: 3,
      lastUpdate: '2026-01-01',
    });
    expect(comp.categories.at(1).getRawValue()).toEqual({
      rankingKey: 2,
      tennisCategory_catKey: 20,
      rankingPoints: 1,
      lastUpdate: '2026-01-01',
    });

    const emitSpy = vi.fn();
    comp.formSubmit.subscribe(emitSpy);
    comp.onSubmit();

    expect(emitSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        firstName: 'Ana',
        tennisCategoriesKeys: [10, 20],
        tennisCategories: [
          {
            tennisCategory_catKey: 10,
            rankingPoints: 3,
            lastUpdate: '2026-01-01T12:00:00.000Z',
          },
          {
            tennisCategory_catKey: 20,
            rankingPoints: 1,
            lastUpdate: '2026-01-01T12:00:00.000Z',
          },
        ],
        clubsKeys: [1],
      }),
    );
  });

  it('auto-selects newly created club, ranking, and category without losing form progress', () => {
    const comp = fixture.componentInstance;
    comp.form.controls.firstName.setValue('Carlos');
    comp.form.controls.firstLastname.setValue('Mendoza');

    comp.onCatalogCreated({
      mode: 'club',
      targetIndex: 0,
      item: { clubKey: 99, clubName: 'Club Altamira', Place_placeKey: 3 },
    });
    expect(comp.getClubControl(0).value).toBe(99);
    expect(comp.clubOptions().some((opt) => opt.value === 99)).toBe(true);
    expect(comp.form.controls.firstName.value).toBe('Carlos');

    comp.onCatalogCreated({
      mode: 'ranking',
      targetIndex: 0,
      item: { rankingKey: 7, name: 'Interclubes' },
    });
    expect(comp.getCategoryRankingControl(0).value).toBe(7);
    expect(comp.rankingOptions().some((opt) => opt.value === 7)).toBe(true);
    expect(comp.form.controls.firstLastname.value).toBe('Mendoza');

    comp.onCatalogCreated({
      mode: 'category',
      targetIndex: 0,
      item: {
        catKey: 77,
        categoryName: '3ra Libre',
        ranking_rankingKey: 7,
        description: '',
        type: 'OPEN',
      },
    });
    expect(comp.getCategoryValueControl(0).value).toBe(77);
    expect(comp.categoriesByRanking()[7].some((opt) => opt.value === 77)).toBe(true);
    expect(comp.form.controls.firstName.value).toBe('Carlos');
  });

  it('SPEC-033: disables submit while uploading, stores objectKey (not Base64), and preserves previous photo on error', () => {
    const comp = fixture.componentInstance;
    const uploadSubject = new Subject<{
      stage: 'compressing' | 'uploading' | 'done';
      progress: number;
      objectKey?: string;
      publicUrl?: string;
    }>();
    storageUploadMock.compressAndUpload.mockReturnValueOnce(uploadSubject.asObservable());

    comp.form.controls.photoOne.setValue('players/existing.webp');
    comp.photoOnePreview.set('https://cdn.tamanaco.test/players/existing.webp');

    const file = new File(['raw'], 'avatar.png', { type: 'image/png' });
    comp.onPhotoSelected('photoOne', file);
    fixture.detectChanges();

    expect(comp.isUploadingPhotos()).toBe(true);
    const submitBtn: HTMLButtonElement | null =
      fixture.nativeElement.querySelector('button[type="submit"]');
    expect(submitBtn?.disabled).toBe(true);

    uploadSubject.next({ stage: 'uploading', progress: 45 });
    expect(comp.photoOneState().progress).toBe(45);

    uploadSubject.next({
      stage: 'done',
      progress: 100,
      objectKey: 'players/new-uuid.webp',
      publicUrl: 'https://cdn.tamanaco.test/players/new-uuid.webp',
    });
    uploadSubject.complete();
    fixture.detectChanges();

    expect(comp.isUploadingPhotos()).toBe(false);
    expect(comp.form.controls.photoOne.value).toBe('players/new-uuid.webp');
    expect(comp.photoOnePreview()).toBe('https://cdn.tamanaco.test/players/new-uuid.webp');

    storageUploadMock.compressAndUpload.mockReturnValueOnce(
      throwError(() => new Error('Tu navegador no soporta codificación WebP.')),
    );
    comp.onPhotoSelected('photoOne', file);
    fixture.detectChanges();

    expect(comp.form.controls.photoOne.value).toBe('players/new-uuid.webp');
    expect(comp.photoOneState().error).toContain('WebP');
  });

  it('TAM-6: validates rankingPoints >= 0 and lastUpdate valid date', () => {
    const comp = fixture.componentInstance;
    const ptsCtrl = comp.getCategoryPointsControl(0);
    const dateCtrl = comp.getCategoryLastUpdateControl(0);

    ptsCtrl.setValue(-5);
    expect(ptsCtrl.invalid).toBe(true);
    expect(comp.getControlErrorMessage(ptsCtrl)).toBe('El valor debe ser mayor o igual a 0');

    ptsCtrl.setValue(350);
    expect(ptsCtrl.valid).toBe(true);

    dateCtrl.setValue('2026-02-31');
    expect(dateCtrl.hasError('invalidDate')).toBe(true);
    expect(comp.getControlErrorMessage(dateCtrl)).toBe('Ingresa una fecha válida');

    dateCtrl.setValue('2026-12-15');
    expect(dateCtrl.valid).toBe(true);
  });

  it('TAM-4/5: clears serverConflict inline error when user edits the conflicting field', () => {
    const comp = fixture.componentInstance;
    fixture.componentRef.setInput('serverFieldErrors', {
      docNumber: 'Documento duplicado',
      phone: 'Teléfono duplicado',
    });
    fixture.detectChanges();

    const docCtrl = comp.getControl('identityDocuments.docNumber');
    const phoneCtrl = comp.getPhoneControl(0, 'phoneNumber');
    expect(docCtrl.hasError('serverConflict')).toBe(true);
    expect(phoneCtrl.hasError('serverConflict')).toBe(true);

    docCtrl.setValue('99999999');
    expect(docCtrl.hasError('serverConflict')).toBe(false);
    expect(phoneCtrl.hasError('serverConflict')).toBe(true);

    phoneCtrl.setValue('7654321');
    expect(phoneCtrl.hasError('serverConflict')).toBe(false);
  });
});
