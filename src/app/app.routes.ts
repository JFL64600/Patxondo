import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./home/home').then((module) => module.Home),
  },
  {
    path: 'plakondo',
    loadComponent: () => import('./tools/plakondo/plakondo').then((module) => module.Plakondo),
  },
  { path: '**', redirectTo: '' },
];
