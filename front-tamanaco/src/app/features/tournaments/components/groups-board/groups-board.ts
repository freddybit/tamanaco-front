import { DecimalPipe } from '@angular/common';
import { Component, computed, effect, inject, input, output, signal, untracked } from '@angular/core';
import { FormControl, FormGroup, FormsModule, ReactiveFormsModule, Validators } from '@angular/forms';
import { finalize } from 'rxjs';
import { FinanceModal } from '../../../finances/components/finance-modal/finance-modal';
import { ToastService } from '../../../../shared/services/toast.service';
import {
  extractBlobErrorMessage,
  triggerBlobDownload,
} from '../../../../shared/utils/download-blob.util';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import type {
  GroupStandings,
  MatchNode,
  ParticipationDetail,
  StageStandings,
  StandingRow,
  TiebreakerCriterion,
  TournamentDetail,
  TournamentGraph,
  TournamentStageNode,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  ALL_TIEBREAKER_OPTIONS,
  formatSetSummary,
  MATCH_STATUS_LABELS,
  TIEBREAKER_LABELS,
} from '../../utils/tournament-labels.util';
import { GlobalStandingsTable } from '../global-standings-table/global-standings-table';
import { ParticipantStatsModal } from '../participant-stats-modal/participant-stats-modal';
import { ReplaceParticipantModal } from '../replace-participant-modal/replace-participant-modal';

@Component({
  selector: 'app-groups-board',
  imports: [
    DecimalPipe,
    FormsModule,
    ReactiveFormsModule,
    FinanceModal,
    GlobalStandingsTable,
    ParticipantStatsModal,
    ReplaceParticipantModal,
    AppIcon,
    AppSkeleton,
    EmptyState,
    ErrorState,
  ],
  templateUrl: './groups-board.html',
  styleUrl: './groups-board.css',
})
export class GroupsBoard {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly toastService = inject(ToastService);

  readonly tourKey = input.required<number>();
  readonly graph = input.required<TournamentGraph>();
  readonly tournament = input<TournamentDetail | null>(null);
  readonly participations = input<ParticipationDetail[]>([]);
  readonly initialStageKey = input<number | null>(null);
  readonly reloadToken = input<number>(0);
  readonly openRulesRequest = input<{ stageKey: number; seq: number } | null>(null);

  readonly changed = output<void>();
  readonly matchSelected = output<MatchNode>();
  readonly flyerSelected = output<MatchNode>();

  readonly selectedStageKey = signal<number | null>(null);
  readonly standingsViewMode = signal<'groups' | 'global' | 'both'>('groups');
  readonly standings = signal<StageStandings | null>(null);
  readonly loading = signal<boolean>(false);
  readonly exportingStandings = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly localReload = signal<number>(0);

  readonly configModalOpen = signal<boolean>(false);
  readonly configModalError = signal<string | null>(null);
  readonly statsParKey = signal<number | null>(null);
  readonly tiebreakModalGroup = signal<GroupStandings | null>(null);
  readonly manualRanks = signal<Record<number, number>>({});
  readonly promoteTargetKey = signal<number | null>(null);
  readonly replacingCtx = signal<{
    groupStageKey: number;
    groupName: string;
    outgoing: StandingRow;
  } | null>(null);
  readonly addTbChoice = signal<TiebreakerCriterion | ''>('');

  readonly matchesByGroup = computed<Record<number, MatchNode[]>>(() => {
    const map: Record<number, MatchNode[]> = {};
    for (const st of this.graph().stages) {
      map[st.tournamentStageKey] = st.matches ?? [];
    }
    return map;
  });

