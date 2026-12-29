import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import {
  extractBlobErrorMessage,
  triggerBlobDownload,
} from '../../../../shared/utils/download-blob.util';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import type { GlobalStandingsResponse, TournamentDetail } from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { TIEBREAKER_LABELS } from '../../utils/tournament-labels.util';
import { buildTournamentThemeVars } from '../../utils/tournament-theme.util';
import { ParticipantStatsModal } from '../participant-stats-modal/participant-stats-modal';

@Component({
  selector: 'app-global-standings-table',
  imports: [DecimalPipe, FormsModule, ParticipantStatsModal, AppIcon, AppSkeleton, EmptyState, ErrorState],
  templateUrl: './global-standings-table.html',
  styleUrl: './global-standings-table.css',
})
export class GlobalStandingsTable {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly toastService = inject(ToastService);

  readonly tourKey = input.required<number>();
  readonly tournament = input<TournamentDetail | null>(null);
  readonly lockedStageKey = input<number | null>(null);
  readonly reloadToken = input<number>(0);
  readonly showScopeSelector = input<boolean>(true);

  readonly editRules = output<number>();
  readonly createGroupStage = output<void>();

  readonly selectedScopeStageKey = signal<number | null>(null);
  readonly normalizeByPlayed = signal<boolean>(false);
  readonly data = signal<GlobalStandingsResponse | null>(null);
  readonly loading = signal<boolean>(false);
  readonly exporting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly statsParKey = signal<number | null>(null);

  readonly tiebreakerLabels = TIEBREAKER_LABELS;
  readonly themeVars = computed(() => {
    const t = this.tournament();
    return t ? buildTournamentThemeVars(t) : null;
  });

  readonly hasH2H = computed(() =>
    (this.data()?.appliedTiebreakers ?? []).includes('HEAD_TO_HEAD'),
  );

  readonly effectiveStageKey = computed<number | null>(
    () => this.lockedStageKey() ?? this.selectedScopeStageKey(),
  );

  constructor() {
    effect(() => {
      const tour = this.tourKey();
      const stage = this.effectiveStageKey();
      const norm = this.normalizeByPlayed();
      const _reload = this.reloadToken();
      if (!Number.isInteger(tour) || tour <= 0) return;
      untracked(() => this.loadStandings(tour, stage, norm));
    });
  }

  reload(): void {
    this.loadStandings(this.tourKey(), this.effectiveStageKey(), this.normalizeByPlayed());
  }

  private loadStandings(tourKey: number, stageKey: number | null, normalizeByPlayed: boolean): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .getGlobalStandings(tourKey, { stageKey, normalizeByPlayed })
      .subscribe({
        next: (res) => {
          this.data.set(res);
          this.loading.set(false);
        },
        error: (err) => {
          this.loading.set(false);
          this.errorMessage.set(
            err?.error?.message || 'No se pudo cargar la Tabla General del torneo.',
          );
        },
      });
  }

  onNormalizeChange(event: Event): void {
    this.normalizeByPlayed.set((event.target as HTMLInputElement).checked);
  }

  onEditRules(): void {
    const refKey = this.data()?.referenceStageKey;
    if (refKey != null) {
      this.editRules.emit(refKey);
    }
  }

  groupSummaryTitle(groups?: Array<{ stageName: string; groupName: string; groupPosition: number }>): string {
    if (!groups || groups.length <= 1) return '';
    return groups.map((g) => `${g.stageName} · ${g.groupName} (#${g.groupPosition})`).join(' | ');
  }

  exportPdf(): void {
    const tour = this.tourKey();
    if (!Number.isInteger(tour) || tour <= 0 || this.exporting()) return;
    this.exporting.set(true);
    this.tournamentsService
      .exportGlobalStandingsPdf(tour, {
        stageKey: this.effectiveStageKey(),
        normalizeByPlayed: this.normalizeByPlayed(),
      })
      .pipe(finalize(() => this.exporting.set(false)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `tabla-general-${tour}.pdf`);
          this.toastService.success('Tabla General PDF descargada.');
        },
        error: async (err) => {
          const msg = await extractBlobErrorMessage(
            err,
            'No se pudo exportar la Tabla General a PDF.',
          );
          this.errorMessage.set(msg);
          this.toastService.error(msg);
        },
      });
  }
}
