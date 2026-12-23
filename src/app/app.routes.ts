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
    pathMatch: 'full',
    loadComponent: () =>
      import('./tools/karaokondo/karaoke-events').then((module) => module.KaraokeEvents),
  },
  {
    path: 'karaokondo/events/:id',
    loadComponent: () =>
      import('./tools/karaokondo/karaoke-event-detail').then((module) => module.KaraokeEventDetail),
  },
  { path: '**', redirectTo: '' },
];
