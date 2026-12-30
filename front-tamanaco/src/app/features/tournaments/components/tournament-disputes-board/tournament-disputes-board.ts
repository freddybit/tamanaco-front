import { DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import type { TournamentDisputeItem } from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { formatSetSummary, MATCH_STATUS_LABELS } from '../../utils/tournament-labels.util';

@Component({
  selector: 'app-tournament-disputes-board',
  standalone: true,
  imports: [DatePipe, FormsModule, AppIcon, AppSkeleton, EmptyState, ErrorState],
  templateUrl: './tournament-disputes-board.html',
  styleUrl: './tournament-disputes-board.css',
})
export class TournamentDisputesBoard implements OnInit {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly toastService = inject(ToastService);

  readonly tourKey = input.required<number>();
  readonly canResolve = input<boolean>(false);

  readonly resolved = output<void>();
  readonly openCustomResult = output<number>();
  readonly countChanged = output<number>();

  readonly items = signal<TournamentDisputeItem[]>([]);
  readonly includeResolved = signal<boolean>(false);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly resolvingKey = signal<number | null>(null);
  readonly notesByKey = signal<Record<number, string>>({});

  readonly statusLabels = MATCH_STATUS_LABELS;
  readonly formatSetSummary = formatSetSummary;

  readonly openCount = computed(
    () => this.items().filter((i) => i.status === 'DISPUTED').length,
  );

  ngOnInit(): void {
    this.load();
  }

  toggleResolved(checked: boolean): void {
    this.includeResolved.set(checked);
    this.load();
  }

  load(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.tournamentsService
      .getTournamentDisputes(this.tourKey(), this.includeResolved())
      .subscribe({
        next: (rows) => {
          this.items.set(rows);
          this.isLoading.set(false);
          this.countChanged.emit(rows.filter((r) => r.status === 'DISPUTED').length);
        },
        error: (err) => {
          this.isLoading.set(false);
          this.errorMessage.set(
            err?.error?.message || 'No se pudieron cargar las disputas del torneo.',
          );
        },
      });
  }

  setNote(proposalKey: number, val: string): void {
    this.notesByKey.update((m) => ({ ...m, [proposalKey]: val }));
  }

  resolve(d: TournamentDisputeItem, mode: 'ACCEPT_PROPOSER' | 'ACCEPT_COUNTER'): void {
    this.resolvingKey.set(d.proposalKey);
    const adminNote = (this.notesByKey()[d.proposalKey] ?? '').trim() || undefined;
    this.tournamentsService
      .resolveDispute(this.tourKey(), d.proposalKey, { mode, adminNote })
      .pipe(finalize(() => this.resolvingKey.set(null)))
      .subscribe({
        next: () => {
          this.toastService.success('Disputa resuelta y resultado oficial actualizado.');
          this.load();
          this.resolved.emit();
        },
        error: (err) => {
          this.toastService.error(err?.error?.message || 'No se pudo resolver la disputa.');
        },
      });
  }

  winnerName(d: TournamentDisputeItem, slot: 1 | 2 | null): string {
    if (slot === 1) return d.slot1Label;
    if (slot === 2) return d.slot2Label;
    return 'Por definir';
  }
}
