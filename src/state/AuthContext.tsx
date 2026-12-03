import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import {
  EmailAuthProvider,
  GoogleAuthProvider,
  OAuthProvider,
  User,
  createUserWithEmailAndPassword,
  linkWithCredential,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithCredential,
  signInWithEmailAndPassword,
  signOut as firebaseSignOut,
  updatePassword,
  updateProfile,
} from 'firebase/auth';
import * as LocalAuthentication from 'expo-local-authentication';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { AppConfig } from '../config/appConfig';
import { getFirebaseAuth } from '../services/firebase';
import { LiveApi } from '../services/apiClient';
import { UserProfile } from '../types/models';
import { withReadTimeout } from '../utils/withReadTimeout';
import { clearGoalReminders, syncGoalReminders } from '../services/goalReminders';

const APP_LOCK_KEY = 'beyounge_app_lock_enabled';
const WELCOME_DONE_KEY = 'beyounge_welcome_onboarding_completed';
const PASSWORD_SET_PREFIX = 'beyounge_password_set_';

interface AuthContextValue {
  user: User | null;
  profile: UserProfile | null;
  isLoading: boolean;
  hasCompletedWelcome: boolean;
  needsPasswordSetup: boolean;
  isFirebaseReady: boolean;
  isUsingMySqlBackend: boolean;
  appLockEnabled: boolean;
  isLocked: boolean;
  completeWelcome: () => Promise<void>;
  signIn: (email: string, password: string) => Promise<void>;
  signUp: (email: string, password: string, displayName: string) => Promise<void>;
  signInWithGoogleIdToken: (idToken: string) => Promise<void>;
  signInWithAppleToken: (
    identityToken: string,
    rawNonce: string,
    fullName?: string
  ) => Promise<void>;
  setAccountPassword: (password: string) => Promise<void>;
  resetPassword: (email: string) => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateUserProfile: (patch: Partial<UserProfile>) => Promise<UserProfile>;
  signOut: () => Promise<void>;
  toggleAppLock: (enabled: boolean) => Promise<boolean>;
  unlockWithBiometrics: () => Promise<boolean>;
  unlockWithPassword: (password: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  user: null,
  profile: null,
  isLoading: true,
  hasCompletedWelcome: false,
  needsPasswordSetup: false,
  isFirebaseReady: false,
  isUsingMySqlBackend: false,
  appLockEnabled: false,
  isLocked: false,
  completeWelcome: async () => {},
  signIn: async () => {},
  signUp: async () => {},
  signInWithGoogleIdToken: async () => {},
  signInWithAppleToken: async () => {},
  setAccountPassword: async () => {},
  resetPassword: async () => {},
  refreshProfile: async () => {},
  updateUserProfile: async () => {
    throw new Error('AuthProvider not mounted');
  },
  signOut: async () => {},
  toggleAppLock: async () => false,
  unlockWithBiometrics: async () => true,
  unlockWithPassword: async () => {},
});

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const isFirebaseReady = AppConfig.isFirebaseConfigured();
  const isUsingMySqlBackend = LiveApi.isUsingMySqlBackend();
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [hasCompletedWelcome, setHasCompletedWelcome] = useState(false);
  const [localPasswordSet, setLocalPasswordSet] = useState(false);
  const reminderOwnerUid = useRef<string | null>(null);
  const [appLockEnabled, setAppLockEnabled] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const lastAppState = useRef<string>(AppState.currentState ?? 'active');
  const wentToBackgroundRef = useRef(false);
  const isUnlockingRef = useRef(false);
  const lastUnlockedAtRef = useRef(0);

  useEffect(() => {
    Promise.all([
      AsyncStorage.getItem(APP_LOCK_KEY),
      AsyncStorage.getItem(WELCOME_DONE_KEY),
    ])
      .then(([lockVal, welcomeVal]) => {
        const enabled = lockVal === 'true';
        setAppLockEnabled(enabled);
        if (enabled) setIsLocked(true);
        setHasCompletedWelcome(welcomeVal === 'true');
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const previousUid = reminderOwnerUid.current;
    const nextUid = profile?.uid || null;
    reminderOwnerUid.current = nextUid;
    if (previousUid && previousUid !== nextUid) {
      void clearGoalReminders(previousUid).catch(() => {});
    }
    if (profile) void syncGoalReminders(profile).catch(() => {});
  }, [profile]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'background') {
        wentToBackgroundRef.current = true;
      } else if (nextState === 'active') {
        const elapsedSinceUnlock = Date.now() - lastUnlockedAtRef.current;
        if (
          appLockEnabled &&
          user &&
          wentToBackgroundRef.current &&
          !isUnlockingRef.current &&
          elapsedSinceUnlock > 3000
        ) {
          setIsLocked(true);
        }
        wentToBackgroundRef.current = false;
      }
      lastAppState.current = nextState;
    });
    return () => sub.remove();
  }, [appLockEnabled, user]);

  const refreshProfile = useCallback(async () => {
    const auth = getFirebaseAuth();
    if (!auth?.currentUser) {
      setProfile(null);
      return;
    }
    const uid = auth.currentUser.uid;
    const loaded = await LiveApi.getMe();
    if (auth.currentUser?.uid !== uid) return;
    setProfile(loaded);
    const localPass = await AsyncStorage.getItem(`${PASSWORD_SET_PREFIX}${uid}`);
    if (auth.currentUser?.uid === uid) setLocalPasswordSet(localPass === 'true');
  }, []);

  useEffect(() => {
    let active = true;
    let authChange = 0;
    let unsubscribe = () => {};
    void Promise.resolve().then(() => {
      if (!active) return;
      const auth = getFirebaseAuth();
      if (!auth) {
        setIsLoading(false);
        return;
      }
      unsubscribe = onAuthStateChanged(auth, async (fbUser) => {
        const change = ++authChange;
        setUser(fbUser);
        setProfile(null);
        setLocalPasswordSet(false);
        if (fbUser) {
          setIsLoading(true);
          try {
            const [loaded, localPass] = await Promise.all([
              withReadTimeout(LiveApi.getMe()),
              withReadTimeout(AsyncStorage.getItem(`${PASSWORD_SET_PREFIX}${fbUser.uid}`)).catch(() => null),
            ]);
            if (!active || change !== authChange) return;
            setProfile(loaded);
            setLocalPasswordSet(localPass === 'true');
          } catch {
            if (!active || change !== authChange) return;
            setProfile(null);
          }
        }
        if (active && change === authChange) setIsLoading(false);
      });
    });

    return () => { active = false; authChange += 1; unsubscribe(); };
  }, []);

  const hasPasswordProvider = Boolean(
    user?.providerData?.some((p) => p.providerId === EmailAuthProvider.PROVIDER_ID)
  );
  const needsPasswordSetup = Boolean(
    user &&
      profile &&
      !hasPasswordProvider &&
      !profile.hasPasswordSet &&
      !localPasswordSet &&
      !profile.isOnboarded
  );

  const completeWelcome = async () => {
    setHasCompletedWelcome(true);
    await AsyncStorage.setItem(WELCOME_DONE_KEY, 'true');
  };

  const signIn = async (email: string, password: string) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      throw new Error(
        'Firebase keys are missing in .env. Add your Firebase API Key & App ID to connect live.'
      );
    }
    let identifier = email.trim();
    if (!identifier.includes('@')) {
      const baseUrl = AppConfig.backendApiBaseUrl.trim().replace(/\/+$/, '');
      if (!baseUrl) throw new Error('Username sign-in is unavailable. Use your account email.');
      if (!/^https:\/\//i.test(baseUrl) && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(?:\/|$)/i.test(baseUrl)) throw new Error('Username sign-in requires a secure backend connection.');
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 15000);
      try {
        const response = await fetch(`${baseUrl}/v1/auth/resolve-username`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ username: identifier, password }),
          signal: controller.signal,
        });
        const body = await response.json().catch(() => ({}));
        if (!response.ok || typeof body.email !== 'string') throw new Error(typeof body.error === 'string' ? body.error : 'Could not sign in. Please try again.');
        identifier = body.email;
      } catch (error) {
        if (controller.signal.aborted) throw new Error('Sign-in timed out. Check your connection and try again.');
        throw error;
      } finally {
        clearTimeout(timer);
      }
    }
    await signInWithEmailAndPassword(auth, identifier, password);
  };

  const signUp = async (email: string, password: string, displayName: string) => {
    const auth = getFirebaseAuth();
    if (!auth) {
      throw new Error(
        'Firebase keys are missing in .env. Add your Firebase API Key & App ID to connect live.'
      );
    }
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim() });
    }
    await AsyncStorage.setItem(`${PASSWORD_SET_PREFIX}${cred.user.uid}`, 'true');
    setLocalPasswordSet(true);
    const loaded = await LiveApi.getMe();
    setProfile(loaded);
  };

  const signInWithGoogleIdToken = async (idToken: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase is not configured.');
    const credential = GoogleAuthProvider.credential(idToken);
    await signInWithCredential(auth, credential);
  };

  const signInWithAppleToken = async (
    identityToken: string,
    rawNonce: string,
    fullName?: string
  ) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase is not configured.');
    const provider = new OAuthProvider('apple.com');
    const credential = provider.credential({ idToken: identityToken, rawNonce });
    const cred = await signInWithCredential(auth, credential);
    if (fullName?.trim() && !cred.user.displayName) {
      await updateProfile(cred.user, { displayName: fullName.trim() });
    }
  };

  const setAccountPassword = async (password: string) => {
    const auth = getFirebaseAuth();
    const currentUser = auth?.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('No signed-in email found for password setup.');
    }
    const emailCred = EmailAuthProvider.credential(currentUser.email, password);
    try {
      await linkWithCredential(currentUser, emailCred);
    } catch {
      await updatePassword(currentUser, password);
    }
    await LiveApi.markPasswordSet(password);
    await AsyncStorage.setItem(`${PASSWORD_SET_PREFIX}${currentUser.uid}`, 'true');
    setLocalPasswordSet(true);
    await refreshProfile();
  };

  const resetPassword = async (email: string) => {
    const auth = getFirebaseAuth();
    if (!auth) throw new Error('Firebase is not configured yet.');
    await sendPasswordResetEmail(auth, email.trim());
  };

  const updateUserProfile = async (patch: Partial<UserProfile>): Promise<UserProfile> => {
    const auth = getFirebaseAuth();
    const uid = auth?.currentUser?.uid;
    if (!uid) throw new Error('Please sign in again.');
    const updated = await LiveApi.updateMe(patch);
    if (auth.currentUser?.uid === uid) setProfile(updated);
    return updated;
  };

  const signOut = async () => {
    const auth = getFirebaseAuth();
    if (auth && user) {
      await firebaseSignOut(auth);
    }
    setProfile(null);
    setUser(null);
    setIsLocked(false);
  };

  const toggleAppLock = async (enabled: boolean): Promise<boolean> => {
    if (enabled) {
      const hasHardware = await LocalAuthentication.hasHardwareAsync();
      const enrolled = await LocalAuthentication.isEnrolledAsync();
      if (!hasHardware || !enrolled) {
        return false;
      }
    }
    setAppLockEnabled(enabled);
    setIsLocked(false);
    await AsyncStorage.setItem(APP_LOCK_KEY, enabled ? 'true' : 'false');
    return true;
  };

  const unlockWithBiometrics = useCallback(async (): Promise<boolean> => {
    if (isUnlockingRef.current) return false;
    const auth = getFirebaseAuth();
    const uid = auth?.currentUser?.uid;
    if (!uid) return false;
    isUnlockingRef.current = true;
    try {
      const result = await LocalAuthentication.authenticateAsync({
        promptMessage: 'Unlock Beyounge',
        fallbackLabel: 'Use Passcode',
      });
      if (result.success && auth.currentUser?.uid === uid) {
        lastUnlockedAtRef.current = Date.now();
        wentToBackgroundRef.current = false;
        setIsLocked(false);
        return true;
      }
      return false;
    } finally {
      isUnlockingRef.current = false;
    }
  }, []);

  const unlockWithPassword = async (password: string) => {
    const auth = getFirebaseAuth();
    const currentUser = auth?.currentUser;
    if (!currentUser?.email) {
      throw new Error('Password unlock unavailable for this session.');
    }
    isUnlockingRef.current = true;
    try {
      const cred = EmailAuthProvider.credential(currentUser.email, password);
      await reauthenticateWithCredential(currentUser, cred);
      if (auth?.currentUser?.uid !== currentUser.uid) throw new Error('Your session changed. Please sign in again.');
      lastUnlockedAtRef.current = Date.now();
      wentToBackgroundRef.current = false;
      setIsLocked(false);
    } finally {
      isUnlockingRef.current = false;
    }
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        isLoading,
        hasCompletedWelcome,
        needsPasswordSetup,
        isFirebaseReady,
        isUsingMySqlBackend,
        appLockEnabled,
        isLocked,
        completeWelcome,
        signIn,
        signUp,
        signInWithGoogleIdToken,
        signInWithAppleToken,
        setAccountPassword,
        resetPassword,
        refreshProfile,
        updateUserProfile,
        signOut,
        toggleAppLock,
        unlockWithBiometrics,
        unlockWithPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  return useContext(AuthContext);
}
