import { CurrencyPipe } from '@angular/common';
import { Component, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import type {
  DeleteTournamentResponse,
  TournamentDeleteImpact,
  TournamentPaymentHandling,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { TOURNAMENT_STATUS_LABELS } from '../../utils/tournament-labels.util';

@Component({
  selector: 'app-delete-tournament-modal',
  imports: [CurrencyPipe, FormsModule, FinanceModal, AppIcon, AppSkeleton],
  templateUrl: './delete-tournament-modal.html',
  styleUrl: './delete-tournament-modal.css',
})
export class DeleteTournamentModal {
  private readonly tournamentsService = inject(TournamentsService);

  readonly open = input.required<boolean>();
  readonly tourKey = input<number | null>(null);
  readonly tourName = input<string>('');

  readonly closed = output<void>();
  readonly deleted = output<DeleteTournamentResponse>();

  readonly loading = signal<boolean>(false);
  readonly submitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly impact = signal<TournamentDeleteImpact | null>(null);
  readonly paymentHandling = signal<TournamentPaymentHandling>('KEEP_CREDIT');

  readonly statusLabels = TOURNAMENT_STATUS_LABELS;

  constructor() {
    effect(() => {
      const isOpen = this.open();
      const key = this.tourKey();
      if (isOpen && key && key > 0) {
        untracked(() => this.loadImpact(key));
      } else if (!isOpen) {
        untracked(() => {
          this.impact.set(null);
          this.errorMessage.set(null);
          this.paymentHandling.set('KEEP_CREDIT');
          this.submitting.set(false);
        });
      }
    });
  }

  loadImpact(key: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.paymentHandling.set('KEEP_CREDIT');
    this.tournamentsService.getDeleteImpact(key).subscribe({
      next: (data) => {
        this.impact.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo obtener el resumen de impacto del torneo.',
        );
      },
    });
  }

  confirmDelete(): void {
    const key = this.tourKey();
    if (!key || this.loading() || this.submitting()) return;

    const imp = this.impact();
    const handling: TournamentPaymentHandling =
      imp && imp.appliedPaymentsCount > 0 ? this.paymentHandling() : 'KEEP_CREDIT';

    this.submitting.set(true);
    this.errorMessage.set(null);

    this.tournamentsService.remove(key, handling).subscribe({
      next: (res) => {
        this.submitting.set(false);
        this.deleted.emit(res);
      },
      error: (err) => {
        this.submitting.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo eliminar el torneo.');
      },
    });
  }
}
