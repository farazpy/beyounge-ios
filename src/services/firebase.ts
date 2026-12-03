import { FirebaseApp, getApps, initializeApp } from 'firebase/app';
import * as FirebaseAuthModule from 'firebase/auth';
import { Auth, getAuth, initializeAuth } from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppConfig } from '../config/appConfig';

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;

function initFirebaseIfConfigured(): void {
  if (!AppConfig.isFirebaseConfigured()) {
    return;
  }

  if (!firebaseApp) {
    firebaseApp =
      getApps().length > 0
        ? getApps()[0]
        : initializeApp({
            apiKey: AppConfig.firebase.apiKey,
            authDomain: AppConfig.firebase.authDomain,
            projectId: AppConfig.firebase.projectId,
            storageBucket: AppConfig.firebase.storageBucket,
            messagingSenderId: AppConfig.firebase.messagingSenderId,
            appId: AppConfig.firebase.appId,
          });
  }

  if (!firebaseAuth && firebaseApp) {
    try {
      const rnPersistenceFactory = (
        FirebaseAuthModule as unknown as {
          getReactNativePersistence?: (storage: typeof AsyncStorage) => FirebaseAuthModule.Persistence;
        }
      ).getReactNativePersistence;

      firebaseAuth = rnPersistenceFactory
        ? initializeAuth(firebaseApp, {
            persistence: rnPersistenceFactory(AsyncStorage),
          })
        : getAuth(firebaseApp);
    } catch {
      firebaseAuth = getAuth(firebaseApp);
    }
  }
}

initFirebaseIfConfigured();

export function getFirebaseAuth(): Auth | null {
  initFirebaseIfConfigured();
  return firebaseAuth;
}
