import { Component, computed, effect, inject, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { finalize } from 'rxjs';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import type {
  CreateMatchProposalPayload,
  MatchProposalResultStatus,
  PortalMatchProposalSummary,
  ProposalSetScore,
} from '../../../../shared/models/player-portal.model';
import { PlayerPortalService } from '../../services/player-portal.service';

export const MIN_RESULT_SETS = 1;
export const MAX_RESULT_SETS = 5;

@Component({
  selector: 'app-player-match-report-modal',
  standalone: true,
  imports: [FormsModule, FinanceModal, AppIcon],
  templateUrl: './player-match-report-modal.html',
  styleUrl: './player-match-report-modal.css',
})
export class PlayerMatchReportModal {
  private readonly portalService = inject(PlayerPortalService);
  private readonly toastService = inject(ToastService);

  readonly open = input<boolean>(false);
  readonly tourKey = input<number>(0);
  readonly matchKey = input<number>(0);
  readonly slot1Label = input<string>('Slot 1');
  readonly slot2Label = input<string>('Slot 2');
  readonly editingProposal = input<PortalMatchProposalSummary | null>(null);

  readonly closed = output<void>();
  readonly submitted = output<void>();

  readonly maxSets = MAX_RESULT_SETS;
  readonly minSets = MIN_RESULT_SETS;

  readonly resultStatus = signal<MatchProposalResultStatus>('COMPLETED');
  readonly winnerSlot = signal<1 | 2>(1);
  readonly sets = signal<ProposalSetScore[]>([]);
  readonly isSubmitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly isEditMode = computed(() => this.editingProposal() !== null);

  readonly statusOptions: Array<{ value: MatchProposalResultStatus; label: string }> = [
    { value: 'COMPLETED', label: 'Normal' },
    { value: 'WALKOVER', label: 'W.O.' },
    { value: 'RETIRED', label: 'Retiro' },
  ];

  readonly winnerPreview = computed(() => {
    const status = this.resultStatus();
    if (status !== 'COMPLETED') {
      const slot = this.winnerSlot();
      return {
        slot,
        label: slot === 1 ? this.slot1Label() : this.slot2Label(),
        isTie: false,
      };
    }
    let s1 = 0;
    let s2 = 0;
    for (const s of this.sets()) {
      const g1 = Number(s.gamesPlayerOne);
      const g2 = Number(s.gamesPlayerTwo);
      if (!Number.isFinite(g1) || !Number.isFinite(g2)) continue;
      if (g1 > g2) s1 += 1;
      else if (g2 > g1) s2 += 1;
      else if (s.tieBreak || s.superTieBreak) {
        const t1 = Number(s.tiePlayerOne ?? 0);
        const t2 = Number(s.tiePlayerTwo ?? 0);
        if (t1 > t2) s1 += 1;
        else if (t2 > t1) s2 += 1;
      }
    }
    if (s1 === s2) return { slot: null, label: '', isTie: true };
    const slot: 1 | 2 = s1 > s2 ? 1 : 2;
    return { slot, label: slot === 1 ? this.slot1Label() : this.slot2Label(), isTie: false };
  });

  constructor() {
    effect(() => {
      if (!this.open()) return;
      this.errorMessage.set(null);
      const ep = this.editingProposal();
      if (ep) {
        this.resultStatus.set(ep.proposedStatus);
        this.winnerSlot.set(ep.proposedWinnerSlot ?? 1);
        this.sets.set(
          ep.proposedSets?.length
            ? ep.proposedSets.map((s) => ({
                ...s,
                tieBreak: Boolean(s.tieBreak && !s.superTieBreak),
                superTieBreak: Boolean(s.superTieBreak),
              }))
            : [
                { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
                { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
              ],
        );
      } else {
        this.resultStatus.set('COMPLETED');
        this.winnerSlot.set(1);
        this.sets.set([
          { setNumber: 1, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
          { setNumber: 2, gamesPlayerOne: 6, gamesPlayerTwo: 0, tieBreak: false, superTieBreak: false },
        ]);
      }
    });
  }

  selectStatus(status: MatchProposalResultStatus): void {
    this.resultStatus.set(status);
    this.errorMessage.set(null);
  }

  onSetChange(): void {
    this.errorMessage.set(null);
    this.sets.update((list) => list.map((s) => ({ ...s })));
  }

  onTieBreakToggle(idx: number, checked: boolean): void {
    this.errorMessage.set(null);
    this.sets.update((list) =>
      list.map((s, i) =>
        i === idx ? { ...s, tieBreak: checked, superTieBreak: checked ? false : s.superTieBreak } : { ...s },
      ),
    );
  }

  onSuperTieBreakToggle(idx: number, checked: boolean): void {
    this.errorMessage.set(null);
    this.sets.update((list) =>
      list.map((s, i) =>
        i === idx ? { ...s, superTieBreak: checked, tieBreak: checked ? false : s.tieBreak } : { ...s },
      ),
    );
  }

  addSet(): void {
    if (this.sets().length >= this.maxSets) return;
    this.errorMessage.set(null);
    this.sets.update((list) => [
      ...list,
      {
        setNumber: list.length + 1,
        gamesPlayerOne: 6,
        gamesPlayerTwo: 0,
        tieBreak: false,
        superTieBreak: false,
      },
    ]);
  }

  removeSet(idx: number): void {
    if (this.sets().length <= this.minSets) return;
    this.errorMessage.set(null);
    this.sets.update((list) =>
      list.filter((_, i) => i !== idx).map((s, i) => ({ ...s, setNumber: i + 1 })),
    );
  }

  submit(): void {
    const status = this.resultStatus();
    const sanitizedSets: ProposalSetScore[] = [];

    if (status === 'COMPLETED' && this.sets().length === 0) {
      this.errorMessage.set('Agrega al menos un set para enviar la propuesta.');
      return;
    }

    if (status !== 'WALKOVER') {
      let w1 = 0;
      let w2 = 0;
      for (const s of this.sets()) {
        const g1 = Number(s.gamesPlayerOne);
        const g2 = Number(s.gamesPlayerTwo);
        if (!Number.isInteger(g1) || !Number.isInteger(g2) || g1 < 0 || g2 < 0) {
          this.errorMessage.set(`Los games del set ${s.setNumber} deben ser enteros >= 0.`);
          return;
        }
        const hasTb = Boolean(s.tieBreak || s.superTieBreak);
        if (
          hasTb &&
          (s.tiePlayerOne == null ||
            s.tiePlayerTwo == null ||
            !Number.isInteger(Number(s.tiePlayerOne)) ||
            !Number.isInteger(Number(s.tiePlayerTwo)) ||
            Number(s.tiePlayerOne) < 0 ||
            Number(s.tiePlayerTwo) < 0)
        ) {
          this.errorMessage.set(`Indica ambos puntajes de tie-break en el set ${s.setNumber}.`);
          return;
        }
        if (g1 > g2) w1 += 1;
        else if (g2 > g1) w2 += 1;
        else if (hasTb && Number(s.tiePlayerOne) !== Number(s.tiePlayerTwo)) {
          if (Number(s.tiePlayerOne) > Number(s.tiePlayerTwo)) w1 += 1;
          else w2 += 1;
        } else if (status === 'COMPLETED') {
          this.errorMessage.set(`El set ${s.setNumber} no puede terminar empatado sin tie-break.`);
          return;
        }
        sanitizedSets.push({
          setNumber: s.setNumber,
          gamesPlayerOne: g1,
          gamesPlayerTwo: g2,
          tieBreak: Boolean(s.tieBreak),
          tiePlayerOne: hasTb ? Number(s.tiePlayerOne) : null,
          tiePlayerTwo: hasTb ? Number(s.tiePlayerTwo) : null,
          superTieBreak: Boolean(s.superTieBreak),
        });
      }
      if (status === 'COMPLETED' && w1 === w2) {
        this.errorMessage.set('El partido no puede terminar empatado en sets ganados.');
        return;
      }
    }

    const payload: CreateMatchProposalPayload = {
      status,
      winnerSlot: status === 'COMPLETED' ? undefined : this.winnerSlot(),
      sets: sanitizedSets,
    };

    this.isSubmitting.set(true);
    this.errorMessage.set(null);
    const req$ = this.isEditMode()
      ? this.portalService.updateMatchProposal(this.tourKey(), this.matchKey(), payload)
      : this.portalService.proposeMatchResult(this.tourKey(), this.matchKey(), payload);

    req$.pipe(finalize(() => this.isSubmitting.set(false))).subscribe({
      next: () => {
        this.toastService.success(
          this.isEditMode()
            ? 'Propuesta actualizada. Espera la confirmación del rival.'
            : 'Resultado enviado. Queda pendiente de confirmación del rival.',
        );
        this.submitted.emit();
        this.closed.emit();
      },
      error: (err) => {
        this.errorMessage.set(err?.error?.message || 'No se pudo enviar la propuesta.');
      },
    });
  }
}
