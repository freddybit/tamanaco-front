import { Routes } from '@angular/router';
import { Login } from '../features/auth/pages/login/login';
import { AuthLayout } from '../shared/ui/layouts/auth-layout/auth-layout';
import { BackofficeLayout } from '../shared/ui/layouts/backoffice-layout/backoffice-layout';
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
    title: 'Mi Perfil',
    loadComponent: () =>
      import('../features/finances/pages/player-self-profile/player-self-profile').then(
        (m) => m.PlayerSelfProfile,
      ),
    canActivate: [playerSelfGuard],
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
