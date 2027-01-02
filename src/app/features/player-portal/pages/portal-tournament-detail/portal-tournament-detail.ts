import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { MatchDetailModal } from '../../../../shared/ui/organisms/match-detail-modal/match-detail-modal';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import type {
  PortalMyMatch,
  PortalTournamentDetail as PortalDetailModel,
} from '../../../../shared/models/player-portal.model';
import { catchError, firstValueFrom, of } from 'rxjs';
import type { PitchItem } from '../../../../shared/models/venue.model';
import { StorageUploadService } from '../../../../shared/services/storage-upload.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { formatPitchVenueLabel, VenueService } from '../../../../shared/services/venue.service';
import {
  buildMatchFlyerData,
  buildMatchFlyerFilename,
  downloadPngBlob,
  renderMatchFlyerToPngBlob,
} from '../../../tournaments/utils/match-flyer-renderer.util';
import { PlayerMatchReportModal } from '../../components/player-match-report-modal/player-match-report-modal';
import { PlayerMatchReviewModal } from '../../components/player-match-review-modal/player-match-review-modal';
import { PlayerPortalService } from '../../services/player-portal.service';
import { BracketTreeSvg } from '../../../tournaments/components/bracket-tree-svg/bracket-tree-svg';
import { ParticipantStatsModal } from '../../../tournaments/components/participant-stats-modal/participant-stats-modal';
import type {
  MatchNode,
  MatchScheduleRespondAction,
  TournamentStageNode,
} from '../../../tournaments/models/tournament.model';
import {
  canPlayerRespondToSchedule,
  formatMatchDate,
  formatMatchTime,
  formatSetSummary,
  getEffectiveScheduleStatus,
  hasPlayerConfirmedSchedule,
  MATCH_STATUS_LABELS,
  MODALITY_LABELS,
  TOURNAMENT_STATUS_LABELS,
} from '../../../tournaments/utils/tournament-labels.util';
import {
  buildTournamentThemeVars,
  DEFAULT_TOURNAMENT_LOGO_URL,
} from '../../../tournaments/utils/tournament-theme.util';

type DetailTab = 'my-matches' | 'groups' | 'global' | 'brackets' | 'inscriptions';

@Component({
  selector: 'app-portal-tournament-detail',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    BracketTreeSvg,
    ParticipantStatsModal,
    MatchDetailModal,
    PlayerMatchReportModal,
    PlayerMatchReviewModal,
    AppIcon,
    AppSkeleton,
    EmptyState,
    ErrorState,
    ImgFallbackDirective,
  ],
  templateUrl: './portal-tournament-detail.html',
  styleUrl: './portal-tournament-detail.css',
})
export class PortalTournamentDetail implements OnInit {
  private readonly portalService = inject(PlayerPortalService);
  private readonly venueService = inject(VenueService);
  private readonly toastService = inject(ToastService);
  private readonly storageUploadService = inject(StorageUploadService);
  private readonly route = inject(ActivatedRoute);

  readonly detail = signal<PortalDetailModel | null>(null);
  readonly pitchMap = signal<Map<number, PitchItem>>(new Map());
  readonly respondingScheduleMatchKey = signal<number | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly activeTab = signal<DetailTab>('groups');
  private hasInitializedTab = false;
  readonly statsParKey = signal<number | null>(null);
  readonly reportingMatch = signal<PortalMyMatch | null>(null);
  readonly reviewingMatch = signal<PortalMyMatch | null>(null);
  readonly downloadingFlyerMatchKey = signal<number | null>(null);
  readonly selectedMatchCtx = signal<{
    match: MatchNode;
    stageName: string;
    groupName: string;
  } | null>(null);

  readonly modalityLabels = MODALITY_LABELS;
  readonly statusLabels = TOURNAMENT_STATUS_LABELS;
  readonly matchStatusLabels = MATCH_STATUS_LABELS;
  readonly formatSetSummary = formatSetSummary;

  readonly bracketStages = computed<TournamentStageNode[]>(() => {
    const stages = this.detail()?.graph.stages ?? [];
    return stages.filter(
      (s) =>
        s.parentStageKey == null &&
        s.format !== 'ROUND_ROBIN' &&
        s.format !== 'SWISS',
    );
  });

