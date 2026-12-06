import { TestBed } from '@angular/core/testing';
import { deleteApp, initializeApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import { firebaseProviders } from './firebase.providers';
import { FIREBASE_APP, FIRESTORE } from './firebase.tokens';

describe('Firebase providers', () => {
  it('uses the named Firestore database instead of the default database', async () => {
    const app = initializeApp({ projectId: 'provider-test' }, 'provider-test');
    TestBed.configureTestingModule({
      providers: [...firebaseProviders, { provide: FIREBASE_APP, useValue: app }],
    });

    expect(TestBed.inject(FIRESTORE)).toBe(getFirestore(app, 'default'));
    expect(TestBed.inject(FIRESTORE)).not.toBe(getFirestore(app));
    await deleteApp(app);
  });
});
