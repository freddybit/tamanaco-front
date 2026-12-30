import { Component, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import type {
  PendingResultMatchItem,
  PendingResultsSummaryResponse,
} from '../../../../shared/models/player-portal.model';
import { formatSetSummary, MATCH_STATUS_LABELS } from '../../../tournaments/utils/tournament-labels.util';
import { PlayerMatchReportModal } from '../../components/player-match-report-modal/player-match-report-modal';
import { PlayerMatchReviewModal } from '../../components/player-match-review-modal/player-match-review-modal';
import { PlayerPortalService } from '../../services/player-portal.service';

@Component({
  selector: 'app-portal-pending-results',
  standalone: true,
  imports: [
    RouterLink,
    AppSkeleton,
    EmptyState,
    ErrorState,
    PlayerMatchReportModal,
    PlayerMatchReviewModal,
  ],
  templateUrl: './portal-pending-results.html',
  styleUrl: './portal-pending-results.css',
})
export class PortalPendingResults implements OnInit {
  private readonly portalService = inject(PlayerPortalService);
  private readonly toastService = inject(ToastService);

  readonly data = signal<PendingResultsSummaryResponse | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly reviewingItem = signal<PendingResultMatchItem | null>(null);
  readonly editingItem = signal<PendingResultMatchItem | null>(null);

  readonly statusLabels = MATCH_STATUS_LABELS;
  readonly formatSetSummary = formatSetSummary;

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.portalService.getPendingResults().subscribe({
      next: (res) => {
        this.data.set(res);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar los resultados pendientes.',
        );
      },
    });
  }

  cancelProposal(item: PendingResultMatchItem): void {
    if (typeof window !== 'undefined' && !window.confirm('¿Cancelar esta propuesta pendiente?')) {
      return;
    }
    this.portalService.cancelMatchProposal(item.tourKey, item.matchKey).subscribe({
      next: () => {
        this.toastService.info('Propuesta cancelada.');
        this.loadData();
      },
      error: (err) => {
        this.toastService.error(err?.error?.message || 'No se pudo cancelar la propuesta.');
      },
    });
  }

  scoreLabel(item: PendingResultMatchItem): string {
    const p = item.proposal;
    if (p.proposedSets?.length) return this.formatSetSummary(p.proposedSets);
    return p.proposedStatus === 'WALKOVER' ? 'W.O.' : 'Retiro';
  }
}
