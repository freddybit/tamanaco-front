import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { finalize, forkJoin } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import { ToastService } from '../../../../shared/services/toast.service';
import {
  extractBlobErrorMessage,
  triggerBlobDownload,
} from '../../../../shared/utils/download-blob.util';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import type {
  DeleteTournamentResponse,
  MatchNode,
  PlayerOption,
  TournamentDetail,
  TournamentGraph,
  TournamentStageNode,
  TournamentWarning,
} from '../../models/tournament.model';
import { TournamentsService } from '../../services/tournaments.service';
import {
  MODALITY_LABELS,
  TOURNAMENT_BRANCH_LABELS,
  TOURNAMENT_STATUS_LABELS,
} from '../../utils/tournament-labels.util';
import {
  buildTournamentThemeVars,
  resolveTournamentLogoUrl,
} from '../../utils/tournament-theme.util';
import { InscriptionModal } from '../../components/inscription-modal/inscription-modal';
import { StagePipelineMap } from '../../components/stage-pipeline-map/stage-pipeline-map';
import { GroupsBoard } from '../../components/groups-board/groups-board';
import { GlobalStandingsTable } from '../../components/global-standings-table/global-standings-table';
import { BracketTreeSvg } from '../../components/bracket-tree-svg/bracket-tree-svg';
import { MatchResultModal } from '../../components/match-result-modal/match-result-modal';
import { MatchFlyerModal } from '../../components/match-flyer-modal/match-flyer-modal';
import { ParticipantStatsModal } from '../../components/participant-stats-modal/participant-stats-modal';
import { DeleteTournamentModal } from '../../components/delete-tournament-modal/delete-tournament-modal';
import { TournamentDisputesBoard } from '../../components/tournament-disputes-board/tournament-disputes-board';
import { TournamentSummaryModal } from '../../components/tournament-summary-modal/tournament-summary-modal';

