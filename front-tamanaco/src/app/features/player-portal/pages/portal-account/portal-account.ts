import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { FinancesService } from '../../../finances/services/finances.service';
import {
  formatExchangeRate,
  formatOriginalCurrency,
} from '../../../finances/utils/currency-conversion.util';
import {
  chargeOriginLabel,
  chargeStatusLabel,
  movementTypeLabel,
} from '../../../finances/utils/finance-labels.util';
import {
  computePeriodPresetRange,
  PERIOD_PRESET_OPTIONS,
  type PeriodPreset,
} from '../../../finances/utils/period-presets.util';
import type {
  ChargeDetail,
  ChargeStatus,
  PlayerAccountStatement,
  StatementFilterParams,
} from '../../../../shared/models/finance.model';

type AccountTab = 'movements' | 'charges' | 'payments';
type ChargeFilter = 'ALL' | 'PENDING' | 'PAID' | 'CANCELLED';

@Component({
  selector: 'app-portal-account',
  imports: [
    CurrencyPipe,
    DatePipe,
    ReactiveFormsModule,
    AppIcon,
    AppSkeleton,
    EmptyState,
    ErrorState,
  ],
  templateUrl: './portal-account.html',
  styleUrl: './portal-account.css',
})
export class PortalAccount implements OnInit {
  private readonly financesService = inject(FinancesService);

  readonly statement = signal<PlayerAccountStatement | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly activeTab = signal<AccountTab>('movements');
  readonly chargeFilter = signal<ChargeFilter>('ALL');
  readonly appliedFilters = signal<StatementFilterParams>({});
  readonly activePeriodPreset = signal<PeriodPreset | null>('all');

  readonly periodPresets = PERIOD_PRESET_OPTIONS;
  readonly dateFilterForm = new FormGroup({
    fromDate: new FormControl<string>('', { nonNullable: true }),
    toDate: new FormControl<string>('', { nonNullable: true }),
  });

  readonly filteredCharges = computed<ChargeDetail[]>(() => {
    const charges = this.statement()?.charges ?? [];
    const filter = this.chargeFilter();
    if (filter === 'ALL') return charges;
    if (filter === 'PENDING') {
      return charges.filter(
        (c) => c.chargeStatus === 'PENDING' || c.chargeStatus === 'PARTIAL',
      );
    }
    return charges.filter((c) => c.chargeStatus === filter);
  });

  readonly hasDateFilter = computed(() => {
    const f = this.appliedFilters();
    return Boolean(f.fromDate || f.toDate);
  });

  readonly chargeOriginLabel = chargeOriginLabel;
  readonly chargeStatusLabel = (status: ChargeStatus) => chargeStatusLabel(status);
  readonly movementTypeLabel = movementTypeLabel;
  readonly formatOriginalCurrency = formatOriginalCurrency;
  readonly formatExchangeRate = formatExchangeRate;

  ngOnInit(): void {
    this.loadStatement();
  }

  loadStatement(filters?: StatementFilterParams): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    const active = filters ?? this.appliedFilters();
    this.financesService.getMyStatement(active).subscribe({
      next: (data) => {
        this.statement.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar tu estado de cuenta.',
        );
      },
    });
  }

  applyPeriodPreset(presetId: PeriodPreset): void {
    const range = computePeriodPresetRange(presetId);
    this.activePeriodPreset.set(presetId);
    this.dateFilterForm.patchValue({
      fromDate: range.fromDate,
      toDate: range.toDate,
    });
    const params: StatementFilterParams = {
      fromDate: range.fromDate || undefined,
      toDate: range.toDate || undefined,
    };
    this.appliedFilters.set(params);
    this.loadStatement(params);
  }

  onDateInputChange(): void {
    this.activePeriodPreset.set(null);
  }

  applyDateFilters(): void {
    const raw = this.dateFilterForm.getRawValue();
    const range: StatementFilterParams = {
      fromDate: raw.fromDate || undefined,
      toDate: raw.toDate || undefined,
    };
    this.appliedFilters.set(range);
    this.loadStatement(range);
  }

  clearDateFilters(): void {
    this.dateFilterForm.reset({ fromDate: '', toDate: '' });
    this.activePeriodPreset.set('all');
    this.appliedFilters.set({});
    this.loadStatement({});
  }
}
