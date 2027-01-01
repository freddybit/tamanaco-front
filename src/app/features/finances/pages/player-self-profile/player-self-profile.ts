import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { finalize } from 'rxjs';
import { FinancesService } from '../../services/finances.service';
import { AuthService } from '../../../auth/services/auth.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { TournamentsService } from '../../../tournaments/services/tournaments.service';
import { BracketTreeSvg } from '../../../tournaments/components/bracket-tree-svg/bracket-tree-svg';
import { ParticipantStatsModal } from '../../../tournaments/components/participant-stats-modal/participant-stats-modal';
import {
  buildTournamentThemeVars,
  resolveTournamentLogoUrl,
} from '../../../tournaments/utils/tournament-theme.util';
import {
  chargeOriginLabel,
  chargeProgressPercent,
  chargeStatusLabel,
  getInitials,
  movementTypeLabel,
} from '../../utils/finance-labels.util';
import {
  formatExchangeRate,
  formatOriginalCurrency,
} from '../../utils/currency-conversion.util';
import {
  extractBlobErrorMessage,
  triggerBlobDownload,
} from '../../utils/download-blob.util';
import {
  computePeriodPresetRange,
  PERIOD_PRESET_OPTIONS,
  type PeriodPreset,
} from '../../utils/period-presets.util';
import type {
  PlayerAccountStatement,
  StatementFilterParams,
} from '../../../../shared/models/finance.model';
import type {
  PlayerTournamentView,
  TournamentStageNode,
} from '../../../tournaments/models/tournament.model';

@Component({
  selector: 'app-player-self-profile',
  imports: [CurrencyPipe, DatePipe, DecimalPipe, ReactiveFormsModule, RouterLink, BracketTreeSvg, ParticipantStatsModal, ImgFallbackDirective, AppIcon, AppSkeleton, EmptyState, ErrorState],
  templateUrl: './player-self-profile.html',
  styleUrl: './player-self-profile.css',
})
export class PlayerSelfProfile implements OnInit {
  private readonly financesService = inject(FinancesService);
  private readonly tournamentsService = inject(TournamentsService);
  private readonly toastService = inject(ToastService);
  readonly authService = inject(AuthService);

  readonly statement = signal<PlayerAccountStatement | null>(null);
  readonly appliedFilters = signal<StatementFilterParams>({});
  readonly activeTab = signal<'movements' | 'charges' | 'payments' | 'tournaments'>('movements');
  readonly chargeFilter = signal<'ALL' | 'PENDING' | 'PAID' | 'CANCELLED'>('ALL');
  readonly isLoading = signal<boolean>(true);
  readonly isExporting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly myTournaments = signal<PlayerTournamentView[]>([]);
  readonly tournamentsLoaded = signal<boolean>(false);
  readonly tournamentsLoading = signal<boolean>(false);
  readonly exportingTourKey = signal<string | null>(null);
  readonly statsTourKey = signal<number | null>(null);

  readonly chargeStatusLabel = chargeStatusLabel;
  readonly chargeOriginLabel = chargeOriginLabel;
  readonly movementTypeLabel = movementTypeLabel;
  readonly getInitials = getInitials;
  readonly chargeProgressPercent = chargeProgressPercent;
  readonly formatOriginalCurrency = formatOriginalCurrency;
  readonly formatExchangeRate = formatExchangeRate;
  readonly periodPresets = PERIOD_PRESET_OPTIONS;
  readonly activePeriodPreset = signal<PeriodPreset | 'custom'>('all');
  readonly buildThemeVars = buildTournamentThemeVars;
  readonly resolveLogoUrl = resolveTournamentLogoUrl;

  readonly dateFilterForm = new FormGroup({
    fromDate: new FormControl('', { nonNullable: true }),
    toDate: new FormControl('', { nonNullable: true }),
  });

  readonly hasDateFilter = computed(() => {
    const f = this.appliedFilters();
    return Boolean(f.fromDate || f.toDate);
  });

  readonly filteredCharges = computed(() => {
    const list = this.statement()?.charges ?? [];
    const filter = this.chargeFilter();
    if (filter === 'ALL') return list;
    if (filter === 'PENDING') {
      return list.filter((c) => c.chargeStatus === 'PENDING' || c.chargeStatus === 'PARTIAL');
    }
    return list.filter((c) => c.chargeStatus === filter);
  });

