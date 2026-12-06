import { inject, type Provider } from '@angular/core';
import { getApps, initializeApp, type FirebaseApp } from 'firebase/app';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { TOURNAMENT_EVENTS_REPOSITORY } from '../../tools/plakondo/core/data/tournament-events.repository';
import { FirebaseTournamentEventsRepository } from '../../tools/plakondo/core/data/firebase-tournament-events.repository';
import { firebaseConfig, firestoreDatabaseId } from './firebase.config';
import { FIREBASE_APP, FIRESTORE } from './firebase.tokens';

export const firebaseProviders: Provider[] = [
  {
    provide: FIREBASE_APP,
    useFactory: () =>
      getApps().find((app) => app.name === '[DEFAULT]') ?? initializeApp(firebaseConfig),
  },
  {
    provide: FIRESTORE,
    useFactory: () => getFirestore(inject(FIREBASE_APP), firestoreDatabaseId),
  },
  {
    provide: TOURNAMENT_EVENTS_REPOSITORY,
    useClass: FirebaseTournamentEventsRepository,
  },
];
