import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter, Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CreatePlayerPayload } from '../../../../shared/models/player.model';
import { ClubService } from '../../../../shared/services/club.service';
import { PlacesService } from '../../../../shared/services/place.service';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { TamanacoCategoriesService } from '../../../../shared/services/tamanaco-category.service';
import { TennisCategoriesService } from '../../../../shared/services/tennis-category.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { AuthService } from '../../../auth/services/auth.service';
import { PlayersService } from '../../services/players.service';
import { CreatePlayers } from './create-players';

describe('CreatePlayers (TAM-4 & TAM-5)', () => {
  let component: CreatePlayers;
  let fixture: ComponentFixture<CreatePlayers>;
  let playersServiceMock: {
    findById: ReturnType<typeof vi.fn>;
    create: ReturnType<typeof vi.fn>;
    update: ReturnType<typeof vi.fn>;
  };

  const samplePayload: CreatePlayerPayload = {
    firstName: 'Carlos',
    secondName: null,
    firstLastname: 'Mendoza',
    secondLastname: null,
    birthday: null,
    sex: 'M',
    place_placeKey: null,
    tamanacoCategoryKey: 2,
    photoOne: null,
    photoTwo: null,
    identityDocuments: { type: 'V', docNumber: '20123456' },
    emails: [{ address: 'carlos@tamanaco.org' }],
    phones: [{ areaCode: '+58', operatorCode: '414', phoneNumber: '1234567' }],
    tennisCategoriesKeys: [10],
    tennisCategories: [{ tennisCategory_catKey: 10, rankingPoints: 250, lastUpdate: '2026-12-01T12:00:00.000Z' }],
    clubsKeys: [1],
  };

  beforeEach(async () => {
    playersServiceMock = {
      findById: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
    };

    await TestBed.configureTestingModule({
      imports: [CreatePlayers],
      providers: [
        provideRouter([]),
        { provide: PlayersService, useValue: playersServiceMock },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn() } },
        { provide: ClubService, useValue: { getOptions: vi.fn().mockReturnValue(of([])) } },
        { provide: PlacesService, useValue: { findAll: vi.fn().mockReturnValue(of([])), getOptionsByParent: vi.fn().mockReturnValue(of([])) } },
        { provide: TamanacoCategoriesService, useValue: { getOptions: vi.fn().mockReturnValue(of([{ label: '2da Tamanaco', value: 2 }])) } },
        { provide: TennisCategoriesService, useValue: { getRankingOptions: vi.fn().mockReturnValue(of([])), getCategoryOptions: vi.fn().mockReturnValue(of([])) } },
        { provide: StorageUploadService, useValue: { compressAndUpload: vi.fn() } },
        { provide: AuthService, useValue: { hasPermission: () => true } },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CreatePlayers);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
  });

  it('maps 409 Conflict for duplicate phone to inline phone error (TAM-4)', () => {
    playersServiceMock.create.mockReturnValueOnce(
      throwError(() => ({
        status: 409,
        error: { message: 'Ya existe un jugador registrado con ese número de teléfono.' },
      })),
    );

    component.handlePlayerSubmit(samplePayload);
    fixture.detectChanges();

    expect(component.serverFieldErrors()).toEqual({
      phone: 'Ya existe un jugador registrado con ese número de teléfono.',
    });
    const phoneInput = fixture.nativeElement.querySelector('#phone-num-0') as HTMLInputElement;
    expect(phoneInput.classList.contains('invalid')).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      'Ya existe un jugador registrado con ese número de teléfono.',
    );
  });

  it('maps 409 Conflict for duplicate identity document to inline docNumber error (TAM-5)', () => {
    playersServiceMock.create.mockReturnValueOnce(
      throwError(() => ({
        status: 409,
        error: { message: 'Ya existe un jugador registrado con ese documento de identidad.' },
      })),
    );

    component.handlePlayerSubmit(samplePayload);
    fixture.detectChanges();

    expect(component.serverFieldErrors()).toEqual({
      docNumber: 'Ya existe un jugador registrado con ese documento de identidad.',
    });
    const docInput = fixture.nativeElement.querySelector('form-field[id="docNumber"] input') as HTMLInputElement;
    expect(docInput.classList.contains('invalid')).toBe(true);
    expect(fixture.nativeElement.textContent).toContain(
      'Ya existe un jugador registrado con ese documento de identidad.',
    );
  });

  it('maps 409 Conflict for duplicate email to inline email error', () => {
    playersServiceMock.create.mockReturnValueOnce(
      throwError(() => ({
        status: 409,
        error: { message: 'Ya existe un jugador con ese correo electrónico.' },
      })),
    );

    component.handlePlayerSubmit(samplePayload);
    fixture.detectChanges();

    expect(component.serverFieldErrors()).toEqual({
      email: 'Ya existe un jugador con ese correo electrónico.',
    });
    const emailInput = fixture.nativeElement.querySelector('#email-address-0') as HTMLInputElement;
    expect(emailInput.classList.contains('invalid')).toBe(true);
  });

  it('forwards tamanacoCategoryKey when creating a player (TAM-17)', () => {
    const router = TestBed.inject(Router);
    vi.spyOn(router, 'navigate').mockResolvedValue(true);
    playersServiceMock.create.mockReturnValueOnce(of({ profileKey: 55, ...samplePayload }));

    component.handlePlayerSubmit(samplePayload);

    expect(playersServiceMock.create).toHaveBeenCalledWith(
      expect.objectContaining({
        tamanacoCategoryKey: 2,
      }),
    );
    expect(router.navigate).toHaveBeenCalledWith(['/backoffice/players']);
  });
});
