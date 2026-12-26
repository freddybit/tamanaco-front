import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { Club } from '../../../../shared/models/club.model';
import { Ranking } from '../../../../shared/models/ranking.model';
import { TennisCategory } from '../../../../shared/models/tennis-category.model';
import { ClubService } from '../../../../shared/services/club.service';
import { PlacesService } from '../../../../shared/services/place.service';
import { TennisCategoriesService } from '../../../../shared/services/tennis-category.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { FormField } from '../../../../shared/ui/molecules/form-field/form-field';
import { SelectField, SelectOption } from '../../../../shared/ui/molecules/select-field/select-field';

export type CatalogModalMode = 'club' | 'ranking' | 'category';

export interface CatalogModalContext {
  mode: CatalogModalMode;
  targetIndex: number;
  preselectedRankingKey?: number | null;
  preselectedCountryKey?: number | null;
  preselectedStateKey?: number | null;
  preselectedCityKey?: number | null;
}

export type CatalogCreatedEvent =
  | { mode: 'club'; targetIndex: number; item: Club }
  | { mode: 'ranking'; targetIndex: number; item: Ranking }
  | { mode: 'category'; targetIndex: number; item: TennisCategory };

@Component({
  selector: 'app-catalog-create-modal',
  standalone: true,
  imports: [ReactiveFormsModule, FinanceModal, FormField, SelectField],
  templateUrl: './catalog-create-modal.html',
  styleUrl: './catalog-create-modal.css',
})
export class CatalogCreateModal {
  private readonly clubService = inject(ClubService);
  private readonly placesService = inject(PlacesService);
  private readonly tennisCategoriesService = inject(TennisCategoriesService);
  private readonly toastService = inject(ToastService);

  readonly context = input<CatalogModalContext | null>(null);
  readonly countryOptions = input<SelectOption[]>([]);
  readonly rankingOptions = input<SelectOption[]>([]);

  readonly closed = output<void>();
  readonly created = output<CatalogCreatedEvent>();

  readonly isSubmitting = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly stateOptions = signal<SelectOption[]>([]);
  readonly cityOptions = signal<SelectOption[]>([]);

  readonly modalTitle = computed(() => {
    const mode = this.context()?.mode;
    if (mode === 'club') return 'Nuevo club afiliado';
    if (mode === 'ranking') return 'Nuevo ranking';
    return 'Nueva categoría de tenis';
  });

  readonly modalSubtitle = computed(() => {
    const mode = this.context()?.mode;
    if (mode === 'club') return 'Se agregará y seleccionará automáticamente en el formulario.';
    if (mode === 'ranking') return 'Podrás asociar categorías inmediatamente a este ranking.';
    return 'Se añadirá al ranking seleccionado sin perder tu progreso.';
  });

