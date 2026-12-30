import { DatePipe, DecimalPipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import type { PortalTournamentDetail as PortalDetailModel } from '../../../../shared/models/player-portal.model';
import { PlayerPortalService } from '../../services/player-portal.service';
import { BracketTreeSvg } from '../../../tournaments/components/bracket-tree-svg/bracket-tree-svg';
import { ParticipantStatsModal } from '../../../tournaments/components/participant-stats-modal/participant-stats-modal';
import type { TournamentStageNode } from '../../../tournaments/models/tournament.model';
import {
  formatSetSummary,
  MATCH_STATUS_LABELS,
  MODALITY_LABELS,
  TOURNAMENT_STATUS_LABELS,
} from '../../../tournaments/utils/tournament-labels.util';
import {
  buildTournamentThemeVars,
  DEFAULT_TOURNAMENT_LOGO_URL,
} from '../../../tournaments/utils/tournament-theme.util';

type DetailTab = 'inscriptions' | 'groups' | 'global' | 'brackets' | 'my-matches';

@Component({
  selector: 'app-portal-tournament-detail',
  imports: [
    DatePipe,
    DecimalPipe,
    RouterLink,
    BracketTreeSvg,
    ParticipantStatsModal,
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
  private readonly route = inject(ActivatedRoute);

  readonly detail = signal<PortalDetailModel | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly activeTab = signal<DetailTab>('inscriptions');
  readonly statsParKey = signal<number | null>(null);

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

  logoSrc(): string {
    const t = this.detail()?.tournament;
    return t?.logoUrl || t?.logo || DEFAULT_TOURNAMENT_LOGO_URL;
  }

  backLink(): string {
    return this.detail()?.isEnrolled ? '/portal/my-tournaments' : '/portal/tournaments';
  }
}
