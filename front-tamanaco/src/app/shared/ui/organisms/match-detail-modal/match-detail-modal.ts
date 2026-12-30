import { DatePipe } from '@angular/common';
import { Component, computed, input, output } from '@angular/core';
import { FinanceModal } from '../../../../features/finances/components/finance-modal/finance-modal';
import type { MatchNode, MatchSetScore, MatchSlot } from '../../../../features/tournaments/models/tournament.model';
import { MATCH_STATUS_LABELS } from '../../../../features/tournaments/utils/tournament-labels.util';
import { AppIcon } from '../../atoms/app-icon/app-icon';

@Component({
  selector: 'app-match-detail-modal',
  standalone: true,
  imports: [DatePipe, FinanceModal, AppIcon],
  templateUrl: './match-detail-modal.html',
  styleUrl: './match-detail-modal.css',
})
export class MatchDetailModal {
  readonly open = input<boolean>(false);
  readonly match = input<MatchNode | null>(null);
  readonly stageName = input<string>('');
  readonly groupName = input<string>('');
  readonly canDownloadFlyer = input<boolean>(false);
  readonly downloadingFlyer = input<boolean>(false);
  readonly closed = output<void>();
  readonly downloadFlyer = output<MatchNode>();

  readonly statusLabels = MATCH_STATUS_LABELS;

  readonly subtitle = computed(() => {
    const m = this.match();
    const parts = [
      this.stageName().trim(),
      this.groupName().trim(),
      m?.roundNumber ? `Ronda ${m.roundNumber}` : '',
    ].filter(Boolean);
    return parts.join(' · ');
  });

  readonly slot1 = computed<MatchSlot>(() => {
    const m = this.match();
    return (
      m?.slots?.[0] ?? {
        slotNumber: 1,
        participationKey: null,
        label: 'Por definir',
        seedNumber: null,
        entryType: null,
      }
    );
  });

  readonly slot2 = computed<MatchSlot>(() => {
    const m = this.match();
    return (
      m?.slots?.[1] ?? {
        slotNumber: 2,
        participationKey: null,
        label: 'Por definir',
        seedNumber: null,
        entryType: null,
      }
    );
  });

  readonly sortedSets = computed<MatchSetScore[]>(() =>
    [...(this.match()?.sets ?? [])].sort((a, b) => a.setNumber - b.setNumber),
  );

  readonly totals = computed(() => {
    let setsP1 = 0;
    let setsP2 = 0;
    let gamesP1 = 0;
    let gamesP2 = 0;

    for (const st of this.sortedSets()) {
      const g1 = st.gamesPlayerOne ?? 0;
      const g2 = st.gamesPlayerTwo ?? 0;
      gamesP1 += g1;
      gamesP2 += g2;

      const t1 = st.tiePlayerOne ?? 0;
      const t2 = st.tiePlayerTwo ?? 0;
      if (g1 > g2) setsP1 += 1;
      else if (g2 > g1) setsP2 += 1;
      else if ((st.tieBreak || st.superTieBreak) && t1 !== t2) {
        if (t1 > t2) setsP1 += 1;
        else setsP2 += 1;
      }
    }
    return { setsP1, setsP2, gamesP1, gamesP2 };
  });

  readonly isByeMatch = computed(() => {
    const m = this.match();
    return Boolean(m?.isBye || m?.status === 'BYE');
  });

  readonly winnerSlot = computed<1 | 2 | null>(() => {
    const m = this.match();
    if (!m || m.winnerParticipationKey == null) return null;
    if (this.slot1().participationKey === m.winnerParticipationKey) return 1;
    if (this.slot2().participationKey === m.winnerParticipationKey) return 2;
    return null;
  });

  readonly winnerLabel = computed<string | null>(() => {
    const ws = this.winnerSlot();
    if (ws === 1) return this.slot1().label;
    if (ws === 2) return this.slot2().label;
    return null;
  });

  setColumnLabel(st: MatchSetScore, idx: number): string {
    return st.superTieBreak ? 'STB' : `S${st.setNumber || idx + 1}`;
  }

  tieScore(st: MatchSetScore, player: 1 | 2): number | null {
    if (!st.tieBreak || st.superTieBreak) return null;
    return player === 1 ? (st.tiePlayerOne ?? null) : (st.tiePlayerTwo ?? null);
  }
}
