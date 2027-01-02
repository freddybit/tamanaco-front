import { DatePipe, CurrencyPipe } from '@angular/common';
import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import {
  MediaUploadPurpose,
  StorageUploadService,
} from '../../../../shared/services/storage-upload.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import {
  ImageUploadField,
  ImageUploadStatus,
} from '../../../../shared/ui/molecules/image-upload-field/image-upload-field';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { DeleteTournamentModal } from '../../components/delete-tournament-modal/delete-tournament-modal';
import type {
  CategoryOption,
  DeleteTournamentResponse,
  TournamentBranch,
  TournamentItem,
  TournamentModality,
  TournamentStatus,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  MODALITY_LABELS,
  TOURNAMENT_BRANCH_LABELS,
  TOURNAMENT_STATUS_LABELS,
} from '../../utils/tournament-labels.util';
import {
  buildTournamentThemeVars,
  DEFAULT_TOURNAMENT_LOGO_URL,
  DEFAULT_TOURNAMENT_PRIMARY_COLOR,
  getContrastTextColor,
  isValidHexColor,
  normalizeHexColor,
  resolveTournamentLogoUrl,
} from '../../utils/tournament-theme.util';

type TournamentImageSlot = 'logo' | 'banner' | 'sponsorImage';

interface SlotUploadState {
  status: ImageUploadStatus;
  progress: number;
  error: string | null;
}

const HEX_PATTERN = /^#[0-9A-Fa-f]{6}$/;

const SLOT_PURPOSE_MAP: Record<TournamentImageSlot, MediaUploadPurpose> = {
  logo: 'tournament-logo',
  banner: 'tournament-banner',
  sponsorImage: 'tournament-sponsor',
};

@Component({
  selector: 'manage-tournaments',
  imports: [
    CurrencyPipe,
    DatePipe,
    FormsModule,
    ReactiveFormsModule,
    RouterLink,
    FinanceModal,
    DeleteTournamentModal,
    ImageUploadField,
    ImgFallbackDirective,
    AppIcon,
    AppSkeleton,
    EmptyState,
    ErrorState,
  ],
  templateUrl: './manage-tournaments.html',
  styleUrl: './manage-tournaments.css',
})
export class ManageTournaments implements OnInit {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly storageUploadService = inject(StorageUploadService);
  private readonly toastService = inject(ToastService);
  private readonly destroyRef = inject(DestroyRef);
  readonly authService = inject(AuthService);

  private readonly uploadSubscriptions = new Map<TournamentImageSlot, Subscription>();

  readonly tournaments = signal<TournamentItem[]>([]);
  readonly categories = signal<CategoryOption[]>([]);
  readonly search = signal<string>('');
  readonly statusFilter = signal<string>('');
  readonly modalityFilter = signal<string>('');
  readonly categoryFilter = signal<string>('');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly modalOpen = signal<boolean>(false);
  readonly deletingTournament = signal<TournamentItem | null>(null);
  readonly editingTourKey = signal<number | null>(null);
  readonly editingHasParticipants = signal<boolean>(false);
  readonly isSubmitting = signal<boolean>(false);
  readonly modalError = signal<string | null>(null);

  readonly logoPreview = signal<string | null>(null);
  readonly bannerPreview = signal<string | null>(null);
  readonly sponsorPreview = signal<string | null>(null);

  readonly logoState = signal<SlotUploadState>({ status: 'idle', progress: 0, error: null });
  readonly bannerState = signal<SlotUploadState>({ status: 'idle', progress: 0, error: null });
  readonly sponsorState = signal<SlotUploadState>({ status: 'idle', progress: 0, error: null });

  readonly isUploadingMedia = computed(() =>
    [this.logoState(), this.bannerState(), this.sponsorState()].some(
      (s) => s.status === 'compressing' || s.status === 'uploading',
    ),
  );

  readonly defaultPrimaryColor = DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  readonly getContrastTextColor = getContrastTextColor;
  readonly buildThemeVars = buildTournamentThemeVars;
  readonly resolveLogoUrl = resolveTournamentLogoUrl;

