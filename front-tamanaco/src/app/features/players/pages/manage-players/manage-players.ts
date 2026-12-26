import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { PlayersTable } from '../../components/players-table/players-table';
import { PlayersService } from '../../services/players.service';
import { AuthService } from '../../../auth/services/auth.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { Player, PlayerTable } from '../../../../shared/models/player.model';

@Component({
  selector: 'app-manage-players',
  standalone: true,
  imports: [PlayersTable, RouterLink, AppIcon, AppSkeleton, ErrorState],
  templateUrl: './manage-players.html',
  styleUrl: './manage-players.css',
})
export class ManagePlayers implements OnInit {
  private readonly playersService = inject(PlayersService);
  private readonly toastService = inject(ToastService);
  readonly authService = inject(AuthService);

  readonly players = signal<Player[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly playersCount = computed(() => this.players().length);
  readonly maleCount = computed(() =>
    this.players().filter((p) => {
      const normalized = (p.sex ?? '').trim().toUpperCase();
      return normalized === 'M' || normalized === 'MASCULINO';
    }).length,
  );
  readonly femaleCount = computed(() =>
    this.players().filter((p) => {
      const normalized = (p.sex ?? '').trim().toUpperCase();
      return normalized === 'F' || normalized === 'FEMENINO';
    }).length,
  );

  ngOnInit(): void {
    this.fetchPlayers();
  }

  fetchPlayers(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.playersService.findAllWithRelations().subscribe({
      next: (players) => {
        this.players.set(players);
        this.isLoading.set(false);
      },
      error: (err) => {
        console.error('Error fetching players:', err);
        this.errorMessage.set(
          err?.error?.message || 'No se pudieron cargar los jugadores. Intenta nuevamente.',
        );
        this.isLoading.set(false);
      },
    });
  }

  handleDeletePlayer(player: PlayerTable): void {
    const fullName = `${player.firstName} ${player.firstLastname}`.trim();
    if (typeof window !== 'undefined' && !window.confirm(`¿Seguro que deseas eliminar a ${fullName}?`)) {
      return;
    }

    this.errorMessage.set(null);
    this.playersService.delete(player.profileKey).subscribe({
      next: () => {
        this.players.update((list) => list.filter((p) => p.profileKey !== player.profileKey));
        this.toastService.success(`Jugador ${fullName} eliminado correctamente.`);
      },
      error: (err) => {
        console.error('Error eliminando jugador:', err);
        const msg = err?.error?.message || `No se pudo eliminar al jugador ${fullName}.`;
        this.errorMessage.set(msg);
        this.toastService.error(msg);
      },
    });
  }
}
