import { CurrencyPipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule, Validators } from '@angular/forms';
import { toSignal } from '@angular/core/rxjs-interop';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  PlayerOption,
  TournamentBranch,
  TournamentDetail,
  TournamentWarning,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  calculatePlayerAge,
  isPlayerCompatibleWithBranch,
  splitDoublesPreview,
  TOURNAMENT_BRANCH_LABELS,
} from '../../utils/tournament-labels.util';

@Component({
  selector: 'app-inscription-modal',
  imports: [CurrencyPipe, ReactiveFormsModule, FinanceModal],
  templateUrl: './inscription-modal.html',
  styleUrl: './inscription-modal.css',
})
export class InscriptionModal {
  private readonly tournamentsService = inject(TournamentsService);

  readonly open = input<boolean>(false);
  readonly tournament = input.required<TournamentDetail>();
  readonly players = input<PlayerOption[]>([]);
  readonly closed = output<void>();
  readonly inscribed = output<{ warnings: TournamentWarning[] }>();

  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly form = new FormGroup({
    search: new FormControl<string>('', { nonNullable: true }),
    minAge: new FormControl<string>('', { nonNullable: true }),
    maxAge: new FormControl<string>('', { nonNullable: true }),
    playerOneKey: new FormControl<number | null>(null, [Validators.required, Validators.min(1)]),
    playerTwoKey: new FormControl<number | null>(null),
    amount: new FormControl<string>('', {
      nonNullable: true,
      validators: [Validators.pattern(/^\d+(\.\d{1,2})?$/)],
    }),
  });

  private readonly formValue = toSignal(this.form.valueChanges, {
    initialValue: this.form.getRawValue(),
  });

  readonly isDoubles = computed(() => this.tournament().modality === 'DOUBLES');
  readonly branchLabels = TOURNAMENT_BRANCH_LABELS;
  readonly tournamentBranch = computed<TournamentBranch>(() => this.tournament().branch ?? 'MIXED');

  readonly amountInvalid = computed(() => {
    const raw = (this.formValue().amount ?? '').toString().trim();
    if (raw === '') return false;
    const num = Number(raw);
    return !Number.isFinite(num) || num < 0 || !/^\d+(\.\d{1,2})?$/.test(raw);
  });

  readonly effectiveAmount = computed(() => {
    const raw = (this.formValue().amount ?? '').toString().trim();
    if (raw === '') return Number(this.tournament().defaultFee ?? 0);
    const num = Number(raw);
    return Number.isFinite(num) ? num : Number(this.tournament().defaultFee ?? 0);
  });

  readonly splitPreview = computed(() => splitDoublesPreview(Math.max(0, this.effectiveAmount())));

  readonly enrolledPlayerKeys = computed<Set<number>>(() => {
    const enrolled = new Set<number>();
    for (const part of this.tournament().participations ?? []) {
      if (part.player_profileKey != null) {
        enrolled.add(Number(part.player_profileKey));
      }
      for (const pl of part.players ?? []) {
        if (pl.profileKey != null) {
          enrolled.add(Number(pl.profileKey));
        }
      }
    }
    return enrolled;
  });

  readonly availablePlayers = computed(() => {
    const enrolled = this.enrolledPlayerKeys();
    return this.players().filter((p) => !enrolled.has(p.profileKey));
  });

  readonly branchFilteredPlayers = computed(() => {
    const branch = this.tournamentBranch();
    return this.availablePlayers().filter((p) => isPlayerCompatibleWithBranch(branch, p.sex));
  });

  private parseAgeInput(raw: unknown): { value: number | null; invalid: boolean; negative: boolean } {
    const str = String(raw ?? '').trim();
    if (str === '') return { value: null, invalid: false, negative: false };
    if (/^-\d+(\.\d+)?$/.test(str)) {
      return { value: null, invalid: true, negative: true };
    }
    if (!/^\d+$/.test(str)) {
      return { value: null, invalid: true, negative: false };
    }
    const num = Number(str);
    if (!Number.isSafeInteger(num) || num < 0) {
      return { value: null, invalid: true, negative: num < 0 };
    }
    return { value: num, invalid: false, negative: false };
  }

  private readonly parsedAgeBounds = computed(() => {
    const v = this.formValue();
    return {
      min: this.parseAgeInput(v.minAge),
      max: this.parseAgeInput(v.maxAge),
    };
  });

  readonly ageFilterError = computed<string | null>(() => {
    const { min, max } = this.parsedAgeBounds();
    if (min.negative || max.negative) {
      return 'Las edades no pueden ser negativas.';
    }
    if (min.invalid || max.invalid) {
      return 'Ingresa edades enteras válidas (>= 0).';
    }
    if (min.value !== null && max.value !== null && min.value > max.value) {
      return 'La edad mínima no puede ser mayor que la edad máxima.';
    }
    return null;
  });

