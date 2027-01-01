import { CurrencyPipe, DatePipe } from '@angular/common';
import { Component, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { Player } from '../../../../shared/models/player.model';
import type { PlayerMatchHistoryResponse } from '../../../../shared/models/player-portal.model';
import { PlayersService } from '../../services/players.service';
import { AuthService } from '../../../auth/services/auth.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { PlayerMatchHistory } from '../../../../shared/ui/organisms/player-match-history/player-match-history';

@Component({
  selector: 'app-details-player',
  standalone: true,
  imports: [RouterLink, CurrencyPipe, DatePipe, AppIcon, AppSkeleton, ErrorState, PlayerMatchHistory],
  templateUrl: './details-player.html',
  styleUrl: './details-player.css',
})
export class DetailsPlayer {
  private readonly playerService = inject(PlayersService);
  readonly authService = inject(AuthService);

  readonly id = input.required<string>();
  readonly player = signal<Player | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);
  readonly primaryPhotoFailed = signal<boolean>(false);
  readonly secondaryPhotoFailed = signal<boolean>(false);

  readonly matchHistory = signal<PlayerMatchHistoryResponse | null>(null);
  readonly isLoadingMatches = signal<boolean>(false);
  readonly matchesError = signal<string | null>(null);

  constructor() {
    effect(() => {
      // React to route param changes when navigating via opponent/partner links
      void this.id();
      this.loadPlayer();
    });
  }

  readonly fullName = computed(() => {
    const p = this.player();
    if (!p) return '';
    return [p.firstName, p.secondName, p.firstLastname, p.secondLastname]
      .filter(Boolean)
      .join(' ');
  });

  readonly initials = computed(() => {
    const p = this.player();
    if (!p) return '';
    return `${p.firstName?.[0] ?? ''}${p.firstLastname?.[0] ?? ''}`.toUpperCase() || 'TJ';
  });

  readonly sexLabel = computed(() => {
    const raw = (this.player()?.sex ?? '').trim().toUpperCase();
    if (raw === 'M' || raw === 'MASCULINO') return 'Masculino';
    if (raw === 'F' || raw === 'FEMENINO') return 'Femenino';
    return this.player()?.sex || 'No registrado';
  });

  readonly locationLabel = computed(() => {
    const place = this.player()?.place;
    if (!place) return '';
    return [place.name, place.place?.name, place.place?.place?.name]
      .filter(Boolean)
      .join(', ');
  });

  readonly winRate = computed(() => {
    const st = this.player()?.stats;
    if (!st || !st.matchesPlayed) return 0;
    return Math.round((st.matchesWon / st.matchesPlayed) * 100);
  });

  readonly latestStatus = computed(() => {
    const list = this.player()?.playerStatus ?? [];
    if (list.length === 0) return null;
    const sorted = [...list].sort(
      (a, b) => new Date(b.playerStatusDate).getTime() - new Date(a.playerStatusDate).getTime(),
    );
    return sorted[0]?.status?.statusName ?? null;
  });

  loadPlayer(): void {
    const playerId = Number(this.id());
    if (!Number.isInteger(playerId) || playerId <= 0) {
      this.player.set(null);
      this.matchHistory.set(null);
      this.isLoading.set(false);
      this.errorMessage.set('El identificador del jugador no es válido.');
      return;
    }

    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.primaryPhotoFailed.set(false);
    this.secondaryPhotoFailed.set(false);

    this.playerService.findById(playerId).subscribe({
      next: (data) => {
        this.player.set(data);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Error al cargar detalle del jugador:', err);
        this.isLoading.set(false);
        if (err?.status === 404) {
          this.errorMessage.set(`No se encontró el jugador con ID #${playerId}.`);
        } else {
          this.errorMessage.set(
            err?.error?.message || 'Error al cargar los detalles del jugador.',
          );
        }
      },
    });
    this.loadMatches(playerId);
  }

  loadMatches(playerId: number): void {
    this.isLoadingMatches.set(true);
    this.matchesError.set(null);
    this.playerService.getPlayerMatches(playerId).subscribe({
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
}
