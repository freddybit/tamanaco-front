import {
  Component,
  computed,
  DestroyRef,
  effect,
  inject,
  input,
  OnInit,
  output,
  signal,
} from '@angular/core';
import {
  AbstractControl,
  FormArray,
  FormControl,
  FormGroup,
  ReactiveFormsModule,
  ValidationErrors,
  Validators,
} from '@angular/forms';
import { Subscription } from 'rxjs';
import { CreatePlayerPayload, Player } from '../../../../shared/models/player.model';
import { ClubService } from '../../../../shared/services/club.service';
import { PlacesService } from '../../../../shared/services/place.service';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { TamanacoCategoriesService } from '../../../../shared/services/tamanaco-category.service';
import { TennisCategoriesService } from '../../../../shared/services/tennis-category.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { FormField } from '../../../../shared/ui/molecules/form-field/form-field';
import {
  SelectField,
  SelectOption,
} from '../../../../shared/ui/molecules/select-field/select-field';
import {
  ImageUploadField,
  ImageUploadStatus,
} from '../../../../shared/ui/molecules/image-upload-field/image-upload-field';
import { AuthService } from '../../../auth/services/auth.service';
import {
  CatalogCreatedEvent,
  CatalogCreateModal,
  CatalogModalContext,
} from '../catalog-create-modal/catalog-create-modal';

export interface PlayerFormServerErrors {
  docNumber?: string | null;
  phone?: string | null;
  email?: string | null;
}

export type PlayerCategoryGroup = FormGroup<{
  rankingKey: FormControl<number | null>;
  tennisCategory_catKey: FormControl<number | null>;
  rankingPoints: FormControl<number | null>;
  lastUpdate: FormControl<string | null>;
}>;

