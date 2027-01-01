import { Component, computed, inject, OnInit, signal } from '@angular/core';
import {
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  Validators,
} from '@angular/forms';
import { finalize, forkJoin } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import {
  ImageUploadField,
  type ImageUploadStatus,
} from '../../../../shared/ui/molecules/image-upload-field/image-upload-field';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { PlayerMatchHistory } from '../../../../shared/ui/organisms/player-match-history/player-match-history';
import { AuthService } from '../../../auth/services/auth.service';
import type {
  MyPlayerProfile,
  PlayerMatchHistoryResponse,
} from '../../../../shared/models/player-portal.model';
import {
  PlayerPortalService,
  type SimpleClubOption,
  type SimplePlaceOption,
} from '../../services/player-portal.service';

type ProfileTab = 'sports' | 'history' | 'security';

interface PhotoState {
  status: ImageUploadStatus;
  progress: number;
  error: string | null;
}

@Component({
  selector: 'app-portal-profile',
  imports: [
    ReactiveFormsModule,
    ImageUploadField,
    FinanceModal,
    PlayerMatchHistory,
    AppIcon,
    AppSkeleton,
    ErrorState,
  ],
  templateUrl: './portal-profile.html',
  styleUrl: './portal-profile.css',
})
export class PortalProfile implements OnInit {
  private readonly portalService = inject(PlayerPortalService);
  private readonly authService = inject(AuthService);
  private readonly toastService = inject(ToastService);
  private readonly storageUpload = inject(StorageUploadService);

  readonly profile = signal<MyPlayerProfile | null>(null);
  readonly clubs = signal<SimpleClubOption[]>([]);
  readonly places = signal<SimplePlaceOption[]>([]);
  readonly selectedClubKeys = signal<Set<number>>(new Set());

  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly activeTab = signal<ProfileTab>('sports');

  readonly matchHistory = signal<PlayerMatchHistoryResponse | null>(null);
  readonly isLoadingMatches = signal<boolean>(false);
  readonly matchesError = signal<string | null>(null);
  readonly matchesLoaded = signal<boolean>(false);

  readonly isSavingProfile = signal<boolean>(false);
  readonly isSavingEmail = signal<boolean>(false);
  readonly isSavingPassword = signal<boolean>(false);
  readonly isDeactivating = signal<boolean>(false);

  readonly deactivateModalOpen = signal<boolean>(false);
  readonly deactivateError = signal<string | null>(null);

  readonly photoOnePreview = signal<string | null>(null);
  readonly photoTwoPreview = signal<string | null>(null);
  readonly photoOneState = signal<PhotoState>({ status: 'idle', progress: 0, error: null });
  readonly photoTwoState = signal<PhotoState>({ status: 'idle', progress: 0, error: null });

  readonly currentEmail = computed(
    () => this.authService.currentUser()?.email || this.profile()?.emails?.[0]?.address || '',
  );

