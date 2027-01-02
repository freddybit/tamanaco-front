import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, of } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { formatPitchVenueLabel, VenueService } from '../../../../shared/services/venue.service';
import type { PitchItem } from '../../../../shared/models/venue.model';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import type {
  PendingResultMatchItem,
  PendingResultsSummaryResponse,
  PortalUpcomingMatchItem,
} from '../../../../shared/models/player-portal.model';
import type {
  MatchScheduleRespondAction,
  PlayerTournamentView,
} from '../../../tournaments/models/tournament.model';
import {
  canPlayerRespondToSchedule,
  formatMatchDate,
  formatMatchTime,
  formatSetSummary,
  getEffectiveScheduleStatus,
  hasPlayerConfirmedSchedule,
  MATCH_STATUS_LABELS,
} from '../../../tournaments/utils/tournament-labels.util';
import { PlayerMatchReportModal } from '../../components/player-match-report-modal/player-match-report-modal';
import { PlayerMatchReviewModal } from '../../components/player-match-review-modal/player-match-review-modal';
import { PlayerPortalService } from '../../services/player-portal.service';

export interface UpcomingTournamentFacet {
  tourKey: number;
  tourName: string;
  count: number;
}

function normalizeUpcomingStatus(raw?: string | null): string {
  const upper = (raw ?? 'PENDING').trim().toUpperCase();
  if (upper === 'PENDIENTE' || upper === 'PROGRAMADO') return 'PENDING';
  if (upper === 'EN_JUEGO') return 'IN_PROGRESS';
  return upper;
}

export function extractUpcomingMatches(
  tournaments: PlayerTournamentView[],
  excludeMatchKeys: Set<number>,
): PortalUpcomingMatchItem[] {
  const result: PortalUpcomingMatchItem[] = [];
  const seen = new Set<number>();

  for (const tour of tournaments ?? []) {
    const myParKey = tour.myParticipationKey;
    if (!myParKey) continue;

    for (const stage of tour.stages ?? []) {
      for (const match of stage.matches ?? []) {
        if (match.isBye || match.isWalkover || match.isRetired) continue;
        const status = normalizeUpcomingStatus(match.status);
        if (status !== 'PENDING' && status !== 'IN_PROGRESS') continue;
        if (excludeMatchKeys.has(match.matchKey)) continue;

        const slots = match.slots ?? [];
        const slot1 = slots.find((s) => s.slotNumber === 1) ?? slots[0] ?? null;
        const slot2 = slots.find((s) => s.slotNumber === 2) ?? slots[1] ?? null;
        const s1Key = slot1?.participationKey ?? null;
        const s2Key = slot2?.participationKey ?? null;

        const mySlot: 1 | 2 | null =
          s1Key === myParKey ? 1 : s2Key === myParKey ? 2 : null;
        if (!mySlot) continue;
        if (match.matchKey > 0 && seen.has(match.matchKey)) continue;
        if (match.matchKey > 0) seen.add(match.matchKey);

        result.push({
          tourKey: tour.tourKey,
          tourName: tour.tourName || 'Torneo',
          modality: tour.modality || 'SINGLES',
          stageName: stage.stageName || 'Fase',
          roundNumber: match.roundNumber ?? 1,
          matchKey: match.matchKey,
          status: status as 'PENDING' | 'IN_PROGRESS',
          mySlot,
          slot1Label: slot1?.label || 'Por definir',
          slot2Label: slot2?.label || 'Por definir',
          scheduledAt: match.scheduledAt ?? null,
          pitchKey: match.pitchKey ?? null,
          pitchName: match.pitchName ?? null,
          matchDate: match.matchDate ?? null,
          matchTime: match.matchTime ?? null,
          scheduleStatus: match.scheduleStatus ?? null,
          slot1ConfirmedAt: match.slot1ConfirmedAt ?? null,
          slot2ConfirmedAt: match.slot2ConfirmedAt ?? null,
          slot1RescheduleCount: match.slot1RescheduleCount ?? 0,
          slot2RescheduleCount: match.slot2RescheduleCount ?? 0,
          hasBothSlots: s1Key != null && s2Key != null,
        });
      }
    }
  }

  result.sort((a, b) => {
    const aKey = a.matchDate ? `${a.matchDate}T${formatMatchTime(a.matchTime) ?? '00:00'}` : (a.scheduledAt ?? '');
    const bKey = b.matchDate ? `${b.matchDate}T${formatMatchTime(b.matchTime) ?? '00:00'}` : (b.scheduledAt ?? '');
    if (aKey && bKey) {
      const cmp = aKey.localeCompare(bKey);
      if (cmp !== 0) return cmp;
    } else if (aKey) {
      return -1;
    } else if (bKey) {
      return 1;
    }
    const tCmp = a.tourName.localeCompare(b.tourName);
    if (tCmp !== 0) return tCmp;
    const rCmp = a.roundNumber - b.roundNumber;
    if (rCmp !== 0) return rCmp;
    return a.matchKey - b.matchKey;
  });

  return result;
}

