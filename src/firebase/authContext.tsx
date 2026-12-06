import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  onAuthStateChanged,
  signInWithPopup,
  signOut as firebaseSignOut,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  OWNER_EMAIL,
  OperationType,
  handleFirestoreError,
  testConnection,
  ConnectionState,
} from './config';

export interface UserProfileRecord {
  uid: string;
  displayName: string;
  photoUrl?: string;
  role: 'student' | 'owner';
  gradeLevel: number;
  totalXp: number;
  completedSessions: number;
  perfectSessions: number;
}

interface AuthContextValue {
  user: User | null;
  profile: UserProfileRecord | null;
  authReady: boolean;
  isOwner: boolean;
  connectionState: ConnectionState;
  authError: string | null;
  signInWithGoogle: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateLearnerStats: (deltaXp: number, isPerfect: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('checking');
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void testConnection().then(setConnectionState);
  }, []);

  const ensureUserProfile = useCallback(async (firebaseUser: User) => {
    const uid = firebaseUser.uid;
    const isBootstrapped =
      firebaseUser.emailVerified &&
      firebaseUser.email?.toLowerCase() === OWNER_EMAIL.toLowerCase();

    let adminGrantExists = false;
    try {
      const adminSnap = await getDoc(doc(db, 'admins', uid));
      adminGrantExists = adminSnap.exists();
    } catch {
      adminGrantExists = false;
    }

    const resolvedIsOwner = Boolean(isBootstrapped || adminGrantExists);
    setIsOwner(resolvedIsOwner);

    const userRef = doc(db, 'users', uid);
    try {
      const snap = await getDoc(userRef);
      if (snap.exists()) {
        const data = snap.data();
        setProfile({
          uid,
          displayName: String(data.displayName || firebaseUser.displayName || 'Học sinh'),
          photoUrl: typeof data.photoUrl === 'string' ? data.photoUrl : undefined,
          role: data.role === 'owner' || resolvedIsOwner ? 'owner' : 'student',
          gradeLevel: typeof data.gradeLevel === 'number' ? data.gradeLevel : 5,
          totalXp: typeof data.totalXp === 'number' ? data.totalXp : 0,
          completedSessions:
            typeof data.completedSessions === 'number' ? data.completedSessions : 0,
          perfectSessions:
            typeof data.perfectSessions === 'number' ? data.perfectSessions : 0,
        });
      } else if (firebaseUser.emailVerified) {
        const displayName = (firebaseUser.displayName || 'Nhà thám hiểm').slice(0, 100);
        const role: 'student' | 'owner' = isBootstrapped ? 'owner' : 'student';
        const payload: Record<string, unknown> = {
          uid,
          displayName,
          role,
          gradeLevel: 5,
          totalXp: 0,
          completedSessions: 0,
          perfectSessions: 0,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        if (firebaseUser.photoURL && firebaseUser.photoURL.length <= 500) {
          payload.photoUrl = firebaseUser.photoURL;
        }
        await setDoc(userRef, payload);
        setProfile({
          uid,
          displayName,
          photoUrl: typeof payload.photoUrl === 'string' ? payload.photoUrl : undefined,
          role,
          gradeLevel: 5,
          totalXp: 0,
          completedSessions: 0,
          perfectSessions: 0,
        });
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${uid}`);
    }
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (nextUser) => {
      setUser(nextUser);
      setAuthError(null);
      if (nextUser) {
        try {
          await ensureUserProfile(nextUser);
        } catch (err) {
          console.error('Failed syncing profile:', err);
          setAuthError('Không thể đồng bộ hồ sơ người dùng. Vui lòng thử lại.');
        }
      } else {
        setProfile(null);
        setIsOwner(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [ensureUserProfile]);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (error) {
      const msg = error instanceof Error ? error.message : 'Đăng nhập thất bại';
      if (!msg.includes('popup-closed-by-user')) {
        setAuthError('Không thể hoàn tất đăng nhập Google. Vui lòng cho phép cửa sổ bật lên.');
      }
    }
  }, []);

  const signOut = useCallback(async () => {
    setAuthError(null);
    await firebaseSignOut(auth);
  }, []);

  const refreshProfile = useCallback(async () => {
    if (auth.currentUser) {
      await ensureUserProfile(auth.currentUser);
    }
  }, [ensureUserProfile]);

  const updateLearnerStats = useCallback(
    async (deltaXp: number, isPerfect: boolean) => {
      if (!user || !profile || !user.emailVerified) return;
      const nextXp = Math.min(10000000, profile.totalXp + Math.max(0, Math.round(deltaXp)));
      const nextCompleted = profile.completedSessions + 1;
      const nextPerfect = profile.perfectSessions + (isPerfect ? 1 : 0);
      const userRef = doc(db, 'users', user.uid);
      try {
        await updateDoc(userRef, {
          totalXp: nextXp,
          completedSessions: nextCompleted,
          perfectSessions: nextPerfect,
          updatedAt: serverTimestamp(),
        });
        setProfile({
          ...profile,
          totalXp: nextXp,
          completedSessions: nextCompleted,
          perfectSessions: nextPerfect,
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
      }
    },
    [profile, user],
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        profile,
        authReady,
        isOwner,
        connectionState,
        authError,
        signInWithGoogle,
        signOut,
        refreshProfile,
        updateLearnerStats,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