  ngOnInit(): void {
    this.loadStatement();
  }

  loadStatement(filters?: StatementFilterParams): void {
    const effective = filters ?? this.appliedFilters();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.financesService.getMyStatement(effective).subscribe({
      next: (data) => {
        this.statement.set(data);
        this.appliedFilters.set(effective);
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

  applyPeriodPreset(preset: PeriodPreset): void {
    const range = computePeriodPresetRange(preset);
    this.dateFilterForm.reset(range);
    this.activePeriodPreset.set(preset);
    this.applyDateFilters();
  }

  onDateInputChange(): void {
    this.activePeriodPreset.set('custom');
  }

  applyDateFilters(): void {
    const raw = this.dateFilterForm.getRawValue();
    this.loadStatement({
      fromDate: raw.fromDate || undefined,
      toDate: raw.toDate || undefined,
    });
  }

  clearDateFilters(): void {
    this.dateFilterForm.reset({ fromDate: '', toDate: '' });
    this.activePeriodPreset.set('all');
    this.loadStatement({});
  }

  downloadStatement(): void {
    if (this.isExporting()) return;
    this.isExporting.set(true);
    this.errorMessage.set(null);

    const accNum = this.statement()?.account.accountNumber ?? 'mi-cuenta';
    this.financesService
      .exportMyStatement(this.appliedFilters())
      .pipe(finalize(() => this.isExporting.set(false)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `relacion-cuenta-${accNum}.pdf`);
          this.toastService.success('Relación de cuenta PDF descargada.');
        },
        error: async (err) => {
          this.errorMessage.set(
            await extractBlobErrorMessage(err, 'No se pudo descargar tu estado de cuenta.'),
          );
        },
      });
  }

  openTournamentsTab(): void {
    this.activeTab.set('tournaments');
    if (this.tournamentsLoaded()) return;
    this.tournamentsLoading.set(true);
    this.tournamentsService.getMyTournaments().subscribe({
      next: (list) => {
        this.myTournaments.set(list ?? []);
        this.tournamentsLoaded.set(true);
        this.tournamentsLoading.set(false);
      },
      error: (err) => {
        this.tournamentsLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar tus torneos.',
        );
      },
    });
  }

  bracketStagesFor(tour: PlayerTournamentView): TournamentStageNode[] {
    return (tour.stages ?? []).filter(
      (s) =>
        s.parentStageKey == null &&
        (s.format === 'SINGLE_ELIMINATION' ||
          s.format === 'DOUBLE_ELIMINATION' ||
          s.format === 'CUSTOM'),
    );
  }

  downloadMyStandingsPdf(tourKey: number, stageKey: number): void {
    const token = `st-${tourKey}-${stageKey}`;
    if (this.exportingTourKey() === token) return;
    this.exportingTourKey.set(token);
    this.tournamentsService
      .exportMyStageStandingsPdf(tourKey, stageKey)
      .pipe(finalize(() => this.exportingTourKey.set(null)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `tablas-${tourKey}-${stageKey}.pdf`);
          this.toastService.success('Tablas PDF descargadas.');
        },
        error: async (err) => {
          const msg = await extractBlobErrorMessage(
            err,
            'No se pudo descargar el PDF de tablas.',
          );
          this.errorMessage.set(msg);
          this.toastService.error(msg);
        },
      });
  }

  downloadMyBracketPdf(tourKey: number, stageKey: number): void {
    const token = `br-${tourKey}-${stageKey}`;
    if (this.exportingTourKey() === token) return;
    this.exportingTourKey.set(token);
    this.tournamentsService
      .exportMyBracketPdf(tourKey, stageKey)
      .pipe(finalize(() => this.exportingTourKey.set(null)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `llave-${tourKey}-${stageKey}.pdf`);
          this.toastService.success('Llave PDF descargada.');
        },
        error: async (err) => {
          const msg = await extractBlobErrorMessage(
            err,
            'No se pudo descargar el PDF de la llave.',
          );
          this.errorMessage.set(msg);
          this.toastService.error(msg);
        },
      });
  }

  onLogout(): void {
    this.authService.logout();
  }
}