  readonly clubForm = new FormGroup({
    clubName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S+/), Validators.maxLength(100)],
    }),
    countryKey: new FormControl<number | null>(1),
    stateKey: new FormControl<number | null>(null),
    Place_placeKey: new FormControl<number | null>(null, { validators: [Validators.required] }),
  });

  readonly rankingForm = new FormGroup({
    name: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S+/), Validators.maxLength(100)],
    }),
  });

  readonly categoryForm = new FormGroup({
    ranking_rankingKey: new FormControl<number | null>(null, { validators: [Validators.required] }),
    categoryName: new FormControl('', {
      nonNullable: true,
      validators: [Validators.required, Validators.pattern(/\S+/), Validators.maxLength(100)],
    }),
    type: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(50)] }),
    description: new FormControl('', { nonNullable: true, validators: [Validators.maxLength(500)] }),
  });

  constructor() {
    this.clubForm.controls.countryKey.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((countryId) => {
        this.clubForm.controls.stateKey.reset(null, { emitEvent: false });
        this.clubForm.controls.Place_placeKey.reset(null, { emitEvent: false });
        this.stateOptions.set([]);
        this.cityOptions.set([]);
        if (countryId) {
          this.placesService.getOptionsByParent(Number(countryId)).subscribe({
            next: (states) => this.stateOptions.set(states),
            error: () => this.errorMessage.set('No se pudieron cargar los estados.'),
          });
        }
      });

    this.clubForm.controls.stateKey.valueChanges
      .pipe(takeUntilDestroyed())
      .subscribe((stateId) => {
        this.clubForm.controls.Place_placeKey.reset(null, { emitEvent: false });
        this.cityOptions.set([]);
        if (stateId) {
          this.placesService.getOptionsByParent(Number(stateId)).subscribe({
            next: (cities) => this.cityOptions.set(cities),
            error: () => this.errorMessage.set('No se pudieron cargar las ciudades.'),
          });
        }
      });

    effect(() => {
      const ctx = this.context();
      this.errorMessage.set(null);
      if (!ctx) return;

      if (ctx.mode === 'club') {
        const countryKey = ctx.preselectedCountryKey ?? 1;
        const stateKey = ctx.preselectedStateKey ?? null;
        const cityKey = ctx.preselectedCityKey ?? null;
        this.clubForm.reset(
          { clubName: '', countryKey, stateKey, Place_placeKey: cityKey },
          { emitEvent: false },
        );
        if (countryKey) {
          this.placesService.getOptionsByParent(Number(countryKey)).subscribe({
            next: (states) => this.stateOptions.set(states),
            error: () => this.errorMessage.set('No se pudieron cargar los estados.'),
          });
        } else {
          this.stateOptions.set([]);
        }
        if (stateKey) {
          this.placesService.getOptionsByParent(Number(stateKey)).subscribe({
            next: (cities) => this.cityOptions.set(cities),
            error: () => this.errorMessage.set('No se pudieron cargar las ciudades.'),
          });
        } else {
          this.cityOptions.set([]);
        }
      } else if (ctx.mode === 'ranking') {
        this.rankingForm.reset({ name: '' });
      } else if (ctx.mode === 'category') {
        this.categoryForm.reset({
          ranking_rankingKey: ctx.preselectedRankingKey ?? null,
          categoryName: '',
          type: '',
          description: '',
        });
      }
    });
  }

  close(): void {
    if (this.isSubmitting()) return;
    this.errorMessage.set(null);
    this.closed.emit();
  }

  submit(): void {
    const ctx = this.context();
    if (!ctx || this.isSubmitting()) return;
    this.errorMessage.set(null);

    if (ctx.mode === 'club') {
      if (this.clubForm.invalid) {
        this.clubForm.markAllAsTouched();
        this.errorMessage.set('Completa el nombre del club y selecciona su ciudad.');
        return;
      }
      const raw = this.clubForm.getRawValue();
      this.isSubmitting.set(true);
      this.clubService
        .create({ clubName: raw.clubName.trim(), Place_placeKey: Number(raw.Place_placeKey) })
        .pipe(finalize(() => this.isSubmitting.set(false)))
        .subscribe({
          next: (item) => {
            this.toastService.success(`Club "${item.clubName}" creado y seleccionado.`);
            this.created.emit({ mode: 'club', targetIndex: ctx.targetIndex, item });
          },
          error: (err) => this.errorMessage.set(this.extractError(err, 'No se pudo crear el club.')),
        });
      return;
    }

    if (ctx.mode === 'ranking') {
      if (this.rankingForm.invalid) {
        this.rankingForm.markAllAsTouched();
        this.errorMessage.set('Ingresa un nombre válido para el ranking.');
        return;
      }
      const name = this.rankingForm.controls.name.value.trim();
      this.isSubmitting.set(true);
      this.tennisCategoriesService
        .createRanking({ name })
        .pipe(finalize(() => this.isSubmitting.set(false)))
        .subscribe({
          next: (item) => {
            this.toastService.success(`Ranking "${item.name}" creado y seleccionado.`);
            this.created.emit({ mode: 'ranking', targetIndex: ctx.targetIndex, item });
          },
          error: (err) => this.errorMessage.set(this.extractError(err, 'No se pudo crear el ranking.')),
        });
      return;
    }

    if (this.categoryForm.invalid) {
      this.categoryForm.markAllAsTouched();
      this.errorMessage.set('Selecciona un ranking e ingresa el nombre de la categoría.');
      return;
    }
    const raw = this.categoryForm.getRawValue();
    this.isSubmitting.set(true);
    this.tennisCategoriesService
      .createCategory({
        ranking_rankingKey: Number(raw.ranking_rankingKey),
        categoryName: raw.categoryName.trim(),
        type: raw.type.trim() || null,
        description: raw.description.trim() || null,
      })
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: (item) => {
          this.toastService.success(`Categoría "${item.categoryName}" creada y seleccionada.`);
          this.created.emit({ mode: 'category', targetIndex: ctx.targetIndex, item });
        },
        error: (err) => this.errorMessage.set(this.extractError(err, 'No se pudo crear la categoría.')),
      });
  }

  private extractError(err: unknown, fallback: string): string {
    const msg = (err as { error?: { message?: string | string[] } })?.error?.message;
    if (Array.isArray(msg)) return msg.join(' · ');
    return msg || fallback;
  }
}
