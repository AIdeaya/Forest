import React, { createContext, useContext, useEffect, useState } from 'react';
import { onAuthStateChanged, signInWithPopup, signOut, User } from 'firebase/auth';
import {
  auth,
  BOOTSTRAPPED_ADMIN_EMAIL,
  googleProvider,
  testConnection,
} from '../firebase';
import { clearUserSessionStorage, getLocalDateKey } from '../utils/browserStorage';
import {
  DailySummaryRecord,
  DEFAULT_BASE_ACCIDENT_DATE,
  DEFAULT_BASE_DATE_LABEL,
  DEFAULT_BASE_DATE_SHORT_LABEL,
  DEFAULT_TARGET_GOAL_DAYS,
  SafetyBoardConfig,
  subscribeDailySummary,
  subscribeSafetyBoard,
  upsertMemberRecord,
  upsertUserProfile,
} from '../utils/firestoreService';

interface FirebaseContextValue {
  user: User | null;
  isAuthReady: boolean;
  isSigningIn: boolean;
  authError: string | null;
  isAdmin: boolean;
  safetyBoard: SafetyBoardConfig;
  dailySummary: DailySummaryRecord | null;
  todayKey: string;
  signInWithGoogle: () => Promise<void>;
  signOutUser: () => Promise<void>;
  clearAuthError: () => void;
}

const DEFAULT_SAFETY_BOARD: SafetyBoardConfig = {
  baseAccidentDate: DEFAULT_BASE_ACCIDENT_DATE,
  baseDateLabel: DEFAULT_BASE_DATE_LABEL,
  baseDateShortLabel: DEFAULT_BASE_DATE_SHORT_LABEL,
  targetGoalDays: DEFAULT_TARGET_GOAL_DAYS,
  isDefaultFallback: true,
};

const FirebaseContext = createContext<FirebaseContextValue | null>(null);

export const FirebaseProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isAuthReady, setIsAuthReady] = useState<boolean>(false);
  const [isSigningIn, setIsSigningIn] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [isAdmin, setIsAdmin] = useState<boolean>(false);
  const [safetyBoard, setSafetyBoard] = useState<SafetyBoardConfig>(DEFAULT_SAFETY_BOARD);
  const [dailySummary, setDailySummary] = useState<DailySummaryRecord | null>(null);
  const [todayKey, setTodayKey] = useState<string>(() => getLocalDateKey());

  // Startup Firestore connectivity probe
  useEffect(() => {
    void testConnection();
  }, []);

  // Roll over todayKey accurately across midnight
  useEffect(() => {
    const timer = window.setInterval(() => {
      const currentKey = getLocalDateKey();
      setTodayKey((prev) => (prev === currentKey ? prev : currentKey));
    }, 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Auth listener
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setIsAuthReady(true);

      if (nextUser && nextUser.emailVerified) {
        const isSingleAdmin = nextUser.email === BOOTSTRAPPED_ADMIN_EMAIL;
        setIsAdmin(isSingleAdmin);

        try {
          await Promise.all([upsertUserProfile(nextUser), upsertMemberRecord(nextUser)]);
        } catch (err) {
          console.warn('User profile/member sync skipped:', err);
        }
      } else {
        setIsAdmin(false);
        setDailySummary(null);
      }
    });

    return () => unsubscribe();
  }, []);

  // Live shared SafetyBoard listener (public single-doc get)
  useEffect(() => {
    const unsubscribe = subscribeSafetyBoard(
      (config) => setSafetyBoard(config),
      (err) => console.warn('SafetyBoard listener warning:', err.message)
    );
    return () => unsubscribe();
  }, []);

  // Live Team Daily Pledge Aggregation listener (ONLY when auth ready + verified user)
  useEffect(() => {
    if (!isAuthReady || !user || !user.emailVerified) {
      setDailySummary(null);
      return;
    }

    const unsubscribe = subscribeDailySummary(
      todayKey,
      (summary) => setDailySummary(summary),
      (err) => console.warn('DailySummary listener warning:', err.message)
    );
    return () => unsubscribe();
  }, [isAuthReady, user, todayKey]);

  const signInWithGoogle = async () => {
    setIsSigningIn(true);
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      const code = (err as { code?: string })?.code;
      if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
        setAuthError(null);
      } else if (code === 'auth/popup-blocked') {
        setAuthError('브라우저에서 로그인 팝업이 차단되었습니다. 팝업 허용 후 다시 시도해 주세요.');
      } else {
        setAuthError('Google 로그인 중 문제가 발생했습니다. 잠시 후 다시 시도해 주세요.');
      }
    } finally {
      setIsSigningIn(false);
    }
  };

  const signOutUser = async () => {
    setAuthError(null);
    try {
      await signOut(auth);
      clearUserSessionStorage();
    } catch {
      setAuthError('로그아웃 중 오류가 발생했습니다.');
    }
  };

  return (
    <FirebaseContext.Provider
      value={{
        user,
        isAuthReady,
        isSigningIn,
        authError,
        isAdmin,
        safetyBoard,
        dailySummary,
        todayKey,
        signInWithGoogle,
        signOutUser,
        clearAuthError: () => setAuthError(null),
      }}
    >
      {children}
    </FirebaseContext.Provider>
  );
};

export function useFirebase(): FirebaseContextValue {
  const ctx = useContext(FirebaseContext);
  if (!ctx) {
    throw new Error('useFirebase must be used within FirebaseProvider');
  }
  return ctx;
}