@Component({
  selector: 'app-portal-pending-results',
  standalone: true,
  imports: [
    DatePipe,
    RouterLink,
    AppIcon,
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
  private readonly venueService = inject(VenueService);
  private readonly toastService = inject(ToastService);

  private userSelectedTab = false;

  readonly data = signal<PendingResultsSummaryResponse | null>(null);
  readonly upcomingMatches = signal<PortalUpcomingMatchItem[]>([]);
  readonly pitchMap = signal<Map<number, PitchItem>>(new Map());
  readonly respondingMatchKey = signal<number | null>(null);
  readonly activeTab = signal<'to-play' | 'results'>('to-play');
  readonly selectedTourKey = signal<number | null>(null);

  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly partialErrorMessage = signal<string | null>(null);

  readonly reportingUpcoming = signal<PortalUpcomingMatchItem | null>(null);
  readonly reviewingItem = signal<PendingResultMatchItem | null>(null);
  readonly editingItem = signal<PendingResultMatchItem | null>(null);

  readonly statusLabels = MATCH_STATUS_LABELS;
  readonly formatSetSummary = formatSetSummary;

  readonly toPlayCount = computed(() => this.upcomingMatches().length);

  readonly resultsCount = computed(() => {
    const d = this.data();
    if (!d) return 0;
    return d.awaitingMyConfirmation.length + d.submittedByMe.length + d.disputed.length;
  });

  readonly availableUpcomingTournaments = computed<UpcomingTournamentFacet[]>(() => {
    const map = new Map<number, UpcomingTournamentFacet>();
    for (const m of this.upcomingMatches()) {
      const existing = map.get(m.tourKey);
      if (existing) existing.count += 1;
      else map.set(m.tourKey, { tourKey: m.tourKey, tourName: m.tourName, count: 1 });
    }
    return [...map.values()].sort((a, b) => {
      const cmp = a.tourName.toLowerCase().localeCompare(b.tourName.toLowerCase());
      return cmp !== 0 ? cmp : a.tourKey - b.tourKey;
    });
  });

  readonly filteredUpcomingMatches = computed(() => {
    const filterKey = this.selectedTourKey();
    const list = this.upcomingMatches();
    if (filterKey == null) return list;
    return list.filter((m) => m.tourKey === filterKey);
  });

  readonly heroUpcomingMatch = computed(() => this.filteredUpcomingMatches()[0] ?? null);
  readonly remainingUpcomingMatches = computed(() => this.filteredUpcomingMatches().slice(1));

  readonly reportModalOpen = computed(
    () => this.editingItem() !== null || this.reportingUpcoming() !== null,
  );
  readonly reportTourKey = computed(
    () => this.editingItem()?.tourKey ?? this.reportingUpcoming()?.tourKey ?? 0,
  );
  readonly reportMatchKey = computed(
    () => this.editingItem()?.matchKey ?? this.reportingUpcoming()?.matchKey ?? 0,
  );
  readonly reportSlot1Label = computed(
    () => this.editingItem()?.slot1Label ?? this.reportingUpcoming()?.slot1Label ?? 'Slot 1',
  );
  readonly reportSlot2Label = computed(
    () => this.editingItem()?.slot2Label ?? this.reportingUpcoming()?.slot2Label ?? 'Slot 2',
  );

  ngOnInit(): void {
    this.loadData();
  }

  selectTab(tab: 'to-play' | 'results'): void {
    this.userSelectedTab = true;
    this.activeTab.set(tab);
  }

  selectTournamentFilter(tourKey: number | null): void {
    this.selectedTourKey.set(tourKey);
  }

  closeReportModal(): void {
    this.editingItem.set(null);
    this.reportingUpcoming.set(null);
  }

  openReportUpcoming(item: PortalUpcomingMatchItem): void {
    if (!item.hasBothSlots) return;
    this.editingItem.set(null);
    this.reportingUpcoming.set(item);
  }

  openEditProposal(item: PendingResultMatchItem): void {
    this.reportingUpcoming.set(null);
    this.editingItem.set(item);
  }

  loadData(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.partialErrorMessage.set(null);

    let pendingFailed = false;
    let upcomingFailed = false;
    let pendingErrText = 'No se pudieron cargar los resultados pendientes.';
    let upcomingErrText = 'No se pudieron cargar los partidos por jugar.';

    const pending$ = this.portalService.getPendingResults().pipe(
      catchError((err) => {
        pendingFailed = true;
        pendingErrText = err?.error?.message || pendingErrText;
        return of<PendingResultsSummaryResponse>({
          awaitingMyConfirmation: [],
          submittedByMe: [],
          disputed: [],
          totalActionable: 0,
        });
      }),
    );

    const hasDetailedFn = typeof this.portalService.getMyTournamentsDetailed === 'function';
    const tournaments$ = hasDetailedFn
      ? this.portalService.getMyTournamentsDetailed().pipe(
          catchError((err) => {
            upcomingFailed = true;
            upcomingErrText = err?.error?.message || upcomingErrText;
            return of<PlayerTournamentView[]>([]);
          }),
        )
      : of<PlayerTournamentView[]>([]);

    const pitches$ = this.venueService.getPitches().pipe(
      catchError(() => of<PitchItem[]>([])),
    );

    forkJoin({ pending: pending$, tournaments: tournaments$, pitches: pitches$ }).subscribe({
      next: ({ pending, tournaments, pitches }) => {
        this.isLoading.set(false);
        this.pitchMap.set(new Map((pitches ?? []).map((p) => [p.pitchKey, p])));
        if (pendingFailed && (!hasDetailedFn || upcomingFailed)) {
          this.errorMessage.set(pendingErrText);
          this.data.set(null);
          this.upcomingMatches.set([]);
          return;
        }

        const excludeKeys = new Set<number>([
          ...pending.awaitingMyConfirmation.map((i) => i.matchKey),
          ...pending.submittedByMe.map((i) => i.matchKey),
          ...pending.disputed.map((i) => i.matchKey),
        ]);
        const upcoming = extractUpcomingMatches(tournaments ?? [], excludeKeys);

        this.data.set(pending);
        this.upcomingMatches.set(upcoming);

        const currentFilter = this.selectedTourKey();
        if (currentFilter != null && !upcoming.some((m) => m.tourKey === currentFilter)) {
          this.selectedTourKey.set(null);
        }

        if (pendingFailed) {
          this.partialErrorMessage.set(pendingErrText);
        } else if (upcomingFailed) {
          this.partialErrorMessage.set(upcomingErrText);
        }

        if (!this.userSelectedTab) {
          const totalResults =
            pending.awaitingMyConfirmation.length +
            pending.submittedByMe.length +
            pending.disputed.length;
          if (pending.awaitingMyConfirmation.length > 0 || (upcoming.length === 0 && totalResults > 0)) {
            this.activeTab.set('results');
          } else {
            this.activeTab.set('to-play');
          }
        }
      },
    });
  }

  venueLabel(pitchKey?: number | null): string | null {
    if (pitchKey == null) return null;
    return formatPitchVenueLabel(this.pitchMap().get(pitchKey));
  }

  formattedDate(matchDate?: string | null): string | null {
    return formatMatchDate(matchDate);
  }

  formattedTime(matchTime?: string | null): string | null {
    return formatMatchTime(matchTime);
  }

  scheduleBadge(
    item: PortalUpcomingMatchItem,
  ): { label: string; kind: 'success' | 'warning' | 'danger' | 'info' } | null {
    const eff = getEffectiveScheduleStatus(item.scheduleStatus, item.scheduledAt);
    if (!eff) return null;
    if (eff === 'CONFIRMED') {
      return { label: 'Horario confirmado', kind: 'success' };
    }
    if (eff === 'DECLINED') {
      return { label: 'Horario rechazado', kind: 'danger' };
    }
    if (hasPlayerConfirmedSchedule(item, item.mySlot)) {
      return { label: 'Confirmaste · Esperando rival', kind: 'info' };
    }
    return { label: 'Pendiente de confirmación', kind: 'warning' };
  }

  canRespondSchedule(item: PortalUpcomingMatchItem): boolean {
    return canPlayerRespondToSchedule(item, item.mySlot);
  }

  respondSchedule(item: PortalUpcomingMatchItem, action: MatchScheduleRespondAction): void {
    if (this.respondingMatchKey() !== null) return;
    this.respondingMatchKey.set(item.matchKey);

    this.portalService.respondMatchSchedule(item.tourKey, item.matchKey, action).subscribe({
      next: () => {
        this.respondingMatchKey.set(null);
        this.toastService.success(
          action === 'CONFIRM'
            ? 'Horario confirmado.'
            : 'Indicaste que no confirmas este horario.',
        );
        this.loadData();
      },
      error: (err) => {
        this.respondingMatchKey.set(null);
        this.toastService.error(
          err?.error?.message || 'No se pudo registrar tu respuesta al horario.',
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

  counterScoreLabel(item: PendingResultMatchItem): string | null {
    const p = item.proposal;
    if (p.counterSets?.length) return this.formatSetSummary(p.counterSets);
    if (p.counterStatus === 'WALKOVER') return 'W.O.';
    if (p.counterStatus === 'RETIRED') return 'Retiro';
    return null;
  }
}