  readonly hasActiveAgeFilter = computed(() => {
    if (this.ageFilterError() !== null) return false;
    const { min, max } = this.parsedAgeBounds();
    return min.value !== null || max.value !== null;
  });

  readonly searchFilteredPlayers = computed(() => {
    const q = (this.formValue().search ?? '').trim().toLowerCase();
    const list = this.branchFilteredPlayers();
    if (!q) return list;
    return list.filter(
      (p) =>
        `${p.firstName} ${p.firstLastname}`.toLowerCase().includes(q) ||
        (p.docNumber ?? '').toLowerCase().includes(q),
    );
  });

  readonly filteredPlayers = computed(() => {
    const list = this.searchFilteredPlayers();
    if (!this.hasActiveAgeFilter()) return list;
    const { min, max } = this.parsedAgeBounds();
    return list.filter((p) => {
      const age = calculatePlayerAge(p.birthday);
      if (age === null) return false;
      if (min.value !== null && age < min.value) return false;
      if (max.value !== null && age > max.value) return false;
      return true;
    });
  });

  readonly missingBirthdayExcludedCount = computed(() => {
    if (!this.hasActiveAgeFilter()) return 0;
    return this.searchFilteredPlayers().filter((p) => calculatePlayerAge(p.birthday) === null).length;
  });

  playerAge(p: PlayerOption): number | null {
    return calculatePlayerAge(p.birthday);
  }

  readonly delinquentAlerts = computed(() => {
    const v = this.formValue();
    const selected = [v.playerOneKey, this.isDoubles() ? v.playerTwoKey : null]
      .map((k) => (k != null ? Number(k) : null))
      .filter((k): k is number => k != null && k > 0);
    return this.players()
      .filter((p) => selected.includes(p.profileKey) && p.statusName === 'Moroso')
      .map((p) => `${p.firstName} ${p.firstLastname}`);
  });

  readonly canSubmit = computed(() => {
    if (this.isSubmitting() || this.amountInvalid()) return false;
    const v = this.formValue();
    const p1 = v.playerOneKey != null ? Number(v.playerOneKey) : null;
    if (!p1 || p1 <= 0) return false;
    if (this.isDoubles()) {
      const p2 = v.playerTwoKey != null ? Number(v.playerTwoKey) : null;
      return Boolean(p2 && p2 > 0 && p2 !== p1);
    }
    return true;
  });

  // Backwards-compatible signal accessors used by unit tests
  get playerOneKey() {
    return {
      set: (val: number | null) => this.form.controls.playerOneKey.setValue(val),
    };
  }
  get playerTwoKey() {
    return {
      set: (val: number | null) => this.form.controls.playerTwoKey.setValue(val),
    };
  }

  constructor() {
    effect(() => {
      if (this.open()) {
        const fee = Number(this.tournament().defaultFee ?? 0);
        this.form.controls.amount.setValue(fee.toFixed(2), { emitEvent: true });
        const allowed = new Set(this.branchFilteredPlayers().map((p) => p.profileKey));
        const p1 = this.form.controls.playerOneKey.value;
        const p2 = this.form.controls.playerTwoKey.value;
        if (p1 != null && !allowed.has(Number(p1))) {
          this.form.controls.playerOneKey.setValue(null);
        }
        if (p2 != null && !allowed.has(Number(p2))) {
          this.form.controls.playerTwoKey.setValue(null);
        }
        this.errorMessage.set(null);
      }
    });
  }

  onClose(): void {
    this.errorMessage.set(null);
    this.closed.emit();
  }

  onSubmit(): void {
    if (!this.canSubmit()) return;
    this.isSubmitting.set(true);
    this.errorMessage.set(null);

    const v = this.form.getRawValue();
    const p1 = Number(v.playerOneKey);
    const amountVal = this.effectiveAmount();

    const payload = this.isDoubles()
      ? {
          playerOneKey: p1,
          playerTwoKey: Number(v.playerTwoKey),
          tournamentAmount: amountVal,
        }
      : {
          playerKey: p1,
          tournamentAmount: amountVal,
        };

    this.tournamentsService.registerParticipation(this.tournament().tourKey, payload).subscribe({
      next: (res) => {
        this.isSubmitting.set(false);
        this.form.reset({
          search: '',
          minAge: '',
          maxAge: '',
          playerOneKey: null,
          playerTwoKey: null,
          amount: Number(this.tournament().defaultFee ?? 0).toFixed(2),
        });
        this.inscribed.emit({ warnings: res.warnings ?? [] });
        this.closed.emit();
      },
      error: (err) => {
        this.isSubmitting.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo completar la inscripción.');
      },
    });
  }
}
