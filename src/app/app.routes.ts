import { Routes } from '@angular/router';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'movimientos' },
  {
    path: 'movimientos',
    loadComponent: () => import('./features/movements/presentation/movements-page')
      .then((module) => module.MovementsPage),
  },
  {
    path: 'ingreso',
    loadComponent: () => import('./core/session-expired').then((module) => module.SessionExpired),
  },
];
