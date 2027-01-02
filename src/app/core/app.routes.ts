import { Routes } from '@angular/router';
import { Login } from '../features/auth/pages/login/login';
import { AuthLayout } from '../shared/ui/layouts/auth-layout/auth-layout';
import { BackofficeLayout } from '../shared/ui/layouts/backoffice-layout/backoffice-layout';
import { PlayerLayout } from '../shared/ui/layouts/player-layout/player-layout';
import { ManagePlayers } from '../features/players/pages/manage-players/manage-players';
import { CreatePlayers } from '../features/players/pages/create-players/create-players';
import { DetailsPlayer } from '../features/players/pages/details-player/details-player';
import { ManageFinances } from '../features/finances/pages/manage-finances/manage-finances';
import { AccountDetails } from '../features/finances/pages/account-details/account-details';
import { ManageProducts } from '../features/finances/pages/manage-products/manage-products';
import { CreateProduct } from '../features/finances/pages/create-product/create-product';
import { ManagePayments } from '../features/finances/pages/manage-payments/manage-payments';
import { ManageCharges } from '../features/finances/pages/manage-charges/manage-charges';
import { ManageAccounts } from '../features/accounts/pages/manage-accounts/manage-accounts';
import { authChildGuard, authGuard } from './guards/auth.guard';
import { guestGuard } from './guards/guest.guard';
import { permissionGuard } from './guards/permission.guard';
import { playerSelfGuard } from './guards/player-self.guard';

