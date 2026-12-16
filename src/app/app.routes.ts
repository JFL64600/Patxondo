import { Routes } from '@angular/router';
import type { EventDetail } from './tools/plakondo/event-detail';

export const routes: Routes = [
  {
    path: '',
    pathMatch: 'full',
    loadComponent: () => import('./home/home').then((module) => module.Home),
  },
  {
    path: 'plakondo',
    pathMatch: 'full',
    loadComponent: () => import('./tools/plakondo/plakondo').then((module) => module.Plakondo),
  },
  {
    path: 'plakondo/events/:id',
    canDeactivate: [(component: EventDetail) => component.canLeave()],
    loadComponent: () =>
      import('./tools/plakondo/event-detail').then((module) => module.EventDetail),
  },
  {
    path: 'karaokondo',
    loadComponent: () =>
      import('./tools/karaokondo/karaokondo').then((module) => module.Karaokondo),
  },
  { path: '**', redirectTo: '' },
];
