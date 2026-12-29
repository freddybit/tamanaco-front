import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { ManageTournaments } from './manage-tournaments';
import { TournamentsService } from '../../services/tournaments.service';
import { AuthService } from '../../../auth/services/auth.service';

describe('ManageTournaments (SPEC-022 / SPEC-034)', () => {
  let fixture: ComponentFixture<ManageTournaments>;
  let component: ManageTournaments;
  let createSpy: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    createSpy = vi.fn().mockReturnValue(of({}));
    await TestBed.configureTestingModule({
      imports: [ManageTournaments],
      providers: [
        provideRouter([]),
        {
          provide: TournamentsService,
          useValue: {
            findAll: vi.fn().mockReturnValue(
              of([
                {
                  tourKey: 1,
                  tourName: 'Open Tamanaco',
                  tourDescription: 'Torneo principal',
                  startDate: '2026-12-20T00:00:00Z',
                  endDate: null,
                  status: 'OPEN',
                  modality: 'SINGLES',
                  defaultFee: 40,
                  logo: 'tournaments/logos/open.webp',
                  logoUrl: 'https://cdn.tamanaco.test/tournaments/logos/open.webp',
                  banner: null,
                  bannerUrl: null,
                  sponsorImage: null,
                  sponsorImageUrl: null,
                  primaryColor: '#FACC15',
                  secondaryColor: null,
                  tertiaryColor: null,
                  participantsCount: 8,
                  stagesCount: 1,
                },
              ]),
            ),
            getCategories: vi.fn().mockReturnValue(of([{ catKey: 1, categoryName: '1ra' }])),
            create: createSpy,
            update: vi.fn().mockReturnValue(of({})),
          },
        },
        {
          provide: StorageUploadService,
          useValue: {
            compressAndUpload: vi.fn().mockReturnValue(
              of({
                stage: 'done',
                progress: 100,
                objectKey: 'tournaments/logos/new.webp',
                publicUrl: 'https://cdn.tamanaco.test/tournaments/logos/new.webp',
              }),
            ),
          },
        },
        {
          provide: AuthService,
          useValue: { hasPermission: () => true },
        },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(ManageTournaments);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('renders tournament cards with logo and opens create modal requiring logo', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.textContent).toContain('Open Tamanaco');
    const logoImg = el.querySelector('.tour-logo img') as HTMLImageElement | null;
    expect(logoImg?.getAttribute('src')).toBe('https://cdn.tamanaco.test/tournaments/logos/open.webp');

    component.openCreateModal();
    fixture.detectChanges();
    expect(component.modalOpen()).toBe(true);
    expect(el.textContent).toContain('Nuevo Torneo');
    expect(component.form.valid).toBe(false);

    component.form.patchValue({ tourName: 'Copa Verano', categoryKey: 1, primaryColor: '#1e40af' });
    component.saveTournament();
    expect(createSpy).not.toHaveBeenCalled();
    expect(component.modalError()).toContain('logo');

    component.onImageSelected('logo', new File(['x'], 'logo.png', { type: 'image/png' }));
    component.saveTournament();
    expect(createSpy).toHaveBeenCalledWith(
      expect.objectContaining({
        tourName: 'Copa Verano',
        logo: 'tournaments/logos/new.webp',
        primaryColor: '#1E40AF',
      }),
    );
  });

  it('renders accessible contrast color preview for light primary color', () => {
    component.openCreateModal();
    component.form.controls.primaryColor.setValue('#FACC15');
    fixture.detectChanges();
    expect(component.getContrastTextColor(component.pickerValue('primaryColor'))).toBe('#0F172A');
  });

  it('shows KPI strip counters, fallback banner gradient, singular "1 fase" and omits sponsor from list cards', () => {
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('.tour-summary-strip')?.textContent).toContain('1');
    expect(el.querySelector('.card-banner.is-fallback')).not.toBeNull();
    expect(el.textContent).toContain('1 fase');
    expect(el.textContent).not.toContain('1 fases');
    expect(el.textContent).not.toContain('Patrocinado por');
    expect(component.openCount()).toBe(1);
    expect(component.inProgressCount()).toBe(0);
  });
});
