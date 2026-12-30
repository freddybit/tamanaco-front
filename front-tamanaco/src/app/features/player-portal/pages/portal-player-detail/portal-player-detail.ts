import { Component, computed, DestroyRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AuthService } from '../../../auth/services/auth.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { PlayerMatchHistory } from '../../../../shared/ui/organisms/player-match-history/player-match-history';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import type {
  DirectoryPlayerDetail,
  PlayerMatchHistoryResponse,
} from '../../../../shared/models/player-portal.model';
import { PlayerPortalService } from '../../services/player-portal.service';

@Component({
  selector: 'app-portal-player-detail',
  imports: [RouterLink, AppIcon, AppSkeleton, ErrorState, ImgFallbackDirective, PlayerMatchHistory],
  templateUrl: './portal-player-detail.html',
  styleUrl: './portal-player-detail.css',
})
export class PortalPlayerDetail implements OnInit {
  private readonly portalService = inject(PlayerPortalService);
  private readonly authService = inject(AuthService);
  private readonly route = inject(ActivatedRoute);
  private readonly destroyRef = inject(DestroyRef);

  readonly player = signal<DirectoryPlayerDetail | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly isOwnProfile = computed(() => {
    const pk = this.player()?.profileKey;
    const myPk = this.authService.currentUser()?.playerKey;
    return pk != null && myPk != null && pk === myPk;
  });

  readonly winRate = computed(() => {
    const st = this.player()?.stats;
    if (!st || !st.matchesPlayed) return 0;
    return Math.round((st.matchesWon / st.matchesPlayed) * 100);
  });

  readonly matchHistory = signal<PlayerMatchHistoryResponse | null>(null);
  readonly isLoadingMatches = signal<boolean>(false);
  readonly matchesError = signal<string | null>(null);

  ngOnInit(): void {
    this.route.paramMap.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
      this.loadPlayer();
    });
  }

  loadPlayer(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
      this.player.set(null);
      this.matchHistory.set(null);
      this.errorMessage.set('Identificador de jugador inválido.');
      this.isLoading.set(false);
      return;
    }
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.portalService.getDirectoryPlayer(id).subscribe({
      next: (data) => {
        this.player.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar la ficha deportiva del jugador.',
        );
      },
    });
    this.loadMatches(id);
  }

  loadMatches(id: number): void {
    this.isLoadingMatches.set(true);
    this.matchesError.set(null);
    this.portalService.getDirectoryPlayerMatches(id).subscribe({
      next: (data) => {
        this.matchHistory.set(data);
        this.isLoadingMatches.set(false);
      },
      error: (err) => {
        this.isLoadingMatches.set(false);
        this.matchesError.set(
          err?.error?.message || 'No se pudo cargar el historial de partidos.',
        );
      },
    });
  }

  getInitials(name: string): string {
    return (name || 'J')
      .trim()
      .split(/\s+/)
      .slice(0, 2)
      .map((w) => w[0]?.toUpperCase() ?? '')
      .join('');
  }
}
