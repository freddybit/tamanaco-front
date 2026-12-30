import { DecimalPipe } from '@angular/common';
import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import type { ParticipantTournamentStats } from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  MODALITY_LABELS,
  STAGE_FORMAT_LABELS,
} from '../../utils/tournament-labels.util';

@Component({
  selector: 'app-participant-stats-modal',
  imports: [DecimalPipe, FinanceModal, AppIcon, AppSkeleton, ErrorState],
  templateUrl: './participant-stats-modal.html',
  styleUrl: './participant-stats-modal.css',
})
export class ParticipantStatsModal {
  private readonly tournamentsService = inject(TournamentsService);

  readonly open = input.required<boolean>();
  readonly tourKey = input.required<number>();
  readonly participationKey = input<number | null>(null);
  readonly selfMode = input<boolean>(false);
  readonly portalMode = input<boolean>(false);

  readonly closed = output<void>();

  readonly loading = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly stats = signal<ParticipantTournamentStats | null>(null);

  readonly modalityLabels = MODALITY_LABELS;
  readonly formatLabels = STAGE_FORMAT_LABELS;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const tour = this.tourKey();
      const parKey = this.participationKey();
      const isSelf = this.selfMode();
      const isPortal = this.portalMode();
      if (isOpen && tour > 0 && (isSelf || (parKey != null && parKey > 0))) {
        untracked(() => this.loadStats(tour, parKey, isSelf, isPortal));
      } else if (!isOpen) {
        untracked(() => {
          this.stats.set(null);
          this.errorMessage.set(null);
          this.loading.set(false);
        });
      }
    });
  }

  loadStats(tour: number, parKey: number | null, isSelf: boolean, isPortal = false): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    const req$ = isSelf
      ? this.tournamentsService.getMyTournamentStats(tour)
      : isPortal
        ? this.tournamentsService.getPortalParticipantStats(tour, parKey!)
        : this.tournamentsService.getParticipantStats(tour, parKey!);

    req$.subscribe({
      next: (data) => {
        this.stats.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar las estadísticas del participante.',
        );
      },
    });
  }

  outcomeLabel(outcome: string): string {
    if (outcome === 'WIN') return 'Victoria';
    if (outcome === 'LOSS') return 'Derrota';
    if (outcome === 'BYE') return 'BYE';
    return 'Pendiente';
  }
}