  readonly form = new FormGroup({
    tourName: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(100)],
    }),
    tourDescription: new FormControl<string>('', { nonNullable: true }),
    modality: new FormControl<TournamentModality>('SINGLES', { nonNullable: true }),
    branch: new FormControl<TournamentBranch>('MIXED', { nonNullable: true }),
    status: new FormControl<TournamentStatus>('DRAFT', { nonNullable: true }),
    defaultFee: new FormControl<string>('0', {
      nonNullable: true,
      validators: [Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
    categoryKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    startDate: new FormControl<string>('', { nonNullable: true }),
    endDate: new FormControl<string>('', { nonNullable: true }),
    logo: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(500)],
    }),
    banner: new FormControl<string | null>(null, [Validators.maxLength(500)]),
    sponsorImage: new FormControl<string | null>(null, [Validators.maxLength(500)]),
    primaryColor: new FormControl<string>(DEFAULT_TOURNAMENT_PRIMARY_COLOR, {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(HEX_PATTERN)],
    }),
    secondaryColor: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.pattern(/^$|^#[0-9A-Fa-f]{6}$/)],
    }),
    tertiaryColor: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.pattern(/^$|^#[0-9A-Fa-f]{6}$/)],
    }),
  });

  readonly statusLabels = TOURNAMENT_STATUS_LABELS;
  readonly modalityLabels = MODALITY_LABELS;
  readonly branchLabels = TOURNAMENT_BRANCH_LABELS;

  readonly inProgressCount = computed(
    () => this.tournaments().filter((t) => t.status === 'IN_PROGRESS').length,
  );
  readonly openCount = computed(
    () => this.tournaments().filter((t) => t.status === 'OPEN').length,
  );
  readonly completedCount = computed(
    () => this.tournaments().filter((t) => t.status === 'COMPLETED').length,
  );

  readonly filteredTournaments = computed(() => {
    const q = this.search().trim().toLowerCase();
    const st = this.statusFilter();
    const mod = this.modalityFilter();
    const cat = this.categoryFilter();
    return this.tournaments().filter((t) => {
      if (st && t.status !== st) return false;
      if (mod && t.modality !== mod) return false;
      if (cat && String(t.tennisCategory_catKey ?? t.tennisCategory?.catKey ?? '') !== cat) return false;
      if (
        q &&
        !t.tourName.toLowerCase().includes(q) &&
        !(t.tourDescription ?? '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.cancelAllUploads();
    });
  }

  ngOnInit(): void {
    this.loadTournaments();
    this.tournamentsService.getCategories().subscribe({
      next: (cats) => this.categories.set(cats ?? []),
      error: () => {},
    });
  }

  private cancelAllUploads(): void {
    for (const sub of this.uploadSubscriptions.values()) {
      sub.unsubscribe();
    }
    this.uploadSubscriptions.clear();
  }

  private setSlotState(slot: TournamentImageSlot, state: SlotUploadState): void {
    if (slot === 'logo') this.logoState.set(state);
    else if (slot === 'banner') this.bannerState.set(state);
    else this.sponsorState.set(state);
  }

  private setSlotPreview(slot: TournamentImageSlot, url: string | null): void {
    if (slot === 'logo') this.logoPreview.set(url);
    else if (slot === 'banner') this.bannerPreview.set(url);
    else this.sponsorPreview.set(url);
  }

  onSearch(event: Event): void {
    this.search.set((event.target as HTMLInputElement).value);
  }

  loadTournaments(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.tournamentsService.findAll().subscribe({
      next: (items) => {
        this.tournaments.set(items);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar los torneos registrados.',
        );
      },
    });
  }

  openCreateModal(): void {
    this.cancelAllUploads();
    this.editingTourKey.set(null);
    this.editingHasParticipants.set(false);
    this.form.controls.modality.enable();
    this.form.reset({
      tourName: '',
      tourDescription: '',
      modality: 'SINGLES',
      branch: 'MIXED',
      status: 'DRAFT',
      defaultFee: '0',
      categoryKey: this.categories()[0]?.catKey ?? null,
      startDate: '',
      endDate: '',
      logo: '',
      banner: null,
      sponsorImage: null,
      primaryColor: DEFAULT_TOURNAMENT_PRIMARY_COLOR,
      secondaryColor: '',
      tertiaryColor: '',
    });
    this.logoPreview.set(null);
    this.bannerPreview.set(null);
    this.sponsorPreview.set(null);
    this.logoState.set({ status: 'idle', progress: 0, error: null });
    this.bannerState.set({ status: 'idle', progress: 0, error: null });
    this.sponsorState.set({ status: 'idle', progress: 0, error: null });
    this.modalError.set(null);
    this.modalOpen.set(true);
  }

  openEditModal(tour: TournamentItem): void {
    this.cancelAllUploads();
    this.editingTourKey.set(tour.tourKey);
    const hasParts = (tour.participantsCount ?? 0) > 0;
    this.editingHasParticipants.set(hasParts);
    if (hasParts) this.form.controls.modality.disable();
    else this.form.controls.modality.enable();

    const logoVal = tour.logo ?? DEFAULT_TOURNAMENT_LOGO_URL;
    this.form.reset({
      tourName: tour.tourName,
      tourDescription: tour.tourDescription ?? '',
      modality: tour.modality ?? 'SINGLES',
      branch: tour.branch ?? 'MIXED',
      status: tour.status ?? 'DRAFT',
      defaultFee: String(Number(tour.defaultFee ?? 0)),
      categoryKey: tour.tennisCategory_catKey ?? tour.tennisCategory?.catKey ?? null,
      startDate: tour.startDate ? tour.startDate.slice(0, 10) : '',
      endDate: tour.endDate ? tour.endDate.slice(0, 10) : '',
      logo: logoVal,
      banner: tour.banner ?? null,
      sponsorImage: tour.sponsorImage ?? null,
      primaryColor: normalizeHexColor(tour.primaryColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR,
      secondaryColor: normalizeHexColor(tour.secondaryColor) ?? '',
      tertiaryColor: normalizeHexColor(tour.tertiaryColor) ?? '',
    });
    this.logoPreview.set(resolveTournamentLogoUrl(tour.logoUrl, logoVal));
    this.bannerPreview.set(tour.bannerUrl ?? tour.banner ?? null);
    this.sponsorPreview.set(tour.sponsorImageUrl ?? tour.sponsorImage ?? null);
    this.logoState.set({ status: 'idle', progress: 0, error: null });
    this.bannerState.set({ status: 'idle', progress: 0, error: null });
    this.sponsorState.set({ status: 'idle', progress: 0, error: null });
    this.modalError.set(null);
    this.modalOpen.set(true);
  }

  onImageSelected(slot: TournamentImageSlot, file: File): void {
    this.uploadSubscriptions.get(slot)?.unsubscribe();
    this.setSlotState(slot, { status: 'compressing', progress: 5, error: null });

    const sub = this.storageUploadService
      .compressAndUpload(file, SLOT_PURPOSE_MAP[slot])
      .subscribe({
        next: (evt) => {
          if (evt.stage === 'uploading') {
            this.setSlotState(slot, { status: 'uploading', progress: evt.progress, error: null });
          } else if (evt.stage === 'done' && evt.objectKey) {
            if (slot === 'logo') {
              this.form.controls.logo.setValue(evt.objectKey);
            } else {
              this.form.controls[slot].setValue(evt.objectKey);
            }
            this.setSlotPreview(slot, evt.publicUrl ?? evt.objectKey);
            this.setSlotState(slot, { status: 'done', progress: 100, error: null });
          }
        },
        error: (err) => {
          const msg =
            err?.error?.message || err?.message || 'No se pudo subir la imagen en formato WebP.';
          this.setSlotState(slot, { status: 'error', progress: 0, error: msg });
        },
      });

    this.uploadSubscriptions.set(slot, sub);
  }

  onImageRemoved(slot: TournamentImageSlot): void {
    this.uploadSubscriptions.get(slot)?.unsubscribe();
    this.uploadSubscriptions.delete(slot);
    if (slot === 'logo') {
      this.form.controls.logo.setValue('');
    } else {
      this.form.controls[slot].setValue(null);
    }
    this.setSlotPreview(slot, null);
    this.setSlotState(slot, { status: 'idle', progress: 0, error: null });
  }

  pickerValue(controlName: 'primaryColor' | 'secondaryColor' | 'tertiaryColor'): string {
    const raw = this.form.controls[controlName].value;
    return isValidHexColor(raw) ? raw.trim().toUpperCase() : DEFAULT_TOURNAMENT_PRIMARY_COLOR;
  }

  onColorPickerInput(
    controlName: 'primaryColor' | 'secondaryColor' | 'tertiaryColor',
    event: Event,
  ): void {
    const value = (event.target as HTMLInputElement).value.toUpperCase();
    this.form.controls[controlName].setValue(value);
  }

  onHexTextBlur(controlName: 'primaryColor' | 'secondaryColor' | 'tertiaryColor'): void {
    const val = this.form.controls[controlName].value;
    const normalized = normalizeHexColor(val);
    if (normalized) {
      this.form.controls[controlName].setValue(normalized);
    } else if (!val.trim() && controlName === 'primaryColor') {
      this.form.controls.primaryColor.setValue(DEFAULT_TOURNAMENT_PRIMARY_COLOR);
    }
  }

  clearOptionalColor(controlName: 'secondaryColor' | 'tertiaryColor'): void {
    this.form.controls[controlName].setValue('');
  }

  resetFilters(): void {
    this.search.set('');
    this.statusFilter.set('');
    this.modalityFilter.set('');
    this.categoryFilter.set('');
  }

  closeModal(): void {
    this.cancelAllUploads();
    this.modalOpen.set(false);
  }

  onTournamentDeleted(res: DeleteTournamentResponse): void {
    this.deletingTournament.set(null);
    this.toastService.success(res.message || 'Torneo eliminado correctamente.');
    this.loadTournaments();
  }

  saveTournament(): void {
    if (this.isUploadingMedia()) {
      this.modalError.set('Espera a que finalice la subida de imágenes antes de guardar.');
      return;
    }

    const raw = this.form.getRawValue();
    const logo = raw.logo.trim();
    if (!logo) {
      this.modalError.set('El logo del torneo es obligatorio.');
      return;
    }

    if (!raw.tourName.trim() || !raw.categoryKey || this.form.invalid) {
      this.modalError.set(
        'Revisa los campos obligatorios, cuota >= 0 y colores en formato hexadecimal #RRGGBB.',
      );
      return;
    }
    if (raw.startDate && raw.endDate && raw.endDate < raw.startDate) {
      this.modalError.set('La fecha de cierre no puede ser anterior a la fecha de inicio.');
      return;
    }

    this.isSubmitting.set(true);
    this.modalError.set(null);

    const payload = {
      tourName: raw.tourName.trim(),
      tourDescription: raw.tourDescription.trim() || null,
      modality: raw.modality,
      branch: raw.branch,
      status: raw.status,
      defaultFee: Number(raw.defaultFee || 0),
      categoryKey: Number(raw.categoryKey),
      startDate: raw.startDate || null,
      endDate: raw.endDate || null,
      logo,
      banner: raw.banner?.trim() || null,
      sponsorImage: raw.sponsorImage?.trim() || null,
      primaryColor: normalizeHexColor(raw.primaryColor) ?? DEFAULT_TOURNAMENT_PRIMARY_COLOR,
      secondaryColor: normalizeHexColor(raw.secondaryColor),
      tertiaryColor: normalizeHexColor(raw.tertiaryColor),
    };

    const editingId = this.editingTourKey();
    const req$ = editingId
      ? this.tournamentsService.update(editingId, payload)
      : this.tournamentsService.create(payload);

    req$.subscribe({
      next: () => {
        this.isSubmitting.set(false);
        this.modalOpen.set(false);
        this.toastService.success(
          editingId ? 'Torneo actualizado correctamente.' : 'Torneo creado correctamente.',
        );
        this.loadTournaments();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.modalError.set(err?.error?.message || 'No se pudo guardar el torneo.');
      },
    });
  }
}
