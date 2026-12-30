import { Component, inject, OnInit, signal } from '@angular/core';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import type { DirectoryPlayerDetail } from '../../../../shared/models/player-portal.model';
import { PlayerPortalService } from '../../services/player-portal.service';

@Component({
  selector: 'app-portal-player-detail',
  imports: [RouterLink, AppIcon, AppSkeleton, ErrorState, ImgFallbackDirective],
  templateUrl: './portal-player-detail.html',
  styleUrl: './portal-player-detail.css',
})
export class PortalPlayerDetail implements OnInit {
  private readonly portalService = inject(PlayerPortalService);
  private readonly route = inject(ActivatedRoute);

  readonly player = signal<DirectoryPlayerDetail | null>(null);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  ngOnInit(): void {
    this.loadPlayer();
  }

  loadPlayer(): void {
    const id = Number(this.route.snapshot.paramMap.get('id'));
    if (!Number.isInteger(id) || id <= 0) {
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