  readonly themeVars = computed(() => {
    const t = this.detail()?.tournament;
    return t ? buildTournamentThemeVars(t) : null;
  });

  ngOnInit(): void {
    this.venueService
      .getPitches()
      .pipe(catchError(() => of<PitchItem[]>([])))
      .subscribe((pitches) => {
        this.pitchMap.set(new Map((pitches ?? []).map((p) => [p.pitchKey, p])));
      });
    this.loadDetail();
  }

  loadDetail(): void {
    const tourKey = Number(this.route.snapshot.paramMap.get('tourKey'));
    if (!Number.isInteger(tourKey) || tourKey <= 0) {
      this.errorMessage.set('Identificador de torneo inválido.');
      this.isLoading.set(false);
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.portalService.getPortalTournamentDetail(tourKey).subscribe({
      next: (data) => {
        this.detail.set(data);
        if (!this.hasInitializedTab) {
          this.activeTab.set(data.isEnrolled ? 'my-matches' : 'groups');
          this.hasInitializedTab = true;
        } else if (!data.isEnrolled && this.activeTab() === 'my-matches') {
          this.activeTab.set('groups');
        }
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar el detalle del torneo.',
        );
      },
    });
  }

  stageFormatFor(stageKey: number): string {
    return (
      this.detail()?.graph.stages.find((s) => s.tournamentStageKey === stageKey)?.format ?? ''
    );
  }

  matchesForGroup(groupStageKey: number): MatchNode[] {
    const raw =
      this.detail()?.graph.stages.find((s) => s.tournamentStageKey === groupStageKey)?.matches ?? [];
    return [...raw].sort(
      (a, b) =>
        a.roundNumber - b.roundNumber ||
        a.matchOrder - b.matchOrder ||
        a.matchKey - b.matchKey,
    );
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
    if (m.isBye || m.status === 'BYE') return 'BYE';
    if (m.sets.length > 0) {
      const isSlot1 = m.slots[0]?.participationKey === rowParKey;
      return [...m.sets]
        .sort((a, b) => a.setNumber - b.setNumber)
        .map((s) =>
          isSlot1
            ? `${s.gamesPlayerOne}-${s.gamesPlayerTwo}`
            : `${s.gamesPlayerTwo}-${s.gamesPlayerOne}`,
        )
        .join(' ');
    }
    return m.status === 'WALKOVER' ? 'WO' : m.status === 'RETIRED' ? 'RET' : 'vs';
  }

  matrixOutcomeClass(m: MatchNode | null, rowParKey: number): string {
    if (!m || m.winnerParticipationKey == null) return 'is-pending';
    return m.winnerParticipationKey === rowParKey ? 'is-win' : 'is-loss';
  }

  isSlotWinner(m: MatchNode, slotIndex: 0 | 1): boolean {
    const pk = m.slots[slotIndex]?.participationKey;
    return pk != null && m.winnerParticipationKey === pk;
  }

  openMatchDetail(match: MatchNode, stageName: string, groupName = ''): void {
    this.selectedMatchCtx.set({ match, stageName, groupName });
  }

  closeMatchDetail(): void {
    this.selectedMatchCtx.set(null);
  }

  canDownloadMatchFlyer(m: MatchNode | null | undefined): boolean {
    const d = this.detail();
    if (!m || !d || !d.isEnrolled || d.myParticipationKey == null) return false;
    if (m.isBye || m.status === 'BYE') return false;
    const s1 = m.slots?.[0]?.participationKey;
    const s2 = m.slots?.[1]?.participationKey;
    if (s1 == null || s2 == null) return false;
    return s1 === d.myParticipationKey || s2 === d.myParticipationKey;
  }