@Component({
  selector: 'app-tournament-workspace',
  imports: [
    CurrencyPipe,
    DatePipe,
    RouterLink,
    ImgFallbackDirective,
    InscriptionModal,
    StagePipelineMap,
    GroupsBoard,
    GlobalStandingsTable,
    BracketTreeSvg,
    MatchResultModal,
    MatchFlyerModal,
    ParticipantStatsModal,
    DeleteTournamentModal,
    TournamentDisputesBoard,
    TournamentSummaryModal,
    AppIcon,
    AppSkeleton,
    EmptyState,
    ErrorState,
  ],
  templateUrl: './tournament-workspace.html',
  styleUrl: './tournament-workspace.css',
})
export class TournamentWorkspace implements OnInit {
  private readonly tournamentsService = inject(TournamentsService);
  private readonly toastService = inject(ToastService);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);

  readonly id = input.required<string>();

  readonly tournament = signal<TournamentDetail | null>(null);
  readonly graph = signal<TournamentGraph>({ stages: [], links: [] });
  readonly players = signal<PlayerOption[]>([]);
  readonly activeTab = signal<'inscriptions' | 'pipeline' | 'groups' | 'global-standings' | 'bracket' | 'disputes'>('inscriptions');
  readonly openDisputesCount = signal<number>(0);
  readonly disputedMatchKeys = signal<Set<number>>(new Set());
  readonly selectedBracketStageKey = signal<number | null>(null);
  readonly selectedGroupStageKey = signal<number | null>(null);
  readonly reloadCounter = signal<number>(0);
  readonly openRulesRequest = signal<{ stageKey: number; seq: number } | null>(null);
  private rulesSeq = 0;

  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly warningsBanner = signal<TournamentWarning[]>([]);

  readonly inscriptionModalOpen = signal<boolean>(false);
  readonly deleteModalOpen = signal<boolean>(false);
  readonly summaryModalOpen = signal<boolean>(false);
  readonly exportingBracket = signal<boolean>(false);
  readonly activeMatch = signal<MatchNode | null>(null);
  readonly flyerMatch = signal<MatchNode | null>(null);
  readonly statsParKey = signal<number | null>(null);

  readonly statusLabels = TOURNAMENT_STATUS_LABELS;
  readonly modalityLabels = MODALITY_LABELS;
  readonly branchLabels = TOURNAMENT_BRANCH_LABELS;
  readonly buildThemeVars = buildTournamentThemeVars;
  readonly resolveLogoUrl = resolveTournamentLogoUrl;

  readonly tourKey = computed(() => Number(this.id()));

  readonly bracketStages = computed(() =>
    this.graph().stages.filter(
      (s) =>
        s.parentStageKey == null &&
        (s.format === 'SINGLE_ELIMINATION' ||
          s.format === 'DOUBLE_ELIMINATION' ||
          s.format === 'CUSTOM'),
    ),
  );

  readonly activeBracketStage = computed<TournamentStageNode | null>(() => {
    const key = this.selectedBracketStageKey();
    return (
      this.bracketStages().find((s) => s.tournamentStageKey === key) ??
      this.bracketStages()[0] ??
      null
    );
  });

  readonly canEditActiveMatch = computed(() => {
    const m = this.activeMatch();
    if (!m) return false;
    const stage = this.graph().stages.find((s) => s.tournamentStageKey === m.stageKey);
    return stage?.controlMode === 'SEMI_MANUAL' || stage?.controlMode === 'MANUAL';
  });

  readonly activeMatchHasProposal = computed(() => {
    const m = this.activeMatch();
    return Boolean(m && this.disputedMatchKeys().has(m.matchKey));
  });

  ngOnInit(): void {
    const tabParam = this.route.snapshot.queryParamMap.get('tab');
    if (tabParam === 'disputes') {
      this.activeTab.set('disputes');
    }
    this.reloadAll();
  }

  reloadAll(): void {
    const key = this.tourKey();
    if (!Number.isInteger(key) || key <= 0) {
      this.errorMessage.set('ID de torneo inválido.');
      this.isLoading.set(false);
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      detail: this.tournamentsService.findOne(key),
      graph: this.tournamentsService.getGraph(key),
    }).subscribe({
      next: ({ detail, graph }) => {
        this.tournament.set(detail);
        this.graph.set(graph);
        this.reloadCounter.update((n) => n + 1);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo cargar el torneo.');
      },
    });

    this.tournamentsService.getTournamentDisputes(key, false).subscribe({
      next: (rows) => {
        this.openDisputesCount.set(rows.length);
        this.disputedMatchKeys.set(new Set(rows.map((r) => r.matchKey)));
      },
      error: () => {},
    });

    if (this.players().length === 0) {
      this.tournamentsService.getPlayers().subscribe({
        next: (rows) => {
          this.players.set(
            (rows ?? []).map((r) => {
              const sortedStatuses = [...(r.playerStatus ?? [])].sort((a, b) => {
                const diff =
                  new Date(b.playerStatusDate ?? 0).getTime() -
                  new Date(a.playerStatusDate ?? 0).getTime();
                return diff !== 0 ? diff : (b.playerStatusKey ?? 0) - (a.playerStatusKey ?? 0);
              });
              return {
                profileKey: r.profileKey,
                firstName: r.firstName,
                firstLastname: r.firstLastname,
                docNumber: r.identityDocument?.docNumber ?? null,
                statusName: sortedStatuses[0]?.status?.statusName ?? 'Al día',
                sex: r.sex ?? null,
                birthday: r.birthday ?? null,
              };
            }),
          );
        },
        error: () => {},
      });
    }
  }

  onInscribed(event: { warnings: TournamentWarning[] }): void {
    this.warningsBanner.set(event.warnings ?? []);
    if ((event.warnings ?? []).length > 0) {
      this.toastService.warning('Inscripción registrada con alerta financiera.');
    } else {
      this.toastService.success('Inscripción registrada correctamente.');
    }
    this.reloadAll();
  }

  removeParticipation(parKey: number): void {
    this.tournamentsService.removeParticipation(this.tourKey(), parKey).subscribe({
      next: () => {
        this.toastService.success('Inscripción retirada correctamente.');
        this.reloadAll();
      },
      error: (err) =>
        this.errorMessage.set(err?.error?.message || 'No se pudo eliminar la inscripción.'),
    });
  }

  onOpenStageTab(stage: TournamentStageNode): void {
    if (stage.format === 'ROUND_ROBIN' || stage.format === 'SWISS') {
      this.selectedGroupStageKey.set(stage.tournamentStageKey);
      this.activeTab.set('groups');
    } else {
      this.selectedBracketStageKey.set(stage.tournamentStageKey);
      this.activeTab.set('bracket');
    }
  }

  onEditGroupRules(stageKey: number): void {
    this.selectedGroupStageKey.set(stageKey);
    this.activeTab.set('groups');
    this.openRulesRequest.set({ stageKey, seq: ++this.rulesSeq });
  }

  onTournamentDeleted(res: DeleteTournamentResponse): void {
    this.deleteModalOpen.set(false);
    this.toastService.success(res.message || 'Torneo eliminado correctamente.');
    void this.router.navigate(['/backoffice/tournaments']);
  }

  onOpenDisputedMatch(matchKey: number): void {
    for (const st of this.graph().stages) {
      const found = (st.matches ?? []).find((m) => m.matchKey === matchKey);
      if (found) {
        this.activeMatch.set(found);
        return;
      }
    }
    this.toastService.error('No se encontró el partido en el grafo del torneo.');
  }

  downloadActiveBracketPdf(): void {
    const stage = this.activeBracketStage();
    if (!stage || this.exportingBracket()) return;
    this.exportingBracket.set(true);
    this.tournamentsService
      .exportBracketPdf(this.tourKey(), stage.tournamentStageKey)
      .pipe(finalize(() => this.exportingBracket.set(false)))
      .subscribe({
        next: (response) => {
          triggerBlobDownload(response, `llave-${this.tourKey()}-${stage.tournamentStageKey}.pdf`);
          this.toastService.success('Llave PDF descargada.');
        },
        error: async (err) => {
          const msg = await extractBlobErrorMessage(
            err,
            'No se pudo exportar la llave a PDF.',
          );
          this.errorMessage.set(msg);
          this.toastService.error(msg);
        },
      });
  }
}
