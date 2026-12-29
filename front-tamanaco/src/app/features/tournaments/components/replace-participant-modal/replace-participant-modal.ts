import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import type {
  GroupStandings,
  MatchNode,
  ParticipationDetail,
  StandingRow,
  TournamentModality,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import { formatSetSummary, MATCH_STATUS_LABELS } from '../../utils/tournament-labels.util';

const PLAYED_STATUSES = new Set(['COMPLETED', 'WALKOVER', 'RETIRED']);

interface SwapCandidate {
  groupStageKey: number;
  groupName: string;
  participationKey: number;
  label: string;
}

@Component({
  selector: 'app-replace-participant-modal',
  imports: [FormsModule, FinanceModal, AppIcon],
  templateUrl: './replace-participant-modal.html',
  styleUrl: './replace-participant-modal.css',
})
export class ReplaceParticipantModal {
  private readonly tournamentsService = inject(TournamentsService);

  readonly open = input.required<boolean>();
  readonly tourKey = input.required<number>();
  readonly stageKey = input.required<number>();
  readonly groupStageKey = input.required<number>();
  readonly groupName = input<string>('');
  readonly modality = input<TournamentModality>('SINGLES');
  readonly outgoing = input<StandingRow | null>(null);
  readonly participations = input<ParticipationDetail[]>([]);
  readonly allGroups = input<GroupStandings[]>([]);
  readonly matchesByGroup = input<Record<number, MatchNode[]>>({});

  readonly closed = output<void>();
  readonly completed = output<{ mode: 'replace' | 'swap'; resetMatchesCount: number }>();

  readonly mode = signal<'replace' | 'swap'>('replace');
  readonly selectedReplaceKey = signal<number | null>(null);
  readonly selectedSwapKey = signal<string>('');
  readonly confirmReset = signal<boolean>(false);
  readonly submitting = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);

  readonly statusLabels = MATCH_STATUS_LABELS;
  readonly formatSetSummary = formatSetSummary;

  readonly nounSingular = computed(() => (this.modality() === 'DOUBLES' ? 'pareja' : 'jugador'));

  readonly currentGroupMemberKeys = computed(() => {
    const grp = this.allGroups().find((g) => g.groupStageKey === this.groupStageKey());
    return new Set((grp?.rows ?? []).map((r) => r.participationKey));
  });

  readonly replaceCandidates = computed(() => {
    const inGroup = this.currentGroupMemberKeys();
    return this.participations().filter((p) => !inGroup.has(p.partKey));
  });

  readonly swapCandidates = computed<SwapCandidate[]>(() => {
    const myGroupKey = this.groupStageKey();
    const out: SwapCandidate[] = [];
    for (const g of this.allGroups()) {
      if (g.groupStageKey === myGroupKey) continue;
      for (const r of g.rows) {
        out.push({
          groupStageKey: g.groupStageKey,
          groupName: g.groupName,
          participationKey: r.participationKey,
          label: r.label,
        });
      }
    }
    return out;
  });

  readonly parsedSwapCandidate = computed<SwapCandidate | null>(() => {
    const raw = this.selectedSwapKey();
    if (!raw) return null;
    const [gKey, pKey] = raw.split(':').map(Number);
    return (
      this.swapCandidates().find(
        (c) => c.groupStageKey === gKey && c.participationKey === pKey,
      ) ?? null
    );
  });

  readonly affectedPlayedMatches = computed<Array<{ matchKey: number; groupName: string; summary: string }>>(() => {
    const out = this.outgoing();
    if (!out) return [];
    const byGroup = this.matchesByGroup();
    const result: Array<{ matchKey: number; groupName: string; summary: string }> = [];
    const seen = new Set<number>();

    const collectFor = (gKey: number, gName: string, parKey: number) => {
      for (const m of byGroup[gKey] ?? []) {
        if (seen.has(m.matchKey)) continue;
        if (!PLAYED_STATUSES.has(m.status)) continue;
        const involves = m.slots.some((s) => s.participationKey === parKey);
        if (!involves) continue;
        seen.add(m.matchKey);
        const score = m.sets.length > 0 ? formatSetSummary(m.sets) : (this.statusLabels[m.status] || m.status);
        result.push({
          matchKey: m.matchKey,
          groupName: gName,
          summary: `${m.slots[0]?.label || 'TBD'} vs ${m.slots[1]?.label || 'TBD'} (${score})`,
        });
      }
    };

    collectFor(this.groupStageKey(), this.groupName(), out.participationKey);

    if (this.mode() === 'swap') {
      const target = this.parsedSwapCandidate();
      if (target) {
        collectFor(target.groupStageKey, target.groupName, target.participationKey);
      }
    }

    return result;
  });

  readonly canSubmit = computed(() => {
    if (this.submitting() || !this.outgoing()) return false;
    if (this.mode() === 'replace' && !this.selectedReplaceKey()) return false;
    if (this.mode() === 'swap' && !this.parsedSwapCandidate()) return false;
    if (this.affectedPlayedMatches().length > 0 && !this.confirmReset()) return false;
    return true;
  });

  constructor() {
    effect(() => {
      const isOpen = this.open();
      if (isOpen) {
        untracked(() => {
          this.selectedReplaceKey.set(null);
          this.selectedSwapKey.set('');
          this.confirmReset.set(false);
          this.errorMessage.set(null);
          this.submitting.set(false);
          this.mode.set(this.replaceCandidates().length > 0 ? 'replace' : 'swap');
        });
      }
    });
  }

  switchMode(next: 'replace' | 'swap'): void {
    this.mode.set(next);
    this.confirmReset.set(false);
    this.errorMessage.set(null);
  }

  submit(): void {
    const out = this.outgoing();
    if (!out || !this.canSubmit()) return;

    this.submitting.set(true);
    this.errorMessage.set(null);
    const mustReset = this.affectedPlayedMatches().length > 0;

    if (this.mode() === 'replace') {
      const incomingKey = this.selectedReplaceKey();
      if (!incomingKey) return;
      this.tournamentsService
        .replaceParticipant(this.tourKey(), this.stageKey(), {
          groupStageKey: this.groupStageKey(),
          outgoingParticipationKey: out.participationKey,
          incomingParticipationKey: incomingKey,
          confirmResetPlayedMatches: mustReset && this.confirmReset(),
        })
        .subscribe({
          next: (res) => {
            this.submitting.set(false);
            this.completed.emit({ mode: 'replace', resetMatchesCount: res.resetMatchesCount ?? 0 });
          },
          error: (err) => {
            this.submitting.set(false);
            this.errorMessage.set(err?.error?.message || 'No se pudo completar el reemplazo.');
          },
        });
    } else {
      const target = this.parsedSwapCandidate();
      if (!target) return;
      this.tournamentsService
        .swapParticipants(this.tourKey(), this.stageKey(), {
          sourceStageKey: this.groupStageKey(),
          sourceParticipationKey: out.participationKey,
          targetStageKey: target.groupStageKey,
          targetParticipationKey: target.participationKey,
          confirmResetPlayedMatches: mustReset && this.confirmReset(),
        })
        .subscribe({
          next: (res) => {
            this.submitting.set(false);
            this.completed.emit({ mode: 'swap', resetMatchesCount: res?.resetMatchesCount ?? 0 });
          },
          error: (err) => {
            this.submitting.set(false);
            this.errorMessage.set(err?.error?.message || 'No se pudo realizar el intercambio.');
          },
        });
    }
  }
}
