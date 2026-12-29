import { Component, DestroyRef, ElementRef, HostListener, inject, Renderer2, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink, RouterLinkActive } from '@angular/router';
import { filter } from 'rxjs';
import { AuthService } from '../../../../features/auth/services/auth.service';
import { AppIcon } from '../../atoms/app-icon/app-icon';

@Component({
  selector: 'backoffice-sidebar',
  imports: [RouterLink, RouterLinkActive, AppIcon],
  templateUrl: './backoffice-sidebar.html',
  styleUrl: './backoffice-sidebar.css',
})
export class BackofficeSidebar {
  private readonly renderer = inject(Renderer2);
  private readonly elementRef = inject(ElementRef<HTMLElement>);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  readonly authService = inject(AuthService);
  readonly mobileMenuOpen = signal(false);

  constructor() {
    this.router.events
      .pipe(
        filter((e) => e instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef),
      )
      .subscribe(() => this.closeMobileMenu());
  }

  @HostListener('document:click', ['$event'])
  onDocumentClick(event: MouseEvent): void {
    const target = event.target as Node | null;
    if (target && !this.elementRef.nativeElement.contains(target)) {
      this.closeAllSubMenus();
    }
  }

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    this.closeMobileMenu();
  }

  toggleMobileMenu(): void {
    if (this.mobileMenuOpen()) {
      this.closeMobileMenu();
    } else {
      this.mobileMenuOpen.set(true);
    }
  }

  closeMobileMenu(): void {
    this.mobileMenuOpen.set(false);
    this.closeAllSubMenus();
  }

  private closeAllSubMenus(): void {
    const root = this.elementRef.nativeElement as HTMLElement;
    Array.from(root.getElementsByClassName('show')).forEach((ul) => {
      this.renderer.removeClass(ul, 'show');
      if (ul.previousElementSibling) {
        this.renderer.removeClass(ul.previousElementSibling, 'rotate');
      }
    });
  }

  onLogout(): void {
    this.closeMobileMenu();
    this.authService.logout();
  }

  toggleSubMenu(sidebar: HTMLElement, submenu: HTMLElement, btn: HTMLElement): void {
    if (!submenu || !btn) return;

    if (submenu.classList.contains('show')) {
      this.renderer.removeClass(submenu, 'show');
      this.renderer.removeClass(btn, 'rotate');
    } else {
      Array.from(sidebar.getElementsByClassName('show')).forEach((ul) => {
        if (ul !== submenu) {
          this.renderer.removeClass(ul, 'show');
          if (ul.previousElementSibling) {
            this.renderer.removeClass(ul.previousElementSibling, 'rotate');
          }
        }
      });
      this.renderer.addClass(submenu, 'show');
      this.renderer.addClass(btn, 'rotate');
    }

    const isDesktop = typeof window === 'undefined' || window.innerWidth > 768;
    if (isDesktop && sidebar.classList.contains('close')) {
      this.renderer.removeClass(sidebar, 'close');
      this.renderer.addClass(btn, 'rotate');
    }
  }

  toggleSideBar(sidebar: HTMLElement, btn: HTMLElement): void {
    if (!sidebar) return;

    if (sidebar.classList.contains('close')) {
      this.renderer.removeClass(sidebar, 'close');
      this.renderer.removeClass(btn, 'rotate');
    } else {
      this.renderer.addClass(sidebar, 'close');
      this.renderer.addClass(btn, 'rotate');
      this.closeAllSubMenus();
    }
  }
}