  readonly profileForm = new FormGroup({
    firstName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    secondName: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(50)] }),
    firstLastname: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(50)],
    }),
    secondLastname: new FormControl('', {
      nonNullable: true,
      validators: [Validators.maxLength(50)],
    }),
    birthday: new FormControl('', { nonNullable: true }),
    sex: new FormControl('Masculino', { nonNullable: true, validators: [Validators.required] }),
    docType: new FormControl('V', { nonNullable: true, validators: [Validators.required] }),
    docNumber: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(20)],
    }),
    place_placeKey: new FormControl<number | null>(null),
    photoOne: new FormControl<string | null>(null),
    photoTwo: new FormControl<string | null>(null),
    phones: new FormArray<
      FormGroup<{
        areaCode: FormControl<string>;
        operatorCode: FormControl<string>;
        phoneNumber: FormControl<string>;
      }>
    >([]),
  });

  readonly emailForm = new FormGroup({
    currentPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(72)],
    }),
    newEmail: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.email, Validators.maxLength(255)],
    }),
  });

  readonly passwordForm = new FormGroup({
    currentPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(72)],
    }),
    newPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.minLength(8), Validators.maxLength(72)],
    }),
    confirmPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(72)],
    }),
  });

  readonly deactivateForm = new FormGroup({
    currentPassword: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.maxLength(72)],
    }),
    confirmed: new FormControl(false, { nonNullable: true }),
  });

  ngOnInit(): void {
    this.loadData();
  }

  selectTab(tab: ProfileTab): void {
    this.activeTab.set(tab);
    if (tab === 'history' && !this.matchesLoaded()) {
      this.loadMyMatches();
    }
  }

  loadMyMatches(force = false): void {
    if (this.isLoadingMatches()) return;
    if (this.matchesLoaded() && !force) return;
    this.isLoadingMatches.set(true);
    this.matchesError.set(null);
    this.portalService.getMyMatches().subscribe({
      next: (data) => {
        this.matchHistory.set(data);
        this.matchesLoaded.set(true);
        this.isLoadingMatches.set(false);
      },
      error: (err) => {
        this.isLoadingMatches.set(false);
        this.matchesError.set(
          err?.error?.message || 'No se pudo cargar tu historial de partidos.',
        );
      },
    });
  }

  loadData(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    forkJoin({
      profile: this.portalService.getMyProfile(),
      clubs: this.portalService.listClubs(),
      places: this.portalService.listPlaces(),
    }).subscribe({
      next: ({ profile, clubs, places }) => {
        this.profile.set(profile);
        this.clubs.set(clubs);
        this.places.set(places);
        this.populateForm(profile);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo cargar tu perfil.');
      },
    });
  }

  private populateForm(p: MyPlayerProfile): void {
    const bday = p.birthday ? String(p.birthday).slice(0, 10) : '';
    this.profileForm.patchValue({
      firstName: p.firstName ?? '',
      secondName: p.secondName ?? '',
      firstLastname: p.firstLastname ?? '',
      secondLastname: p.secondLastname ?? '',
      birthday: bday,
      sex: p.sex ?? 'Masculino',
      docType: p.identityDocument?.type ?? 'V',
      docNumber: p.identityDocument?.docNumber ?? '',
      place_placeKey: p.place_placeKey ?? null,
      photoOne: p.photoOne ?? null,
      photoTwo: p.photoTwo ?? null,
    });

    this.photoOnePreview.set(p.photoOneUrl ?? p.photoOne ?? null);
    this.photoTwoPreview.set(p.photoTwoUrl ?? p.photoTwo ?? null);

    this.profileForm.controls.phones.clear();
    for (const ph of p.phones ?? []) {
      this.profileForm.controls.phones.push(
        new FormGroup({
          areaCode: new FormControl(ph.areaCode, { nonNullable: true, validators: [Validators.required] }),
          operatorCode: new FormControl(ph.operatorCode, { nonNullable: true, validators: [Validators.required] }),
          phoneNumber: new FormControl(ph.phoneNumber, { nonNullable: true, validators: [Validators.required] }),
        }),
      );
    }

    const clubSet = new Set<number>(
      (p.playerClubs ?? []).map((pc) => pc.club.clubKey),
    );
    this.selectedClubKeys.set(clubSet);
  }

  addPhone(): void {
    this.profileForm.controls.phones.push(
      new FormGroup({
        areaCode: new FormControl('+58', { nonNullable: true, validators: [Validators.required] }),
        operatorCode: new FormControl('412', { nonNullable: true, validators: [Validators.required] }),
        phoneNumber: new FormControl('', { nonNullable: true, validators: [Validators.required] }),
      }),
    );
  }

  removePhone(index: number): void {
    this.profileForm.controls.phones.removeAt(index);
  }

  toggleClub(clubKey: number): void {
    this.selectedClubKeys.update((prev) => {
      const next = new Set(prev);
      if (next.has(clubKey)) next.delete(clubKey);
      else next.add(clubKey);
      return next;
    });
  }

  onPhotoSelected(slot: 'photoOne' | 'photoTwo', file: File): void {
    const stateSig = slot === 'photoOne' ? this.photoOneState : this.photoTwoState;
    const previewSig = slot === 'photoOne' ? this.photoOnePreview : this.photoTwoPreview;
    stateSig.set({ status: 'compressing', progress: 0, error: null });

    this.storageUpload.compressAndUpload(file, 'player-photo').subscribe({
      next: (evt) => {
        if (evt.stage === 'uploading') {
          stateSig.set({ status: 'uploading', progress: evt.progress, error: null });
        } else if (evt.stage === 'done' && evt.objectKey) {
          this.profileForm.controls[slot].setValue(evt.objectKey);
          previewSig.set(evt.publicUrl ?? null);
          stateSig.set({ status: 'done', progress: 100, error: null });
        }
      },
      error: (err) => {
        stateSig.set({
          status: 'error',
          progress: 0,
          error: err?.error?.message || err?.message || 'Error subiendo la imagen.',
        });
      },
    });
  }

  onPhotoRemoved(slot: 'photoOne' | 'photoTwo'): void {
    this.profileForm.controls[slot].setValue(null);
    if (slot === 'photoOne') {
      this.photoOnePreview.set(null);
      this.photoOneState.set({ status: 'idle', progress: 0, error: null });
    } else {
      this.photoTwoPreview.set(null);
      this.photoTwoState.set({ status: 'idle', progress: 0, error: null });
    }
  }

  saveProfile(): void {
    if (this.profileForm.invalid) {
      this.profileForm.markAllAsTouched();
      this.toastService.error('Revisa los campos obligatorios antes de guardar.');
      return;
    }

    const v = this.profileForm.getRawValue();
    this.isSavingProfile.set(true);
    this.portalService
      .updateMyProfile({
        firstName: v.firstName.trim(),
        secondName: v.secondName.trim() || null,
        firstLastname: v.firstLastname.trim(),
        secondLastname: v.secondLastname.trim() || null,
        birthday: v.birthday || null,
        sex: v.sex,
        place_placeKey: v.place_placeKey ? Number(v.place_placeKey) : null,
        photoOne: v.photoOne,
        photoTwo: v.photoTwo,
        identityDocuments: {
          type: v.docType,
          docNumber: v.docNumber.trim(),
        },
        phones: v.phones.map((ph) => ({
          areaCode: ph.areaCode.trim(),
          operatorCode: ph.operatorCode.trim(),
          phoneNumber: ph.phoneNumber.trim(),
        })),
        clubsKeys: [...this.selectedClubKeys()],
      })
      .pipe(finalize(() => this.isSavingProfile.set(false)))
      .subscribe({
        next: (updated) => {
          this.profile.set(updated);
          this.populateForm(updated);
          this.authService.refreshSession().subscribe();
          this.toastService.success('Tu perfil deportivo fue actualizado.');
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'No se pudo actualizar tu perfil.');
        },
      });
  }

  saveEmail(): void {
    if (this.emailForm.invalid) {
      this.emailForm.markAllAsTouched();
      this.toastService.error('Ingresa tu contraseña actual y un correo válido.');
      return;
    }
    const v = this.emailForm.getRawValue();
    this.isSavingEmail.set(true);
    this.portalService
      .updateMyEmail({
        currentPassword: v.currentPassword,
        newEmail: v.newEmail.trim(),
      })
      .pipe(finalize(() => this.isSavingEmail.set(false)))
      .subscribe({
        next: (res) => {
          this.authService.applyAuthResponse(res);
          this.emailForm.reset({ currentPassword: '', newEmail: '' });
          this.toastService.success('Tu correo de acceso fue actualizado.');
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'No se pudo cambiar el correo.');
        },
      });
  }

  savePassword(): void {
    if (this.passwordForm.invalid) {
      this.passwordForm.markAllAsTouched();
      this.toastService.error('Verifica la contraseña actual y la nueva (8 a 72 caracteres).');
      return;
    }
    const v = this.passwordForm.getRawValue();
    if (v.newPassword !== v.confirmPassword) {
      this.toastService.error('Las contraseñas nuevas no coinciden.');
      return;
    }
    this.isSavingPassword.set(true);
    this.portalService
      .updateMyPassword({
        currentPassword: v.currentPassword,
        newPassword: v.newPassword,
      })
      .pipe(finalize(() => this.isSavingPassword.set(false)))
      .subscribe({
        next: () => {
          this.passwordForm.reset({ currentPassword: '', newPassword: '', confirmPassword: '' });
          this.toastService.success('Tu contraseña fue actualizada correctamente.');
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'No se pudo cambiar la contraseña.');
        },
      });
  }

  openDeactivateModal(): void {
    this.deactivateError.set(null);
    this.deactivateForm.reset({ currentPassword: '', confirmed: false });
    this.deactivateModalOpen.set(true);
  }

  confirmDeactivate(): void {
    const v = this.deactivateForm.getRawValue();
    if (!v.confirmed) {
      this.deactivateError.set('Debes marcar la casilla de confirmación.');
      return;
    }
    if (!v.currentPassword) {
      this.deactivateError.set('Ingresa tu contraseña actual para confirmar.');
      return;
    }
    this.deactivateError.set(null);
    this.isDeactivating.set(true);
    this.portalService
      .deactivateMyProfile({ currentPassword: v.currentPassword })
      .pipe(finalize(() => this.isDeactivating.set(false)))
      .subscribe({
        next: () => {
          this.deactivateModalOpen.set(false);
          this.toastService.info('Tu perfil fue dado de baja.');
          this.authService.logout();
        },
        error: (err) => {
          this.deactivateError.set(
            err?.error?.message || 'No se pudo dar de baja tu perfil.',
          );
        },
      });
  }
}