  async downloadOwnMatchFlyer(m: MatchNode): Promise<void> {
    const d = this.detail();
    if (!d || !this.canDownloadMatchFlyer(m)) return;
    if (this.downloadingFlyerMatchKey() !== null) return;
    this.downloadingFlyerMatchKey.set(m.matchKey);
    try {
      const data = buildMatchFlyerData(
        m,
        {
          tourName: d.tournament.tourName,
          modality: d.tournament.modality,
          logo: d.tournament.logo,
          logoUrl: d.tournament.logoUrl,
          sponsorImageUrl: d.tournament.sponsorImageUrl,
          primaryColor: d.tournament.primaryColor,
          secondaryColor: d.tournament.secondaryColor,
          tertiaryColor: d.tournament.tertiaryColor,
          categoryName: d.tournament.categoryName,
          participations: d.participations,
        },
        d.graph,
      );
      const { blob, hadImageFallback } = await renderMatchFlyerToPngBlob(
        data,
        async (url) => {
          const key = this.storageUploadService.extractManagedObjectKey(url);
          if (!key) return null;
          return firstValueFrom(this.storageUploadService.getMediaBlob(key)).catch(
            () => null,
          );
        },
      );
      downloadPngBlob(blob, buildMatchFlyerFilename(data.slot1.label, data.slot2.label));
      if (hadImageFallback) {
        this.toastService.info(
          'Flyer descargado. Una foto externa no permitió CORS y se reemplazó por avatar.',
        );
      } else {
        this.toastService.success('Flyer PNG (1080×1920) descargado.');
      }
    } catch {
      this.toastService.error('No se pudo generar el flyer PNG.');
    } finally {
      this.downloadingFlyerMatchKey.set(null);
    }
  }

  resolveMySlot(m: PortalMyMatch, myParKey: number | null): 1 | 2 | null {
    if (m.mySlot === 1 || m.mySlot === 2) return m.mySlot;
    if (myParKey == null) return null;
    if (m.slots?.[0]?.participationKey === myParKey) return 1;
    if (m.slots?.[1]?.participationKey === myParKey) return 2;
    return null;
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
    m: PortalMyMatch,
    myParKey: number | null,
  ): { label: string; kind: 'success' | 'warning' | 'danger' | 'info' } | null {
    const eff = getEffectiveScheduleStatus(m.scheduleStatus, m.scheduledAt);
    if (!eff) return null;
    if (eff === 'CONFIRMED') return { label: 'Horario confirmado', kind: 'success' };
    if (eff === 'DECLINED') return { label: 'Horario rechazado', kind: 'danger' };
    const slot = this.resolveMySlot(m, myParKey);
    if (hasPlayerConfirmedSchedule(m, slot)) {
      return { label: 'Confirmaste · Esperando rival', kind: 'info' };
    }
    return { label: 'Pendiente de confirmación', kind: 'warning' };
  }

  canRespondSchedule(m: PortalMyMatch, myParKey: number | null): boolean {
    const slot = this.resolveMySlot(m, myParKey);
    return canPlayerRespondToSchedule(m, slot);
  }

  respondSchedule(m: PortalMyMatch, action: MatchScheduleRespondAction): void {
    const tourKey = this.detail()?.tournament.tourKey;
    if (!tourKey || this.respondingScheduleMatchKey() !== null) return;
    this.respondingScheduleMatchKey.set(m.matchKey);
    this.portalService.respondMatchSchedule(tourKey, m.matchKey, action).subscribe({
      next: () => {
        this.respondingScheduleMatchKey.set(null);
        this.toastService.success(
          action === 'CONFIRM'
            ? 'Horario confirmado.'
            : 'Indicaste que no confirmas este horario.',
        );
        this.loadDetail();
      },
      error: (err) => {
        this.respondingScheduleMatchKey.set(null);
        this.toastService.error(
          err?.error?.message || 'No se pudo registrar tu respuesta al horario.',
        );
      },
    });
  }

  cancelMyProposal(m: PortalMyMatch): void {
    const tourKey = this.detail()?.tournament.tourKey;
    if (!tourKey) return;
    if (typeof window !== 'undefined' && !window.confirm('¿Cancelar esta propuesta pendiente?')) {
      return;
    }
    this.portalService.cancelMatchProposal(tourKey, m.matchKey).subscribe({
      next: () => {
        this.toastService.info('Propuesta cancelada.');
        this.loadDetail();
      },
      error: (err) => {
        this.toastService.error(err?.error?.message || 'No se pudo cancelar la propuesta.');
      },
    });
  }

  logoSrc(): string {
    const t = this.detail()?.tournament;
    return t?.logoUrl || t?.logo || DEFAULT_TOURNAMENT_LOGO_URL;
  }

  backLink(): string {
    return this.detail()?.isEnrolled ? '/portal/my-tournaments' : '/portal/tournaments';
  }
}
