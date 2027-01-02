import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { AuthService } from '../../../auth/services/auth.service';
import { MatchResultModal } from '../../components/match-result-modal/match-result-modal';
import type {
  AdminPendingMatchItem,
  AdminPendingTournamentFacet,
  MatchNode,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';

export type PendingStatusFilter = 'ALL' | 'PENDING_CONFIRMATION' | 'DISPUTED' | 'AWAITING_PLAY';

@Component({
  selector: 'app-admin-pending-matches',
  standalone: true,
  imports: [RouterLink, DatePipe, AppIcon, AppSkeleton, EmptyState, ErrorState, MatchResultModal],
  templateUrl: './admin-pending-matches.html',
  styleUrl: './admin-pending-matches.css',
})
export class AdminPendingMatches implements OnInit {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly toastService = inject(ToastService);
  readonly authService = inject(AuthService);

  readonly items = signal<AdminPendingMatchItem[]>([]);
  readonly summary = signal({
    total: 0,
    pendingConfirmationCount: 0,
    disputedCount: 0,
    awaitingPlayCount: 0,
  });
  readonly tournamentsFacet = signal<AdminPendingTournamentFacet[]>([]);

  readonly selectedTourKey = signal<number | null>(null);
  readonly statusFilter = signal<PendingStatusFilter>('ALL');
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly selectedItem = signal<AdminPendingMatchItem | null>(null);
  readonly modalOpen = signal<boolean>(false);

  readonly canUpdateMatch = computed(() => this.authService.hasPermission('matches:update'));

  readonly filteredItems = computed(() => {
    const filter = this.statusFilter();
    const list = this.items();
    if (filter === 'ALL') return list;
    if (filter === 'PENDING_CONFIRMATION') {
      return list.filter((i) => i.hasPendingProposal);
    }
    if (filter === 'DISPUTED') {
      return list.filter((i) => i.proposalStatus === 'DISPUTED');
    }
    return list.filter((i) => !i.hasPendingProposal && i.proposalStatus !== 'DISPUTED');
  });

  readonly selectedMatchNode = computed<MatchNode | null>(() => {
    const item = this.selectedItem();
    if (!item) return null;
    return {
      matchKey: item.matchKey,
      stageKey: item.stageKey,
      roundNumber: item.roundNumber,
      matchOrder: item.matchOrder,
      isBye: item.isBye,
      isWalkover: item.isWalkover,
      isRetired: item.isRetired,
      status: item.status,
      scheduledAt: item.scheduledAt,
      pitchKey: item.pitchKey ?? null,
      pitchName: item.pitchName,
      matchDate: item.matchDate ?? null,
      matchTime: item.matchTime ?? null,
      scheduleStatus: item.scheduleStatus ?? null,
      slot1ConfirmedAt: item.slot1ConfirmedAt ?? null,
      slot2ConfirmedAt: item.slot2ConfirmedAt ?? null,
      slot1RescheduleCount: item.slot1RescheduleCount ?? 0,
      slot2RescheduleCount: item.slot2RescheduleCount ?? 0,
      nextWinnerMatchKey: null,
      nextWinnerSlot: null,
      nextLoserMatchKey: null,
      nextLoserSlot: null,
      winnerParticipationKey: null,
      slots: item.slots.map((s) => ({
        slotNumber: s.slotNumber,
        participationKey: s.participationKey,
        label: s.label,
        seedNumber: null,
        entryType: null,
      })),
      sets: item.sets,
    };
  });

  ngOnInit(): void {
    this.loadPendingMatches();
  }

  loadPendingMatches(): void {
    const tourKey = this.selectedTourKey();
    this.isLoading.set(true);
    this.errorMessage.set(null);

    this.tournamentsService.getAdminPendingMatches(tourKey ?? undefined).subscribe({
      next: (res) => {
        this.items.set(res.items);
        this.summary.set(res.summary);
        if (tourKey === null) {
          this.tournamentsFacet.set(res.tournaments);
        } else if (this.tournamentsFacet().length === 0) {
          this.tournamentsFacet.set(res.tournaments);
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar los partidos pendientes.',
        );
      },
    });
  }

  onTournamentFilterChange(rawValue: string): void {
    const parsed = rawValue ? Number(rawValue) : null;
    this.selectedTourKey.set(parsed && Number.isInteger(parsed) && parsed > 0 ? parsed : null);
    this.loadPendingMatches();
  }

  openResultModal(item: AdminPendingMatchItem): void {
    if (!this.canUpdateMatch()) return;
    this.selectedItem.set(item);
    this.modalOpen.set(true);
  }

  closeResultModal(): void {
    this.modalOpen.set(false);
    this.selectedItem.set(null);
  }

  onResultSaved(): void {
    this.toastService.success('Resultado oficial guardado correctamente.');
    this.closeResultModal();
    this.loadPendingMatches();
  }

  formatProposalSummary(item: AdminPendingMatchItem): string {
    const prop = item.activeProposal;
    if (!prop) return '—';
    const winnerLabel =
      prop.proposedWinnerSlot === 1
        ? item.slot1Label
        : prop.proposedWinnerSlot === 2
          ? item.slot2Label
          : null;
    if (prop.proposedStatus === 'WALKOVER') {
      return winnerLabel ? `WO · Gana ${winnerLabel}` : 'Walkover (WO)';
    }
    const setsLabel = (prop.proposedSets ?? [])
      .map((s) => {
        const base = `${s.gamesPlayerOne}-${s.gamesPlayerTwo}`;
        if ((s.tieBreak || s.superTieBreak) && s.tiePlayerOne != null && s.tiePlayerTwo != null) {
          return `${base} (${s.tiePlayerOne}-${s.tiePlayerTwo})`;
        }
        return base;
      })
      .join(' ');
    if (prop.proposedStatus === 'RETIRED') {
      return setsLabel ? `Retiro (${setsLabel})` : 'Retiro';
    }
    return setsLabel || 'Propuesta registrada';
  }
}
