import { Component, inject, OnInit, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { RouterLink } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { ImgFallbackDirective } from '../../../../shared/ui/directives/img-fallback.directive';
import type { DirectoryPlayerSummary } from '../../../../shared/models/player-portal.model';
import { PlayerPortalService, type SimpleClubOption } from '../../services/player-portal.service';

@Component({
  selector: 'app-portal-directory',
  imports: [
    FormsModule,
    RouterLink,
    AppIcon,
    AppSkeleton,
    EmptyState,
    ErrorState,
    ImgFallbackDirective,
  ],
  templateUrl: './portal-directory.html',
  styleUrl: './portal-directory.css',
})
export class PortalDirectory implements OnInit {
  private readonly portalService = inject(PlayerPortalService);

  readonly players = signal<DirectoryPlayerSummary[]>([]);
  readonly clubs = signal<SimpleClubOption[]>([]);
  readonly isLoading = signal<boolean>(true);
  readonly errorMessage = signal<string | null>(null);

  readonly search = signal<string>('');
  readonly sexFilter = signal<string>('');
  readonly clubFilter = signal<number | null>(null);

  ngOnInit(): void {
    this.loadInitial();
  }

  loadInitial(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    forkJoin({
      players: this.portalService.listDirectory(),
      clubs: this.portalService.listClubs(),
    }).subscribe({
      next: ({ players, clubs }) => {
        this.players.set(players);
        this.clubs.set(clubs);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(err?.error?.message || 'No se pudo cargar el directorio de jugadores.');
      },
    });
  }

  applyFilters(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);
    this.portalService
      .listDirectory({
        search: this.search(),
        sex: this.sexFilter() || undefined,
        clubKey: this.clubFilter(),
      })
      .subscribe({
        next: (players) => {
          this.players.set(players);
          this.isLoading.set(false);
        },
        error: (err) => {
          this.isLoading.set(false);
          this.errorMessage.set(err?.error?.message || 'No se pudo filtrar el directorio.');
        },
      });
  }

  clearFilters(): void {
    this.search.set('');
    this.sexFilter.set('');
    this.clubFilter.set(null);
    this.applyFilters();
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
