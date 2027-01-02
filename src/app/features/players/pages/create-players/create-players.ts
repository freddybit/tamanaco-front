import { Component, computed, inject, input, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import {
  PlayerCreateForm,
  PlayerFormServerErrors,
} from '../../components/player-create-form/player-create-form';
import { PlayersService } from '../../services/players.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { CreatePlayerPayload, Player } from '../../../../shared/models/player.model';

@Component({
  selector: 'app-create-players',
  standalone: true,
  imports: [PlayerCreateForm, AppIcon, AppSkeleton, ErrorState],
  templateUrl: './create-players.html',
  styleUrl: './create-players.css',
})
export class CreatePlayers implements OnInit {
  private readonly router = inject(Router);
  private readonly playersService = inject(PlayersService);
  private readonly toastService = inject(ToastService);

  readonly id = input<string>();
  readonly isEditMode = computed(() => Boolean(this.id()));
  readonly editingPlayer = signal<Player | null>(null);
  readonly isLoading = signal<boolean>(false);
  readonly isSaving = signal<boolean>(false);
  readonly errorMessage = signal<string | null>(null);
  readonly serverFieldErrors = signal<PlayerFormServerErrors | null>(null);

  ngOnInit(): void {
    const rawId = this.id();
    if (!rawId) return;

    const playerId = Number(rawId);
    if (!Number.isInteger(playerId) || playerId <= 0) {
      this.errorMessage.set('El identificador del jugador no es válido.');
      return;
    }

    this.isLoading.set(true);
    this.playersService.findById(playerId).subscribe({
      next: (player) => {
        this.editingPlayer.set(player);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || `No se pudo cargar el jugador #${playerId} para edición.`,
        );
      },
    });
  }

  handlePlayerSubmit(payload: CreatePlayerPayload): void {
    this.isSaving.set(true);
    this.errorMessage.set(null);
    this.serverFieldErrors.set(null);

    const body: CreatePlayerPayload = {
      ...payload,
      tennisCategoriesKeys: payload.tennisCategoriesKeys ?? [],
      tennisCategories: payload.tennisCategories ?? [],
      clubsKeys: payload.clubsKeys
        ? payload.clubsKeys.filter((id): id is number => id !== null)
        : [],
    };

    const rawId = this.id();
    const request$ = rawId
      ? this.playersService.update(Number(rawId), body)
      : this.playersService.create(body);

    request$.subscribe({
      next: () => {
        this.isSaving.set(false);
        this.toastService.success(
          rawId ? 'Jugador actualizado correctamente.' : 'Jugador registrado correctamente.',
        );
        this.router.navigate(['/backoffice/players']);
      },
      error: (err) => {
        this.isSaving.set(false);
        const msg = err?.error?.message;
        const resolvedMsg = Array.isArray(msg)
          ? msg.join(' · ')
          : msg || 'Error al guardar el jugador en la base de datos.';
        this.errorMessage.set(resolvedMsg);

        if (err?.status === 409) {
          const lower = resolvedMsg.toLowerCase();
          if (
            lower.includes('documento') ||
            lower.includes('cédula') ||
            lower.includes('cedula') ||
            lower.includes('identidad')
          ) {
            this.serverFieldErrors.set({ docNumber: resolvedMsg });
          } else if (
            lower.includes('teléfono') ||
            lower.includes('telefono') ||
            lower.includes('phone')
          ) {
            this.serverFieldErrors.set({ phone: resolvedMsg });
          } else if (lower.includes('correo') || lower.includes('email')) {
            this.serverFieldErrors.set({ email: resolvedMsg });
          }
        }
      },
    });
  }

  handleCancel(): void {
    this.router.navigate(['/backoffice/players']);
  }
}
