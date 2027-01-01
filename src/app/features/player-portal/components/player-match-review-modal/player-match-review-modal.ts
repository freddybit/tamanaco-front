import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  DisputeMatchProposalPayload,
  MatchProposalResultStatus,
  PortalMatchProposalSummary,
  ProposalSetScore,
} from '../../../../shared/models/player-portal.model';
import { formatSetSummary, MATCH_STATUS_LABELS } from '../../../tournaments/utils/tournament-labels.util';
import { PlayerPortalService } from '../../services/player-portal.service';

@Component({
  selector: 'app-player-match-review-modal',
  standalone: true,
  imports: [FormsModule, FinanceModal, AppIcon],
  templateUrl: './player-match-review-modal.html',
  styleUrl: './player-match-review-modal.css',
})
export class PlayerMatchReviewModal {
  private readonly portalService = inject(PlayerPortalService);
  private readonly toastService = inject(ToastService);

  readonly open = input<boolean>(false);
  readonly tourKey = input<number>(0);
  readonly matchKey = input<number>(0);
  readonly slot1Label = input<string>('Slot 1');
  readonly slot2Label = input<string>('Slot 2');
  readonly proposal = input<PortalMatchProposalSummary | null>(null);

  readonly closed = output<void>();
  readonly resolved = output<void>();

  readonly statusLabels = MATCH_STATUS_LABELS;
  readonly formatSetSummary = formatSetSummary;

  readonly disputeMode = signal<boolean>(false);
  readonly disputeReason = signal<string>('');
  readonly includeCounter = signal<boolean>(false);
  readonly counterStatus = signal<MatchProposalResultStatus>('COMPLETED');
  readonly counterWinnerSlot = signal<1 | 2>(1);
  readonly counterSets = signal<ProposalSetScore[]>([]);

  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly proposedWinnerLabel = computed(() => {
    const p = this.proposal();
    if (!p?.proposedWinnerSlot) return 'Por definir';
    return p.proposedWinnerSlot === 1 ? this.slot1Label() : this.slot2Label();
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.disputeMode.set(false);
      this.disputeReason.set('');
      this.includeCounter.set(false);
      this.counterStatus.set('COMPLETED');
      this.counterWinnerSlot.set(1);
      this.counterSets.set([
        { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
        { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
      ]);
      this.errorMessage.set(null);
    });
  }

  addCounterSet(): void {
    this.counterSets.update((list) => [
      ...list,
      { setNumber: list.length + 1, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
    ]);
  }

  removeCounterSet(idx: number): void {
    this.counterSets.update((list) =>
      list.filter((_, i) => i !== idx).map((s, i) => ({ ...s, setNumber: i + 1 })),
    );
  }

  confirm(): void {
    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.portalService
      .confirmMatchProposal(this.tourKey(), this.matchKey())
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.toastService.success('Resultado confirmado y oficializado.');
          this.resolved.emit();
          this.closed.emit();
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.message || 'No se pudo confirmar el resultado.');
        },
      });
  }

  submitDispute(): void {
    const reason = this.disputeReason().trim();
    if (!reason) {
      this.errorMessage.set('Debes indicar el motivo del rechazo o discrepancia.');
      return;
    }

    const payload: DisputeMatchProposalPayload = { disputeReason: reason };
    if (this.includeCounter()) {
      const st = this.counterStatus();
      payload.counterResult = {
        status: st,
        winnerSlot: st === 'COMPLETED' ? undefined : this.counterWinnerSlot(),
        sets: st === 'WALKOVER' ? [] : this.counterSets().map((s) => ({
          setNumber: s.setNumber,
          gamesPlayerOne: Number(s.gamesPlayerOne),
          gamesPlayerTwo: Number(s.gamesPlayerTwo),
          tieBreak: Boolean(s.tieBreak),
          tiePlayerOne: s.tieBreak || s.superTieBreak ? Number(s.tiePlayerOne ?? 0) : null,
          tiePlayerTwo: s.tieBreak || s.superTieBreak ? Number(s.tiePlayerTwo ?? 0) : null,
          superTieBreak: Boolean(s.superTieBreak),
        })),
      };
    }

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    this.portalService
      .disputeMatchProposal(this.tourKey(), this.matchKey(), payload)
      .pipe(finalize(() => this.isSubmitting.set(false)))
      .subscribe({
        next: () => {
          this.toastService.info('Disputa enviada al administrador para revisión.');
          this.resolved.emit();
          this.closed.emit();
        },
        error: (err) => {
          this.errorMessage.set(err?.error?.message || 'No se pudo registrar la disputa.');
        },
      });
  }
}
