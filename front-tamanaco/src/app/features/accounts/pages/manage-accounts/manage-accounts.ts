import { DatePipe } from '@angular/common';
import { Component, computed, inject, OnInit, signal } from '@angular/core';
import { Router } from '@angular/router';
import { forkJoin } from 'rxjs';
import { AuthService } from '../../../auth/services/auth.service';
import { ToastService } from '../../../../shared/services/toast.service';
import { AppIcon } from '../../../../shared/ui/atoms/app-icon/app-icon';
import { AppSkeleton } from '../../../../shared/ui/atoms/app-skeleton/app-skeleton';
import { EmptyState } from '../../../../shared/ui/molecules/empty-state/empty-state';
import { ErrorState } from '../../../../shared/ui/molecules/error-state/error-state';
import { AccountsService } from '../../services/accounts.service';
import {
  AccountActionModal,
  type AccountModalSavedEvent,
  type AccountModalState,
} from '../../components/account-action-modal/account-action-modal';
import type {
  AccountProfile,
  RoleWithPermissions,
  UnlinkedPlayer,
} from '../../../../shared/models/account.model';

type ActiveTab = 'profiles' | 'unlinked';
type AccountTypeFilter = 'ALL' | 'INTERNAL' | 'PLAYER';
type RoleFilter = 'ALL' | 'ADMIN' | 'STAFF' | 'PLAYER';

@Component({
  selector: 'app-manage-accounts',
  imports: [DatePipe, AccountActionModal, AppIcon, AppSkeleton, EmptyState, ErrorState],
  templateUrl: './manage-accounts.html',
  styleUrl: './manage-accounts.css',
})
export class ManageAccounts implements OnInit {
  private readonly accountsService = inject(AccountsService);
  private readonly toastService = inject(ToastService);
  private readonly router = inject(Router);
  readonly authService = inject(AuthService);

  readonly profiles = signal<AccountProfile[]>([]);
  readonly roles = signal<RoleWithPermissions[]>([]);
  readonly unlinkedPlayers = signal<UnlinkedPlayer[]>([]);

  readonly activeTab = signal<ActiveTab>('profiles');
  readonly searchQuery = signal('');
  readonly typeFilter = signal<AccountTypeFilter>('ALL');
  readonly roleFilter = signal<RoleFilter>('ALL');
  readonly showRolesMatrix = signal(false);

  readonly isLoading = signal(true);
  readonly errorMessage = signal<string | null>(null);
  readonly successMessage = signal<string | null>(null);
  readonly modalState = signal<AccountModalState | null>(null);

  readonly currentProfileKey = computed(
    () => this.authService.currentUser()?.profileKey ?? null,
  );
  readonly canManage = computed(() =>
    this.authService.hasPermission('accounts:manage'),
  );

  readonly adminCount = computed(
    () => this.profiles().filter((p) => p.roles.includes('ADMIN')).length,
  );
  readonly staffCount = computed(
    () =>
      this.profiles().filter(
        (p) => p.roles.includes('STAFF') && !p.roles.includes('ADMIN'),
      ).length,
  );
  readonly linkedPlayersCount = computed(
    () => this.profiles().filter((p) => p.playerKey != null).length,
  );

  readonly filteredProfiles = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    const type = this.typeFilter();
    const role = this.roleFilter();

