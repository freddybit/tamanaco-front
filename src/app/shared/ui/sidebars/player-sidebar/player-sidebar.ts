import { Component, computed, DestroyRef, ElementRef, inject, OnInit, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../../../features/auth/services/auth.service';
import { PlayerPortalService } from '../../../../features/player-portal/services/player-portal.service';
import { AppIcon } from '../../atoms/app-icon/app-icon';

@Component({
  selector: 'player-sidebar',
  imports: [RouterLink, RouterLinkActive, AppIcon],
  templateUrl: './player-sidebar.html',
  styleUrl: './player-sidebar.css',
})
export class PlayerSidebar implements OnInit {
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly authService = inject(AuthService);
  private readonly portalService = inject(PlayerPortalService);

  readonly mobileMenuOpen = signal(false);
  readonly pendingCount = this.portalService.pendingActionableCount;

  readonly myProfileViewRoute = computed<string | (string | number)[]>(() => {
    const pk = this.authService.currentUser()?.playerKey;
    return pk ? ['/portal/players', pk] : '/portal/profile';
  });

  constructor() {
    this.router.events
      .pipe(
        filter((e): e is NavigationEnd => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.closeMobileMenu());

    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape' && this.mobileMenuOpen()) {
        this.closeMobileMenu();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('keydown', onKeyDown);
      this.destroyRef.onDestroy(() => document.removeEventListener('keydown', onKeyDown));
    }
  }

  ngOnInit(): void {
    if (this.authService.hasPermission?.('matches:report_self')) {
      this.portalService.refreshPendingCount();
    }
  }

  toggleSideBar(sidebar: HTMLElement, btnrow: HTMLElement): void {
    sidebar.classList.toggle('close');
    btnrow.classList.toggle('rotate');
  }

  toggleMobileMenu(): void {
    this.mobileMenuOpen.update((open) => !open);
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
  }

  onLogout(): void {
    this.closeMobileMenu();
    this.authService.logout();
  }
}
