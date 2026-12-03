/**
 * Central iOS app configuration loaded from Expo public environment variables.
 * EXPO_PUBLIC_ values are embedded in the client and must not contain secrets.
 */
export const AppConfig = {
  bundleId: 'com.beyounge.app',

  firebase: {
    apiKey: process.env.EXPO_PUBLIC_FIREBASE_API_KEY ?? '',
    authDomain:
      process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN ?? 'beyounge-app-19c57.firebaseapp.com',
    projectId: process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID ?? 'beyounge-app-19c57',
    storageBucket:
      process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET ?? 'beyounge-app-19c57.firebasestorage.app',
    messagingSenderId:
      process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID ?? '833331406712',
    appId: process.env.EXPO_PUBLIC_FIREBASE_APP_ID ?? '',
    firestoreDatabaseId:
      process.env.EXPO_PUBLIC_FIRESTORE_DATABASE_ID ??
      'ai-studio-android-beyounge-f11ece70-4ef2-408f-ae00-39e57cdbcba9',
  },

  backendApiBaseUrl: process.env.EXPO_PUBLIC_BACKEND_API_URL ?? '',

  googleWebClientId:
    process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ??
    '833331406712-1l7lf2akn9rb8oit26k7tnei2anj6h11.apps.googleusercontent.com',
  googleIosClientId: process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID ?? '',

  audius: {
    apiKey: process.env.EXPO_PUBLIC_AUDIUS_API_KEY ?? '',
  },

  isFirebaseConfigured(): boolean {
    return Boolean(this.firebase.apiKey && this.firebase.appId && this.firebase.projectId);
  },
} as const;