function optionalValidDateValidator(control: AbstractControl): ValidationErrors | null {
  const raw = control.value;
  if (raw === null || raw === undefined || String(raw).trim() === '') {
    return null;
  }
  const str = String(raw).trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(str);
  if (!match) {
    return { invalidDate: true };
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const parsed = new Date(Date.UTC(year, month - 1, day));
  if (
    parsed.getUTCFullYear() !== year ||
    parsed.getUTCMonth() !== month - 1 ||
    parsed.getUTCDate() !== day
  ) {
    return { invalidDate: true };
  }
  return null;
}

@Component({
  selector: 'player-create-form',
  standalone: true,
  imports: [
    FormField,
    SelectField,
    ReactiveFormsModule,
    ImageUploadField,
    AppIcon,
    CatalogCreateModal,
  ],
  templateUrl: './player-create-form.html',
  styleUrl: './player-create-form.css',
})
export class PlayerCreateForm implements OnInit {
  private readonly clubsService = inject(ClubService);
  private readonly placesService = inject(PlacesService);
  private readonly tamanacoCategoriesService = inject(TamanacoCategoriesService);
  private readonly tennisCategoriesService = inject(TennisCategoriesService);
  private readonly storageUploadService = inject(StorageUploadService);
  private readonly destroyRef = inject(DestroyRef);
  readonly authService = inject(AuthService);

  private readonly rowSubscriptions = new WeakMap<PlayerCategoryGroup, Subscription[]>();
  private readonly globalSubscriptions: Subscription[] = [];
  private readonly photoUploadSubscriptions = new Map<'photoOne' | 'photoTwo', Subscription>();

  readonly photoOnePreview = signal<string | null>(null);
  readonly photoTwoPreview = signal<string | null>(null);
  readonly photoOneState = signal<{
    status: ImageUploadStatus;
    progress: number;
    error: string | null;
  }>({ status: 'idle', progress: 0, error: null });
  readonly photoTwoState = signal<{
    status: ImageUploadStatus;
    progress: number;
    error: string | null;
  }>({ status: 'idle', progress: 0, error: null });
  readonly isUploadingPhotos = computed(
    () =>
      this.photoOneState().status === 'compressing' ||
      this.photoOneState().status === 'uploading' ||
      this.photoTwoState().status === 'compressing' ||
      this.photoTwoState().status === 'uploading',
  );

  readonly clubOptions = signal<SelectOption[]>([]);
  readonly countryOptions = signal<SelectOption[]>([]);
  readonly stateOptions = signal<SelectOption[]>([]);
  readonly cityOptions = signal<SelectOption[]>([]);
  readonly rankingOptions = signal<SelectOption[]>([]);
  readonly categoriesByRanking = signal<Record<number, SelectOption[]>>({});
  readonly tamanacoCategoryOptions = signal<SelectOption[]>([]);
  readonly isLoadingTamanacoCategories = signal<boolean>(false);
  readonly tamanacoCategoriesError = signal<string | null>(null);

  readonly activeCatalogModal = signal<CatalogModalContext | null>(null);
  private readonly selectedCategoryIds = signal<(number | null)[]>([null]);

  readonly initialPlayer = input<Player | null>(null);
  readonly submitLabel = input<string>('Guardar Jugador');
  readonly serverFieldErrors = input<PlayerFormServerErrors | null>(null);
  readonly formSubmit = output<CreatePlayerPayload>();
  readonly formCancel = output<void>();

  readonly canCreateClub = computed(() => this.authService.hasPermission('accounts:manage'));
  readonly canCreateCatalogCategory = computed(() =>
    this.authService.hasPermission('categories:create'),
  );

  readonly hasDuplicateCategories = computed(() => {
    const ids = this.selectedCategoryIds().filter((id): id is number => id !== null);
    return new Set(ids).size !== ids.length;
  });

  readonly sexOptions: SelectOption[] = [
    { label: 'Masculino', value: 'M' },
    { label: 'Femenino', value: 'F' },
  ];

  readonly docTypeOptions: SelectOption[] = [
    { label: 'V - Venezolano', value: 'V' },
    { label: 'E - Extranjero', value: 'E' },
    { label: 'J - Jurídico', value: 'J' },
    { label: 'P - Pasaporte', value: 'P' },
  ];

  readonly form = new FormGroup({
    firstName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    secondName: new FormControl<string | null>(null),
    firstLastname: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),
    secondLastname: new FormControl<string | null>(null),
    birthday: new FormControl<string | null>(null),
    sex: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required],
    }),

    identityDocuments: new FormGroup({
      type: new FormControl('V', {
        nonNullable: true,
        validators: [Validators.required],
      }),
      docNumber: new FormControl('', {
        nonNullable: true,
        validators: [Validators.required],
      }),
    }),

    emails: new FormArray([
      new FormGroup({
        address: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.email],
        }),
      }),
    ]),

    categories: new FormArray<PlayerCategoryGroup>([this.createCategoryGroup()]),

    phones: new FormArray([
      new FormGroup({
        areaCode: new FormControl('+58', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(10)],
        }),
        operatorCode: new FormControl('414', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(10)],
        }),
        phoneNumber: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(20)],
        }),
      }),
    ]),

    countryKey: new FormControl<number | null>(null),
    stateKey: new FormControl<number | null>(null),
    place_placeKey: new FormControl<number | null>(null),
    tamanacoCategoryKey: new FormControl<number | null>(null, {
      validators: [Validators.required],
    }),

    photoOne: new FormControl<string | null>(null),
    photoTwo: new FormControl<string | null>(null),

    clubsKeys: new FormArray([
      new FormControl<number | null>(null, {
        validators: [Validators.required],
      }),
    ]),
  });

  constructor() {
    this.destroyRef.onDestroy(() => {
      for (const sub of this.globalSubscriptions) {
        sub.unsubscribe();
      }
      for (const group of this.categories.controls) {
        this.detachCategoryRowListeners(group);
      }
    });

    effect(() => {
      const player = this.initialPlayer();
      if (player) {
        this.patchFormFromPlayer(player);
      }
    });

    effect(() => {
      const errors = this.serverFieldErrors();
      this.applyServerFieldErrors(errors);
    });
  }

  ngOnInit(): void {
    this.destroyRef.onDestroy(() => {
      for (const sub of this.photoUploadSubscriptions.values()) {
        sub.unsubscribe();
      }
      this.photoUploadSubscriptions.clear();
    });
    this.attachCategoryRowListeners(this.categories.at(0));
    this.loadInitialCatalogs();
    this.setupCascadeListeners();
    this.setupServerErrorClearListeners();
    this.syncCategorySelections();
  }

  private clearServerConflictError(control: AbstractControl | null): void {
    if (!control || !control.hasError('serverConflict')) return;
    const nextErrors = { ...(control.errors ?? {}) };
    delete nextErrors['serverConflict'];
    control.setErrors(Object.keys(nextErrors).length > 0 ? nextErrors : null);
  }

  private setServerConflictError(control: AbstractControl | null, message: string): void {
    if (!control) return;
    control.setErrors({
      ...(control.errors ?? {}),
      serverConflict: message,
    });
    control.markAsTouched();
  }

  private applyServerFieldErrors(errors: PlayerFormServerErrors | null): void {
    this.clearServerConflictError(this.form.get('identityDocuments.docNumber'));
    for (const group of this.phones.controls) {
      this.clearServerConflictError(group.get('phoneNumber'));
    }
    for (const group of this.emails.controls) {
      this.clearServerConflictError(group.get('address'));
    }

    if (!errors) return;

    if (errors.docNumber) {
      this.setServerConflictError(this.form.get('identityDocuments.docNumber'), errors.docNumber);
    }
    if (errors.phone) {
      this.setServerConflictError(this.phones.at(0)?.get('phoneNumber') ?? null, errors.phone);
    }
    if (errors.email) {
      this.setServerConflictError(this.emails.at(0)?.get('address') ?? null, errors.email);
    }
  }

  private setupServerErrorClearListeners(): void {
    const docSub = this.form.controls.identityDocuments.valueChanges.subscribe(() => {
      this.clearServerConflictError(this.form.get('identityDocuments.docNumber'));
    });
    const phoneSub = this.phones.valueChanges.subscribe(() => {
      for (const group of this.phones.controls) {
        this.clearServerConflictError(group.get('phoneNumber'));
      }
    });
    const emailSub = this.emails.valueChanges.subscribe(() => {
      for (const group of this.emails.controls) {
        this.clearServerConflictError(group.get('address'));
      }
    });
    this.globalSubscriptions.push(docSub, phoneSub, emailSub);
  }

  private createCategoryGroup(
    rankingKey: number | null = null,
    tennisCategory_catKey: number | null = null,
    rankingPoints: number | null = 0,
    lastUpdate: string | null = null,
  ): PlayerCategoryGroup {
    return new FormGroup({
      rankingKey: new FormControl<number | null>(rankingKey, {
        validators: [Validators.required],
      }),
      tennisCategory_catKey: new FormControl<number | null>(tennisCategory_catKey, {
        validators: [Validators.required],
      }),
      rankingPoints: new FormControl<number | null>(rankingPoints, {
        validators: [Validators.min(0), Validators.pattern(/^\d+$/)],
      }),
      lastUpdate: new FormControl<string | null>(lastUpdate, {
        validators: [optionalValidDateValidator],
      }),
    });
  }

  private attachCategoryRowListeners(group: PlayerCategoryGroup): void {
    this.detachCategoryRowListeners(group);

    const rankingSub = group.controls.rankingKey.valueChanges.subscribe((rankingId) => {
      group.controls.tennisCategory_catKey.reset(null, { emitEvent: false });
      this.syncCategorySelections();

      const parsed = this.toNumberOrNull(rankingId);
      if (parsed !== null) {
        this.loadCategoriesForRanking(parsed);
      }
    });

    const catSub = group.controls.tennisCategory_catKey.valueChanges.subscribe(() => {
      this.syncCategorySelections();
    });

    this.rowSubscriptions.set(group, [rankingSub, catSub]);
  }

  private detachCategoryRowListeners(group: PlayerCategoryGroup): void {
    const subs = this.rowSubscriptions.get(group);
    if (subs) {
      for (const sub of subs) {
        sub.unsubscribe();
      }
      this.rowSubscriptions.delete(group);
    }
  }

  private syncCategorySelections(): void {
    this.selectedCategoryIds.set(
      this.categories.controls.map((group) =>
        this.toNumberOrNull(group.controls.tennisCategory_catKey.value),
      ),
    );
  }

  private toNumberOrNull(value: unknown): number | null {
    if (value === null || value === undefined || value === '') return null;
    const parsed = Number(value);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  }

  private upsertOption(options: SelectOption[], next: SelectOption): SelectOption[] {
    const exists = options.some((opt) => Number(opt.value) === Number(next.value));
    if (exists) {
      return options.map((opt) => (Number(opt.value) === Number(next.value) ? next : opt));
    }
    return [...options, next];
  }

  private patchFormFromPlayer(player: Player): void {
    const birthdayStr = player.birthday ? String(player.birthday).slice(0, 10) : null;
    const cityPlace = player.place;
    const statePlace = cityPlace?.place;
    const countryPlace = statePlace?.place;

    const hasPlace = player.place_placeKey != null;
    const countryId = hasPlace ? (countryPlace?.placeKey ?? statePlace?.place_placeKey ?? null) : null;
    const stateId = hasPlace ? (statePlace?.placeKey ?? cityPlace?.place_placeKey ?? null) : null;
    const cityId = hasPlace ? player.place_placeKey! : null;
    const tamanacoCategoryId = this.toNumberOrNull(
      player.tamanacoCategoryKey ?? player.tamanacoCategory?.tamanacoCategoryKey,
    );

    if (player.tamanacoCategory) {
      this.tamanacoCategoryOptions.update((opts) =>
        this.upsertOption(opts, {
          label: player.tamanacoCategory!.name,
          value: player.tamanacoCategory!.tamanacoCategoryKey,
        }),
      );
    }

    if (!hasPlace) {
      this.stateOptions.set([]);
      this.cityOptions.set([]);
    } else {
      if (countryId) {
        this.loadStates(Number(countryId));
      }
      if (stateId) {
        this.placesService.getOptionsByParent(Number(stateId)).subscribe({
          next: (cities) => this.cityOptions.set(cities),
          error: (err) => console.error('Error cargando ciudades:', err),
        });
      }
    }

    this.rebuildCategoriesFromPlayer(player);
    this.photoOnePreview.set(player.photoOneUrl || player.photoOne || null);
    this.photoTwoPreview.set(player.photoTwoUrl || player.photoTwo || null);
    this.photoOneState.set({ status: 'idle', progress: 0, error: null });
    this.photoTwoState.set({ status: 'idle', progress: 0, error: null });

    this.form.patchValue(
      {
        firstName: player.firstName,
        secondName: player.secondName ?? null,
        firstLastname: player.firstLastname,
        secondLastname: player.secondLastname ?? null,
        birthday: birthdayStr,
        sex: player.sex,
        countryKey: countryId,
        stateKey: stateId,
        place_placeKey: cityId,
        tamanacoCategoryKey: tamanacoCategoryId,
        photoOne: player.photoOne ?? null,
        photoTwo: player.photoTwo ?? null,
        identityDocuments: {
          type: player.identityDocument?.type ?? 'V',
          docNumber: player.identityDocument?.docNumber ?? '',
        },
      },
      { emitEvent: false },
    );

    if (player.emails && player.emails.length > 0) {
      this.emails.clear();
      for (const email of player.emails) {
        this.emails.push(
          new FormGroup({
            address: new FormControl(email.address, {
              nonNullable: true,
              validators: [Validators.required, Validators.email],
            }),
          }),
        );
      }
    }

    if (player.phones && player.phones.length > 0) {
      this.phones.clear();
      for (const phone of player.phones) {
        this.phones.push(
          new FormGroup({
            areaCode: new FormControl(phone.areaCode, {
              nonNullable: true,
              validators: [Validators.required, Validators.maxLength(10)],
            }),
            operatorCode: new FormControl(phone.operatorCode, {
              nonNullable: true,
              validators: [Validators.required, Validators.maxLength(10)],
            }),
            phoneNumber: new FormControl(phone.phoneNumber, {
              nonNullable: true,
              validators: [Validators.required, Validators.maxLength(20)],
            }),
          }),
        );
      }
    }

    if (player.playerClubs && player.playerClubs.length > 0) {
      this.clubs.clear();
      for (const pc of player.playerClubs) {
        this.clubs.push(
          new FormControl<number | null>(pc.Club_clubKey ?? pc.club?.clubKey ?? null, {
            validators: [Validators.required],
          }),
        );
      }
    }
  }

  private rebuildCategoriesFromPlayer(player: Player): void {
    for (const group of this.categories.controls) {
      this.detachCategoryRowListeners(group);
    }
    this.categories.clear({ emitEvent: false });

    const relations = player.playerTennisCategories ?? [];
    if (relations.length === 0) {
      const emptyGroup = this.createCategoryGroup();
      this.categories.push(emptyGroup, { emitEvent: false });
      this.attachCategoryRowListeners(emptyGroup);
      this.syncCategorySelections();
      return;
    }

    const uniqueRankings = new Set<number>();
    for (const rel of relations) {
      const rankingId = this.toNumberOrNull(
        rel.tennisCategory?.ranking?.rankingKey ?? rel.tennisCategory?.ranking_rankingKey,
      );
      const categoryId = this.toNumberOrNull(rel.tennisCategory_catKey ?? rel.tennisCategory?.catKey);

      if (rankingId !== null) {
        uniqueRankings.add(rankingId);
      }

      const rankingPoints =
        rel.rankingPoints !== undefined && rel.rankingPoints !== null ? rel.rankingPoints : 0;
      const lastUpdate = rel.lastUpdate ? String(rel.lastUpdate).slice(0, 10) : null;

      const group = this.createCategoryGroup(rankingId, categoryId, rankingPoints, lastUpdate);
      this.categories.push(group, { emitEvent: false });
      this.attachCategoryRowListeners(group);
    }

    for (const rankingId of uniqueRankings) {
      this.loadCategoriesForRanking(rankingId);
    }

    this.syncCategorySelections();
  }

  private loadInitialCatalogs(): void {
    this.clubsService.getOptions().subscribe({
      next: (opts) => this.clubOptions.set(opts),
      error: (err) => console.error('Error cargando clubes:', err),
    });

    this.tennisCategoriesService.getRankingOptions().subscribe({
      next: (opts) => this.rankingOptions.set(opts),
      error: (err) => console.error('Error cargando rankings:', err),
    });

    this.loadTamanacoCategories();

    this.placesService.findAll().subscribe({
      next: (places) => {
        const countries = places
          .filter((p) => !p.place_placeKey)
          .map((p) => ({
            label: p.name,
            value: p.placeKey,
          }));

        this.countryOptions.set(countries);

        const currentCountry = this.toNumberOrNull(this.form.get('countryKey')?.value);
        if (currentCountry !== null) {
          this.loadStates(currentCountry);
        }
      },
      error: (err) => console.error('Error cargando países:', err),
    });
  }

  private setupCascadeListeners(): void {
    const countrySub = this.form.get('countryKey')?.valueChanges.subscribe((countryId) => {
      this.form.get('stateKey')?.reset(null, { emitEvent: false });
      this.form.get('place_placeKey')?.reset(null, { emitEvent: false });
      this.stateOptions.set([]);
      this.cityOptions.set([]);

      const parsed = this.toNumberOrNull(countryId);
      if (parsed !== null) {
        this.loadStates(parsed);
      }
    });

    const stateSub = this.form.get('stateKey')?.valueChanges.subscribe((stateId) => {
      this.form.get('place_placeKey')?.reset(null, { emitEvent: false });
      this.cityOptions.set([]);

      const parsed = this.toNumberOrNull(stateId);
      if (parsed !== null) {
        this.placesService.getOptionsByParent(parsed).subscribe({
          next: (cities) => this.cityOptions.set(cities),
          error: (err) => console.error('Error cargando ciudades:', err),
        });
      }
    });

    if (countrySub) this.globalSubscriptions.push(countrySub);
    if (stateSub) this.globalSubscriptions.push(stateSub);
  }

  loadTamanacoCategories(): void {
    this.isLoadingTamanacoCategories.set(true);
    this.tamanacoCategoriesError.set(null);
    this.tamanacoCategoriesService.getOptions().subscribe({
      next: (opts) => {
        const preloaded = this.initialPlayer()?.tamanacoCategory;
        const merged = preloaded
          ? this.upsertOption(opts, {
              label: preloaded.name,
              value: preloaded.tamanacoCategoryKey,
            })
          : opts;
        this.tamanacoCategoryOptions.set(merged);
        this.isLoadingTamanacoCategories.set(false);
      },
      error: (err) => {
        console.error('Error cargando categorías Tamanaco:', err);
        this.isLoadingTamanacoCategories.set(false);
        this.tamanacoCategoriesError.set(
          'No se pudieron cargar las categorías Tamanaco. Puedes reintentar sin perder los datos del formulario.',
        );
      },
    });
  }

  private loadStates(countryId: number): void {
    this.placesService.getOptionsByParent(countryId).subscribe({
      next: (states) => this.stateOptions.set(states),
      error: (err) => console.error('Error cargando estados:', err),
    });
  }

  private loadCategoriesForRanking(rankingId: number, ensureOption?: SelectOption): void {
    this.tennisCategoriesService.getCategoryOptions(rankingId).subscribe({
      next: (categories) => {
        const nextList = ensureOption ? this.upsertOption(categories, ensureOption) : categories;
        this.categoriesByRanking.update((current) => ({
          ...current,
          [rankingId]: nextList,
        }));
      },
      error: (err) => console.error('Error cargando categorías:', err),
    });
  }

  get emails(): FormArray {
    return this.form.get('emails') as FormArray;
  }

  get phones(): FormArray {
    return this.form.get('phones') as FormArray;
  }

  get clubs(): FormArray<FormControl<number | null>> {
    return this.form.controls.clubsKeys;
  }

  get categories(): FormArray<PlayerCategoryGroup> {
    return this.form.controls.categories;
  }

  getControl(path: string): FormControl {
    return this.form.get(path) as FormControl;
  }

  getEmailControl(index: number, name: string): FormControl {
    return this.emails.at(index).get(name) as FormControl;
  }

  getPhoneControl(index: number, name: string): FormControl {
    return this.phones.at(index).get(name) as FormControl;
  }

  getClubControl(index: number): FormControl<number | null> {
    return this.clubs.at(index);
  }

  getCategoryRankingControl(index: number): FormControl<number | null> {
    return this.categories.at(index).controls.rankingKey;
  }

  getCategoryValueControl(index: number): FormControl<number | null> {
    return this.categories.at(index).controls.tennisCategory_catKey;
  }

  getCategoryPointsControl(index: number): FormControl<number | null> {
    return this.categories.at(index).controls.rankingPoints;
  }

  getCategoryLastUpdateControl(index: number): FormControl<string | null> {
    return this.categories.at(index).controls.lastUpdate;
  }

  getControlErrorMessage(ctrl: FormControl, fallback = 'Campo inválido'): string {
    if (ctrl.hasError('serverConflict')) {
      return String(ctrl.getError('serverConflict'));
    }
    if (ctrl.hasError('required')) {
      return 'Este campo es obligatorio';
    }
    if (ctrl.hasError('email')) {
      return 'Ingresa un correo electrónico válido';
    }
    if (ctrl.hasError('min')) {
      return 'El valor debe ser mayor o igual a 0';
    }
    if (ctrl.hasError('invalidDate')) {
      return 'Ingresa una fecha válida';
    }
    if (ctrl.hasError('pattern')) {
      return fallback;
    }
    return fallback;
  }

  getCategoryOptionsForRow(index: number): SelectOption[] {
    const rankingId = this.toNumberOrNull(this.categories.at(index)?.controls.rankingKey.value);
    if (rankingId === null) return [];
    return this.categoriesByRanking()[rankingId] ?? [];
  }

  addEmail(): void {
    this.emails.push(
      new FormGroup({
        address: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.email],
        }),
      }),
    );
  }

  removeEmail(index: number): void {
    if (this.emails.length > 1) {
      this.emails.removeAt(index);
    }
  }

  addPhone(): void {
    this.phones.push(
      new FormGroup({
        areaCode: new FormControl('+58', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(10)],
        }),
        operatorCode: new FormControl('412', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(10)],
        }),
        phoneNumber: new FormControl('', {
          nonNullable: true,
          validators: [Validators.required, Validators.maxLength(20)],
        }),
      }),
    );
  }

  removePhone(index: number): void {
    if (this.phones.length > 1) {
      this.phones.removeAt(index);
    }
  }

  addClub(): void {
    this.clubs.push(
      new FormControl<number | null>(null, {
        validators: [Validators.required],
      }),
    );
  }

  removeClub(index: number): void {
    if (this.clubs.length > 1) {
      this.clubs.removeAt(index);
    }
  }

  addCategory(): void {
    const group = this.createCategoryGroup();
    this.categories.push(group);
    this.attachCategoryRowListeners(group);
    this.syncCategorySelections();
  }

  removeCategory(index: number): void {
    if (this.categories.length > 1) {
      const group = this.categories.at(index);
      this.detachCategoryRowListeners(group);
      this.categories.removeAt(index);
      this.syncCategorySelections();
    }
  }

  openClubModal(targetIndex: number): void {
    this.activeCatalogModal.set({
      mode: 'club',
      targetIndex,
      preselectedCountryKey: this.toNumberOrNull(this.form.controls.countryKey.value) ?? 1,
      preselectedStateKey: this.toNumberOrNull(this.form.controls.stateKey.value),
      preselectedCityKey: this.toNumberOrNull(this.form.controls.place_placeKey.value),
    });
  }

  openRankingModal(targetIndex: number): void {
    this.activeCatalogModal.set({
      mode: 'ranking',
      targetIndex,
    });
  }

  openCategoryModal(targetIndex: number): void {
    const preselectedRankingKey = this.toNumberOrNull(
      this.categories.at(targetIndex)?.controls.rankingKey.value,
    );
    this.activeCatalogModal.set({
      mode: 'category',
      targetIndex,
      preselectedRankingKey,
    });
  }

  closeCatalogModal(): void {
    this.activeCatalogModal.set(null);
  }

  onCatalogCreated(event: CatalogCreatedEvent): void {
    if (event.mode === 'club') {
      const newOpt: SelectOption = { label: event.item.clubName, value: event.item.clubKey };
      this.clubOptions.update((opts) => this.upsertOption(opts, newOpt));
      this.clubsService.getOptions().subscribe({
        next: (opts) => this.clubOptions.set(this.upsertOption(opts, newOpt)),
        error: (err) => console.error('Error recargando clubes:', err),
      });
      this.clubs.at(event.targetIndex)?.setValue(event.item.clubKey);
    } else if (event.mode === 'ranking') {
      const newOpt: SelectOption = { label: event.item.name, value: event.item.rankingKey };
      this.rankingOptions.update((opts) => this.upsertOption(opts, newOpt));
      this.tennisCategoriesService.getRankingOptions().subscribe({
        next: (opts) => this.rankingOptions.set(this.upsertOption(opts, newOpt)),
        error: (err) => console.error('Error recargando rankings:', err),
      });
      const row = this.categories.at(event.targetIndex);
      if (row) {
        row.controls.rankingKey.setValue(event.item.rankingKey, { emitEvent: false });
        row.controls.tennisCategory_catKey.setValue(null, { emitEvent: false });
        this.loadCategoriesForRanking(event.item.rankingKey);
      }
      this.syncCategorySelections();
    } else if (event.mode === 'category') {
      const rankingId = Number(event.item.ranking_rankingKey);
      const newOpt: SelectOption = { label: event.item.categoryName, value: event.item.catKey };
      this.categoriesByRanking.update((current) => ({
        ...current,
        [rankingId]: this.upsertOption(current[rankingId] ?? [], newOpt),
      }));
      this.loadCategoriesForRanking(rankingId, newOpt);

      const row = this.categories.at(event.targetIndex);
      if (row) {
        row.controls.rankingKey.setValue(rankingId, { emitEvent: false });
        row.controls.tennisCategory_catKey.setValue(event.item.catKey, { emitEvent: false });
      }
      this.syncCategorySelections();
    }

    this.activeCatalogModal.set(null);
  }

  private setPhotoState(
    field: 'photoOne' | 'photoTwo',
    next: { status: ImageUploadStatus; progress: number; error: string | null },
  ): void {
    if (field === 'photoOne') {
      this.photoOneState.set(next);
    } else {
      this.photoTwoState.set(next);
    }
  }

  private extractUploadError(err: unknown): string {
    if (err instanceof Error && err.message) {
      return err.message;
    }
    const httpErr = err as { status?: number; error?: { message?: string | string[] } };
    const apiMsg = httpErr?.error?.message;
    if (Array.isArray(apiMsg) && apiMsg.length > 0) return apiMsg.join(' ');
    if (typeof apiMsg === 'string' && apiMsg.trim()) return apiMsg;
    if (httpErr?.status === 429) {
      return 'Alcanzaste el límite de subidas pendientes. Guarda el formulario o espera un momento.';
    }
    if (httpErr?.status === 503) {
      return 'El almacenamiento de imágenes no está disponible en este momento.';
    }
    return 'No se pudo comprimir ni subir la imagen. Intenta nuevamente.';
  }

  onPhotoSelected(field: 'photoOne' | 'photoTwo', file: File): void {
    this.photoUploadSubscriptions.get(field)?.unsubscribe();
    this.setPhotoState(field, { status: 'compressing', progress: 10, error: null });

    const sub = this.storageUploadService
      .compressAndUpload(file, 'player-photo')
      .subscribe({
        next: (event) => {
          if (event.stage === 'uploading') {
            this.setPhotoState(field, {
              status: 'uploading',
              progress: event.progress,
              error: null,
            });
          } else if (event.stage === 'done' && event.objectKey) {
            this.form.get(field)?.setValue(event.objectKey);
            if (field === 'photoOne') {
              this.photoOnePreview.set(event.publicUrl ?? this.photoOnePreview());
            } else {
              this.photoTwoPreview.set(event.publicUrl ?? this.photoTwoPreview());
            }
            this.setPhotoState(field, {
              status: 'done',
              progress: 100,
              error: null,
            });
          }
        },
        error: (err) => {
          this.setPhotoState(field, {
            status: 'error',
            progress: 0,
            error: this.extractUploadError(err),
          });
        },
      });

    this.photoUploadSubscriptions.set(field, sub);
  }

  onPhotoRemoved(field: 'photoOne' | 'photoTwo'): void {
    this.photoUploadSubscriptions.get(field)?.unsubscribe();
    this.photoUploadSubscriptions.delete(field);
    this.form.get(field)?.setValue(null);
    if (field === 'photoOne') {
      this.photoOnePreview.set(null);
    } else {
      this.photoTwoPreview.set(null);
    }
    this.setPhotoState(field, { status: 'idle', progress: 0, error: null });
  }

  onSubmit(): void {
    this.syncCategorySelections();

    if (this.form.invalid || this.hasDuplicateCategories() || this.isUploadingPhotos()) {
      this.form.markAllAsTouched();
      return;
    }

    const formValue = this.form.getRawValue();
    const tamanacoCategoryKey = this.toNumberOrNull(formValue.tamanacoCategoryKey);
    if (tamanacoCategoryKey === null) {
      this.form.controls.tamanacoCategoryKey.markAsTouched();
      return;
    }

    const categoryEntriesMap = new Map<
      number,
      { tennisCategory_catKey: number; rankingPoints: number; lastUpdate?: string | null }
    >();
    for (const row of formValue.categories) {
      const catKey = this.toNumberOrNull(row.tennisCategory_catKey);
      if (catKey === null || categoryEntriesMap.has(catKey)) continue;
      const rawPoints = row.rankingPoints;
      const parsedPoints =
        rawPoints === null || rawPoints === undefined || String(rawPoints).trim() === ''
          ? 0
          : Math.max(0, Math.trunc(Number(rawPoints)));
      const dateStr = row.lastUpdate ? String(row.lastUpdate).trim() : '';
      categoryEntriesMap.set(catKey, {
        tennisCategory_catKey: catKey,
        rankingPoints: Number.isFinite(parsedPoints) ? parsedPoints : 0,
        ...(dateStr ? { lastUpdate: new Date(`${dateStr}T12:00:00Z`).toISOString() } : {}),
      });
    }
    const tennisCategories = Array.from(categoryEntriesMap.values());
    const categoryKeys = tennisCategories.map((entry) => entry.tennisCategory_catKey);
    const clubKeys = Array.from(
      new Set(
        formValue.clubsKeys
          .map((id) => this.toNumberOrNull(id))
          .filter((id): id is number => id !== null),
      ),
    );

    const payload: CreatePlayerPayload = {
      firstName: formValue.firstName,
      secondName: formValue.secondName,
      firstLastname: formValue.firstLastname,
      secondLastname: formValue.secondLastname,
      birthday: formValue.birthday ? (formValue.birthday as unknown as Date) : null,
      sex: formValue.sex,
      place_placeKey: this.toNumberOrNull(formValue.place_placeKey),
      tamanacoCategoryKey,
      photoOne: formValue.photoOne,
      photoTwo: formValue.photoTwo,
      identityDocuments: formValue.identityDocuments,
      emails: formValue.emails,
      phones: formValue.phones,
      tennisCategoriesKeys: categoryKeys,
      tennisCategories,
      clubsKeys: clubKeys,
    };

    this.formSubmit.emit(payload);
  }

  onCancel(): void {
    this.formCancel.emit();
  }
}
