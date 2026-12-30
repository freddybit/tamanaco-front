import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import type { PortalTournamentSummary } from '../../../../shared/models/player-portal.model';
import { PlayerPortalService } from '../../services/player-portal.service';
import {
  MODALITY_LABELS,
  TOURNAMENT_STATUS_LABELS,
} from '../../../tournaments/utils/tournament-labels.util';
import {
  buildTournamentThemeVars,
  DEFAULT_TOURNAMENT_LOGO_URL,
} from '../../../tournaments/utils/tournament-theme.util';

@Component({
  selector: 'app-portal-tournaments',
  imports: [
    DatePipe,
    FormsModule,
    RouterLink,
    AppIcon,
    AppSkeleton,
    EmptyState,
    ErrorState,
    ImgFallbackDirective,
  ],
  templateUrl: './portal-tournaments.html',
  styleUrl: './portal-tournaments.css',
})
export class PortalTournaments implements OnInit {
  private readonly portalService = inject(PlayerPortalService);
  private readonly route = inject(ActivatedRoute);

  readonly mode = signal<'my' | 'explore'>('my');
  readonly tournaments = signal<PortalTournamentSummary[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly search = signal<string>('');
  readonly statusFilter = signal<string>('');
  readonly modalityFilter = signal<string>('');

  readonly modalityLabels = MODALITY_LABELS;
  readonly statusLabels = TOURNAMENT_STATUS_LABELS;

  readonly pageTitle = computed(() =>
    this.mode() === 'my' ? 'Mis Torneos' : 'Explorar Torneos',
  );

  readonly pageSubtitle = computed(() =>
    this.mode() === 'my'
      ? 'Torneos en los que participas actualmente o has participado.'
      : 'Otros torneos de Tamanaco Asociación Deportiva en los que no participas.',
  );

  readonly filteredTournaments = computed(() => {
    const q = this.search().trim().toLowerCase();
    const st = this.statusFilter();
    const mod = this.modalityFilter();
    return this.tournaments().filter((t) => {
      if (st && t.status !== st) return false;
      if (mod && t.modality !== mod) return false;
      if (q) {
        const hay = `${t.tourName} ${t.categoryName ?? ''} ${t.tourDescription ?? ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  });

  ngOnInit(): void {
    const dataMode = this.route.snapshot.data['mode'];
    this.mode.set(dataMode === 'explore' ? 'explore' : 'my');
    this.loadTournaments();
  }

  loadTournaments(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    const req$ =
      this.mode() === 'my'
        ? this.portalService.getMyTournaments()
        : this.portalService.getExploreTournaments();

    req$.subscribe({
      next: (list) => {
        this.tournaments.set(list);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudieron cargar los torneos.');
      },
    });
  }

  themeVars(t: PortalTournamentSummary) {
    return buildTournamentThemeVars(t);
  }

  logoSrc(t: PortalTournamentSummary): string {
    return t.logoUrl || t.logo || DEFAULT_TOURNAMENT_LOGO_URL;
  }

  clearFilters(): void {
    this.search.set('');
    this.statusFilter.set('');
    this.modalityFilter.set('');
  }
}