  readonly cfgForm = new FormGroup({
    pointsWin: new FormControl<number>(3, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsLoss: new FormControl<number>(1, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsWoWin: new FormControl<number>(3, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    pointsWoLoss: new FormControl<number>(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
    advanceCount: new FormControl<number>(2, { nonNullable: true, validators: [Validators.required, Validators.min(1)] }),
    bestRunnersUpCount: new FormControl<number>(0, { nonNullable: true, validators: [Validators.required, Validators.min(0)] }),
  });

  readonly tiebreakers = signal<TiebreakerCriterion[]>([
    'POINTS',
    'HEAD_TO_HEAD',
    'SETS_DIFF',
    'GAMES_DIFF',
    'RANKING',
    'MANUAL',
  ]);

  readonly tiebreakerLabels = TIEBREAKER_LABELS;
  readonly statusLabels = MATCH_STATUS_LABELS;
  readonly formatSetSummary = formatSetSummary;

  readonly availableTiebreakersToAdd = computed(() => {
    const active = new Set(this.tiebreakers());
    return ALL_TIEBREAKER_OPTIONS.filter((tb) => !active.has(tb));
  });

  readonly globalReloadToken = computed(() => this.reloadToken() + this.localReload());

  readonly groupStages = computed(() =>
    this.graph().stages.filter(
      (s) => s.parentStageKey == null && (s.format === 'ROUND_ROBIN' || s.format === 'SWISS'),
    ),
  );

  readonly knockoutTargets = computed(() =>
    this.graph().stages.filter(
      (s) => s.parentStageKey == null && s.tournamentStageKey !== this.selectedStageKey(),
    ),
  );

  readonly currentStage = computed<TournamentStageNode | null>(() => {
    const key = this.selectedStageKey();
    return this.groupStages().find((s) => s.tournamentStageKey === key) ?? this.groupStages()[0] ?? null;
  });

  private lastAppliedInitialStageKey: number | null = null;
  private lastRulesSeq = -1;

  constructor() {
    effect(() => {
      const stages = this.groupStages();
      const preferred = this.initialStageKey();
      const current = untracked(() => this.selectedStageKey());

      if (
        preferred != null &&
        preferred !== this.lastAppliedInitialStageKey &&
        stages.some((s) => s.tournamentStageKey === preferred)
      ) {
        this.lastAppliedInitialStageKey = preferred;
        this.selectedStageKey.set(preferred);
      } else if ((!current || !stages.some((s) => s.tournamentStageKey === current)) && stages.length > 0) {
        this.selectedStageKey.set(stages[0].tournamentStageKey);
      }
    });

    effect(() => {
      const stage = this.currentStage();
      const _reload = this.reloadToken();
      if (stage) untracked(() => this.loadStandings(stage.tournamentStageKey));
      else this.standings.set(null);
    });

    effect(() => {
      const req = this.openRulesRequest();
      if (!req || req.seq === this.lastRulesSeq) return;
      if (!this.groupStages().some((s) => s.tournamentStageKey === req.stageKey)) return;
      this.lastRulesSeq = req.seq;
      untracked(() => {
        this.selectedStageKey.set(req.stageKey);
        this.openConfig();
      });
    });
  }

  loadStandings(stageKey: number): void {
    this.loading.set(true);
    this.errorMessage.set(null);
    this.tournamentsService.getStandings(this.tourKey(), stageKey).subscribe({
      next: (data) => {
        this.standings.set(data);
        this.loading.set(false);
      },
      error: (err) => {
        this.loading.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudieron calcular las posiciones.');
      },
    });
  }

  matchesForGroup(groupStageKey: number): MatchNode[] {
    return this.graph().stages.find((s) => s.tournamentStageKey === groupStageKey)?.matches ?? [];
  }

  matrixMatch(groupStageKey: number, rowParKey: number, colParKey: number): MatchNode | null {
    if (rowParKey === colParKey) return null;
    return (
      this.matchesForGroup(groupStageKey).find((m) => {
        const keys = m.slots.map((s) => s.participationKey);
        return keys.includes(rowParKey) && keys.includes(colParKey);
      }) ?? null
    );
  }

  matrixLabel(m: MatchNode | null, rowParKey: number): string {
    if (!m) return '—';
    if (m.sets.length > 0) {
      const isSlot1 = m.slots[0]?.participationKey === rowParKey;
      return m.sets
        .map((s) => (isSlot1 ? `${s.gamesPlayerOne}-${s.gamesPlayerTwo}` : `${s.gamesPlayerTwo}-${s.gamesPlayerOne}`))
        .join(' ');
    }
    return m.status === 'WALKOVER' ? 'WO' : m.status === 'RETIRED' ? 'RET' : 'vs';
  }

  openConfig(): void {
    const stage = this.currentStage();
    if (!stage) return;
    const cfg = stage.stageConfig ?? {};
    this.cfgForm.reset({
      pointsWin: cfg.pointsWin ?? 3,
      pointsLoss: cfg.pointsLoss ?? 1,
      pointsWoWin: cfg.pointsWalkoverWin ?? 3,
      pointsWoLoss: cfg.pointsWalkoverLoss ?? 0,
      advanceCount: cfg.advanceCount ?? 2,
      bestRunnersUpCount: cfg.bestRunnersUpCount ?? 0,
    });
    this.tiebreakers.set(
      cfg.tiebreakers?.length
        ? [...cfg.tiebreakers]
        : ['POINTS', 'HEAD_TO_HEAD', 'SETS_DIFF', 'GAMES_DIFF', 'RANKING', 'MANUAL'],
    );
    this.addTbChoice.set('');
    this.configModalError.set(null);
    this.configModalOpen.set(true);
  }

  moveTiebreaker(index: number, delta: -1 | 1): void {
    const list = [...this.tiebreakers()];
    const nextIdx = index + delta;
    if (nextIdx < 0 || nextIdx >= list.length) return;
    [list[index], list[nextIdx]] = [list[nextIdx], list[index]];
    this.tiebreakers.set(list);
  }

  removeTiebreaker(index: number): void {
    if (this.tiebreakers().length <= 1) return;
    this.tiebreakers.update((list) => list.filter((_, i) => i !== index));
  }

  addTiebreaker(): void {
    const choice = this.addTbChoice();
    if (!choice) return;
    this.tiebreakers.update((list) => [...list, choice]);
    this.addTbChoice.set('');
  }

  saveConfig(): void {
    const stage = this.currentStage();
    if (!stage || this.cfgForm.invalid) return;
    const v = this.cfgForm.getRawValue();
    this.configModalError.set(null);
    this.tournamentsService
      .updateStage(this.tourKey(), stage.tournamentStageKey, {
        stageConfig: {
          pointsWin: v.pointsWin,
          pointsLoss: v.pointsLoss,
          pointsWalkoverWin: v.pointsWoWin,
          pointsWalkoverLoss: v.pointsWoLoss,
          advanceCount: v.advanceCount,
          bestRunnersUpCount: v.bestRunnersUpCount,
          tiebreakers: [...this.tiebreakers()],
        },
      })
      .subscribe({
        next: () => {
          this.configModalOpen.set(false);
          this.configModalError.set(null);
          this.localReload.update((n) => n + 1);
          this.toastService.success('Reglas y desempates actualizados.');
          this.changed.emit();
        },
        error: (err) => {
          const msg = err?.error?.message || 'Error al guardar reglas.';
          const normalized = Array.isArray(msg) ? msg.join(' · ') : String(msg);
          this.configModalError.set(normalized);
          this.toastService.error(normalized);
        },
      });
  }

  openManualTiebreak(g: GroupStandings): void {
    const map: Record<number, number> = {};
    g.rows.forEach((r) => {
      map[r.participationKey] = r.manualTiebreakRank ?? r.position;
    });
    this.manualRanks.set(map);
    this.tiebreakModalGroup.set(g);
  }

  setRank(parKey: number, val: number): void {
    this.manualRanks.update((m) => ({ ...m, [parKey]: Math.max(1, Number(val) || 1) }));
  }

  saveManualTiebreak(): void {
    const stage = this.currentStage();
    const g = this.tiebreakModalGroup();
    if (!stage || !g) return;
    const rankings = g.rows.map((r) => ({
      participationKey: r.participationKey,
      rank: this.manualRanks()[r.participationKey] ?? r.position,
    }));
    this.tournamentsService
      .setManualTiebreak(this.tourKey(), stage.tournamentStageKey, rankings)
      .subscribe({
        next: (updated) => {
          this.standings.set(updated);
          this.tiebreakModalGroup.set(null);
          this.localReload.update((n) => n + 1);
          this.toastService.success('Desempate manual aplicado.');
        },
        error: (err) => this.errorMessage.set(err?.error?.message || 'Error al guardar desempate manual.'),
      });
  }

  openReplaceModal(group: GroupStandings, row: StandingRow): void {
    this.replacingCtx.set({
      groupStageKey: group.groupStageKey,
      groupName: group.groupName,
      outgoing: row,
    });
  }

  onReplaceCompleted(evt: { mode: 'replace' | 'swap'; resetMatchesCount: number }): void {
    this.replacingCtx.set(null);
    this.localReload.update((n) => n + 1);
    const resetMsg =
      evt.resetMatchesCount > 0
        ? ` (${evt.resetMatchesCount} resultado(s) reiniciado(s))`
        : '';
    this.toastService.success(
      (evt.mode === 'replace' ? 'Participante reemplazado' : 'Intercambio realizado') +
        resetMsg +
        '.',
    );
    this.changed.emit();
  }

  promote(): void {
    const stage = this.currentStage();
    const target = this.promoteTargetKey();
    if (!stage || !target) return;
    this.tournamentsService
      .promoteStage(this.tourKey(), stage.tournamentStageKey, target, true)
      .subscribe({
        next: () => {
          this.toastService.success('Clasificados promovidos correctamente.');
          this.changed.emit();
        },
        error: (err) => this.errorMessage.set(err?.error?.message || 'Error al promover clasificados.'),
      });
  }

  nextSwissRound(): void {
    const stage = this.currentStage();
    if (!stage) return;
    this.tournamentsService.swissNextRound(this.tourKey(), stage.tournamentStageKey).subscribe({
      next: () => this.changed.emit(),
      error: (err) => this.errorMessage.set(err?.error?.message || 'No se pudo generar la ronda Suiza.'),
    });
  }

  exportStandingsPdf(): void {
    const stage = this.currentStage();
    if (!stage || this.exportingStandings()) return;
    this.exportingStandings.set(true);
    this.tournamentsService
      .exportStageStandingsPdf(this.tourKey(), stage.tournamentStageKey)
      .pipe(finalize(() => this.exportingStandings.set(false)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `tablas-${this.tourKey()}-${stage.tournamentStageKey}.pdf`);
          this.toastService.success('Tablas de posiciones PDF descargadas.');
        },
        error: async (err) => {
          const msg = await extractBlobErrorMessage(
            err,
            'No se pudo exportar las tablas de posiciones a PDF.',
          );
          this.errorMessage.set(msg);
          this.toastService.error(msg);
        },
      });
  }
}
