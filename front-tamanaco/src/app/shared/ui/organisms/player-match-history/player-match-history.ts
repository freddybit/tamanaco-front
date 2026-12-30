import { DatePipe } from '@angular/common';
import { Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { AppIcon } from '../../atoms/app-icon/app-icon';
import { AppSkeleton } from '../../atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../molecules/error-state/error-state';
import type {
  PlayerMatchHistoryItem,
  PlayerMatchHistoryResponse,
} from '../../../models/player-portal.model';

type OutcomeFilter = 'ALL' | 'WIN' | 'LOSS';

@Component({
  selector: 'app-player-match-history',
  standalone: true,
  imports: [DatePipe, RouterLink, AppIcon, AppSkeleton, ErrorState],
  templateUrl: './player-match-history.html',
  styleUrl: './player-match-history.css',
})
export class PlayerMatchHistory {
  readonly history = input<PlayerMatchHistoryResponse | null>(null);
  readonly isLoading = input<boolean>(false);
  readonly errorMessage = input<string | null>(null);
  readonly tournamentRoutePrefix = input<'/portal/tournaments' | '/backoffice/tournaments'>(
    '/portal/tournaments',
  );
  readonly playerRoutePrefix = input<'/portal/players' | '/backoffice/players' | null>(
    '/portal/players',
  );
  readonly title = input<string>('Historial de partidos');
  readonly retry = output<void>();

  readonly outcomeFilter = signal<OutcomeFilter>('ALL');
  readonly selectedTourKey = signal<number | null>(null);

  readonly finishedMatches = computed<PlayerMatchHistoryItem[]>(() =>
    (this.history()?.matches ?? []).filter((m) => m.outcome === 'WIN' || m.outcome === 'LOSS'),
  );

  readonly summary = computed(() => {
    const items = this.finishedMatches();
    let won = 0;
    let lost = 0;
    for (const m of items) {
      if (m.outcome === 'WIN') won += 1;
      else if (m.outcome === 'LOSS') lost += 1;
    }
    return {
      total: items.length,
      played: items.length,
      won,
      lost,
    };
  });

  readonly streaks = computed(() => {
    const backendSummary = this.history()?.summary;
    if (
      backendSummary?.currentWinStreak != null &&
      backendSummary?.bestWinStreak != null
    ) {
      return {
        current: backendSummary.currentWinStreak,
        best: backendSummary.bestWinStreak,
      };
    }
    const items = this.finishedMatches();
    let run = 0;
    let best = 0;
    for (let i = items.length - 1; i >= 0; i -= 1) {
      if (items[i].outcome === 'WIN') {
        run += 1;
        if (run > best) best = run;
      } else {
        run = 0;
      }
    }
    return { current: run, best };
  });

  readonly tournamentOptions = computed(() => {
    const map = new Map<number, string>();
    for (const m of this.finishedMatches()) {
      if (m.tourKey > 0 && !map.has(m.tourKey)) {
        map.set(m.tourKey, m.tourName);
      }
    }
    return Array.from(map.entries())
      .map(([tourKey, tourName]) => ({ tourKey, tourName }))
      .sort((a, b) => a.tourName.localeCompare(b.tourName, 'es'));
  });

  readonly filteredMatches = computed<PlayerMatchHistoryItem[]>(() => {
    const items = this.finishedMatches();
    const outcome = this.outcomeFilter();
    const tourKey = this.selectedTourKey();
    return items.filter((m) => {
      if (outcome !== 'ALL' && m.outcome !== outcome) return false;
      if (tourKey != null && m.tourKey !== tourKey) return false;
      return true;
    });
  });

  onTournamentChange(event: Event): void {
    const val = (event.target as HTMLSelectElement).value;
    const parsed = Number(val);
    this.selectedTourKey.set(val && Number.isInteger(parsed) && parsed > 0 ? parsed : null);
  }

  outcomeLabel(outcome: PlayerMatchHistoryItem['outcome']): string {
    switch (outcome) {
      case 'WIN':
        return 'Victoria';
      case 'LOSS':
        return 'Derrota';
      case 'BYE':
        return 'BYE';
      default:
        return 'Pendiente';
    }
  }

  modalityLabel(modality: string): string {
    return modality?.toUpperCase() === 'DOUBLES' ? 'Dobles' : 'Singles';
  }
}