export const routes: Routes = [
  { path: '', redirectTo: 'auth/login', pathMatch: 'full' },
  {
    path: 'auth',
    component: AuthLayout,
    children: [
      {
        path: 'login',
        title: 'Iniciar sesión',
        component: Login,
        canActivate: [guestGuard],
      },
    ],
  },
  {
    path: 'legal',
    component: AuthLayout,
    children: [
      { path: '', redirectTo: 'privacidad', pathMatch: 'full' },
      {
        path: 'privacidad',
        title: 'Política de Privacidad',
        loadComponent: () =>
          import('../features/legal/pages/privacy-policy/privacy-policy').then(
            (m) => m.PrivacyPolicy,
          ),
      },
      {
        path: 'terminos',
        title: 'Términos y Condiciones',
        loadComponent: () =>
          import('../features/legal/pages/terms-of-use/terms-of-use').then(
            (m) => m.TermsOfUse,
          ),
      },
    ],
  },
  {
    path: 'my-profile',
    redirectTo: 'portal/my-tournaments',
    pathMatch: 'full',
  },
  {
    path: 'portal',
    component: PlayerLayout,
    canActivate: [playerSelfGuard],
    children: [
      { path: '', redirectTo: 'my-tournaments', pathMatch: 'full' },
      {
        path: 'my-tournaments',
        title: 'Mis Torneos',
        data: { mode: 'my' },
        loadComponent: () =>
          import('../features/player-portal/pages/portal-tournaments/portal-tournaments').then(
            (m) => m.PortalTournaments,
          ),
      },
      {
        path: 'tournaments',
        title: 'Explorar Torneos',
        data: { mode: 'explore' },
        loadComponent: () =>
          import('../features/player-portal/pages/portal-tournaments/portal-tournaments').then(
            (m) => m.PortalTournaments,
          ),
      },
      {
        path: 'tournaments/:tourKey',
        title: 'Detalle de Torneo',
        loadComponent: () =>
          import(
            '../features/player-portal/pages/portal-tournament-detail/portal-tournament-detail'
          ).then((m) => m.PortalTournamentDetail),
      },
      {
        path: 'pending-results',
        title: 'Resultados pendientes',
        loadComponent: () =>
          import(
            '../features/player-portal/pages/portal-pending-results/portal-pending-results'
          ).then((m) => m.PortalPendingResults),
      },
      {
        path: 'players',
        title: 'Directorio de Jugadores',
        loadComponent: () =>
          import('../features/player-portal/pages/portal-directory/portal-directory').then(
            (m) => m.PortalDirectory,
          ),
      },
      {
        path: 'players/:id',
        title: 'Ficha Deportiva',
        loadComponent: () =>
          import(
            '../features/player-portal/pages/portal-player-detail/portal-player-detail'
          ).then((m) => m.PortalPlayerDetail),
      },
      {
        path: 'account',
        title: 'Mi Estado de Cuenta',
        loadComponent: () =>
          import('../features/player-portal/pages/portal-account/portal-account').then(
            (m) => m.PortalAccount,
          ),
      },
      {
        path: 'profile',
        title: 'Mi Perfil y Seguridad',
        loadComponent: () =>
          import('../features/player-portal/pages/portal-profile/portal-profile').then(
            (m) => m.PortalProfile,
          ),
      },
    ],
  },
  {
    path: 'backoffice',
    component: BackofficeLayout,
    canActivate: [authGuard],
    canActivateChild: [authChildGuard],
    children: [
      { path: '', redirectTo: 'players', pathMatch: 'full' },
      // Players routes
      {
        path: 'players',
        title: 'Jugadores',
        component: ManagePlayers,
        canActivate: [permissionGuard],
        data: { permissions: ['players:read'] },
      },
      {
        path: 'players/new',
        title: 'Nuevo Jugador',
        component: CreatePlayers,
        canActivate: [permissionGuard],
        data: { permissions: ['players:create'] },
      },
      {
        path: 'players/:id',
        title: 'Ficha de Jugador',
        component: DetailsPlayer,
        canActivate: [permissionGuard],
        data: { permissions: ['players:read'] },
      },
      {
        path: 'players/:id/edit',
        title: 'Editar Jugador',
        component: CreatePlayers,
        canActivate: [permissionGuard],
        data: { permissions: ['players:update'] },
      },
      // Tournaments routes
      {
        path: 'tournaments',
        title: 'Torneos',
        loadComponent: () =>
          import('../features/tournaments/pages/manage-tournaments/manage-tournaments').then(
            (m) => m.ManageTournaments,
          ),
        canActivate: [permissionGuard],
        data: { permissions: ['tournaments:read'] },
      },
      {
        path: 'tournaments/pending-matches',
        title: 'Partidos pendientes',
        loadComponent: () =>
          import(
            '../features/tournaments/pages/admin-pending-matches/admin-pending-matches'
          ).then((m) => m.AdminPendingMatches),
        canActivate: [permissionGuard],
        data: { permissions: ['tournaments:read'] },
      },
      {
        path: 'tournaments/:id',
        title: 'Detalle de Torneo',
        loadComponent: () =>
          import('../features/tournaments/pages/tournament-workspace/tournament-workspace').then(
            (m) => m.TournamentWorkspace,
          ),
        canActivate: [permissionGuard],
        data: { permissions: ['tournaments:read'] },
      },
      // Finances routes
      {
        path: 'finances',
        title: 'Finanzas',
        component: ManageFinances,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      {
        path: 'finances/accounts/:accountKey',
        title: 'Estado de Cuenta',
        component: AccountDetails,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      {
        path: 'finances/products',
        title: 'Productos',
        component: ManageProducts,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      {
        path: 'finances/products/new',
        title: 'Nuevo Producto',
        component: CreateProduct,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:create'] },
      },
      {
        path: 'finances/products/:id/edit',
        title: 'Editar Producto',
        component: CreateProduct,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:update'] },
      },
      {
        path: 'finances/charges',
        title: 'Cargos',
        component: ManageCharges,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      {
        path: 'finances/payments',
        title: 'Pagos',
        component: ManagePayments,
        canActivate: [permissionGuard],
        data: { permissions: ['payments:read'] },
      },
      // Accounts / RBAC routes (ADMIN only)
      {
        path: 'accounts',
        title: 'Cuentas y Permisos',
        component: ManageAccounts,
        canActivate: [permissionGuard],
        data: { permissions: ['accounts:read'] },
      },
    ],
  },
];