    return this.profiles().filter((profile) => {
      if (type === 'INTERNAL' && profile.playerKey != null) return false;
      if (type === 'PLAYER' && profile.playerKey == null) return false;
      if (role !== 'ALL' && !profile.roles.includes(role)) return false;

      if (!q) return true;
      return (
        profile.displayName.toLowerCase().includes(q) ||
        profile.email.toLowerCase().includes(q) ||
        profile.roles.some((r) => r.toLowerCase().includes(q))
      );
    });
  });

  readonly filteredUnlinkedPlayers = computed(() => {
    const q = this.searchQuery().trim().toLowerCase();
    if (!q) return this.unlinkedPlayers();

    return this.unlinkedPlayers().filter((player) => {
      const doc = player.identityDocument?.docNumber?.toLowerCase() ?? '';
      const emailsMatch = player.emails.some((e) =>
        e.address.toLowerCase().includes(q),
      );
      return (
        player.fullName.toLowerCase().includes(q) ||
        doc.includes(q) ||
        emailsMatch
      );
    });
  });

  ngOnInit(): void {
    this.loadData();
  }

  loadData(): void {
    this.isLoading.set(true);
    this.errorMessage.set(null);

    forkJoin({
      profiles: this.accountsService.getProfiles(),
      roles: this.accountsService.getRoles(),
      unlinkedPlayers: this.accountsService.getUnlinkedPlayers(),
    }).subscribe({
      next: ({ profiles, roles, unlinkedPlayers }) => {
        this.profiles.set(profiles);
        this.roles.set(roles);
        this.unlinkedPlayers.set(unlinkedPlayers);
        this.isLoading.set(false);
      },
      error: (err) => {
        this.isLoading.set(false);
        this.errorMessage.set(
          err?.error?.message || 'No se pudo cargar la información de cuentas.',
        );
      },
    });
  }

  setTab(tab: ActiveTab): void {
    this.activeTab.set(tab);
  }

  onSearchInput(event: Event): void {
    this.searchQuery.set((event.target as HTMLInputElement).value);
  }

  setTypeFilter(filter: AccountTypeFilter): void {
    this.typeFilter.set(filter);
  }

  setRoleFilter(filter: RoleFilter): void {
    this.roleFilter.set(filter);
  }

  toggleRolesMatrix(): void {
    this.showRolesMatrix.update((v) => !v);
  }

  dismissSuccess(): void {
    this.successMessage.set(null);
  }

  isSelf(profile: AccountProfile): boolean {
    const current = this.currentProfileKey();
    return current !== null && profile.profileKey === current;
  }

  isLastAdmin(profile: AccountProfile): boolean {
    return profile.roles.includes('ADMIN') && this.adminCount() <= 1;
  }

  roleBadgeClass(role: string): string {
    if (role === 'ADMIN') return 'role-badge role-admin';
    if (role === 'STAFF') return 'role-badge role-staff';
    return 'role-badge role-player';
  }

  openCreateStaffModal(): void {
    this.modalState.set({ mode: 'create-staff' });
  }

  openActivatePlayerModal(player: UnlinkedPlayer): void {
    this.modalState.set({ mode: 'activate-player', player });
  }

  openEditRolesModal(profile: AccountProfile): void {
    this.modalState.set({ mode: 'edit-roles', profile });
  }

  openEditEmailModal(profile: AccountProfile): void {
    this.modalState.set({ mode: 'edit-email', profile });
  }

  openResetPasswordModal(profile: AccountProfile): void {
    this.modalState.set({ mode: 'reset-password', profile });
  }

  openDeleteModal(profile: AccountProfile): void {
    this.modalState.set({ mode: 'delete-account', profile });
  }

  closeModal(): void {
    this.modalState.set(null);
  }

  resetFilters(): void {
    this.searchQuery.set('');
    this.typeFilter.set('ALL');
    this.roleFilter.set('ALL');
  }

  onModalSaved(event: AccountModalSavedEvent): void {
    this.modalState.set(null);
    this.successMessage.set(event.message);
    this.toastService.success(event.message);

    if (event.selfAffected && event.mode === 'delete-account') {
      this.authService.logout();
      return;
    }

    if (
      event.selfAffected &&
      (event.mode === 'edit-roles' || event.mode === 'edit-email')
    ) {
      this.authService.refreshSession().subscribe((user) => {
        if (!user) {
          void this.router.navigate(['/auth/login']);
          return;
        }
        if (!this.authService.hasPermission('accounts:read')) {
          if (this.authService.hasPermission('players:read')) {
            void this.router.navigate(['/backoffice/players']);
          } else if (this.authService.canAccessSelfProfile()) {
            void this.router.navigate(['/my-profile']);
          } else {
            void this.router.navigate(['/auth/login']);
          }
          return;
        }
        this.loadData();
      });
      return;
    }

    this.loadData();
  }
}
