import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import {
  User,
  browserPopupRedirectResolver,
  getRedirectResult,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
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
  isSigningIn: boolean;
  connectionState: ConnectionState;
  authError: string | null;
  authErrorCode: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<void>;
  signInWithGoogleRedirect: () => Promise<void>;
  signOut: () => Promise<void>;
  refreshProfile: () => Promise<void>;
  updateLearnerStats: (deltaXp: number, isPerfect: boolean) => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(error: unknown): { code: string; message: string } | null {
  const errObj = error as { code?: string; message?: string } | null;
  const code = errObj?.code ?? '';
  const rawMsg = errObj?.message ?? '';

  if (
    code === 'auth/popup-closed-by-user' ||
    code === 'auth/cancelled-popup-request' ||
    rawMsg.includes('popup-closed-by-user') ||
    rawMsg.includes('cancelled-popup-request')
  ) {
    return null;
  }

  const host = typeof window !== 'undefined' ? window.location.hostname : '';

  switch (code) {
    case 'auth/popup-blocked':
      return {
        code,
        message:
          'Trình duyệt đang chặn cửa sổ bật lên khi đăng nhập Google. Vui lòng cho phép cửa sổ bật lên, mở ứng dụng trong tab mới hoặc chọn "Đăng nhập chuyển hướng".',
      };
    case 'auth/unauthorized-domain':
      return {
        code,
        message: `Tên miền "${host}" chưa nằm trong danh sách tên miền được phép của Firebase Authentication (auth/unauthorized-domain). Hãy thêm tên miền này trong Firebase Console → Authentication → Settings → Authorized domains.`,
      };
    case 'auth/operation-not-allowed':
      return {
        code,
        message:
          'Phương thức đăng nhập bằng Google chưa được kích hoạt trong Firebase Console (auth/operation-not-allowed).',
      };
    case 'auth/network-request-failed':
      return {
        code,
        message:
          'Lỗi kết nối mạng khi đăng nhập Google. Vui lòng kiểm tra kết nối Internet và thử lại.',
      };
    case 'auth/web-storage-unsupported':
      return {
        code,
        message:
          'Trình duyệt đang chặn cookie bên thứ ba hoặc bộ nhớ phiên. Hãy mở ứng dụng trực tiếp ở tab mới để đăng nhập Google.',
      };
    default:
      return {
        code: code || 'auth/unknown',
        message: `Không thể hoàn tất đăng nhập Google (${code || 'lỗi trình duyệt/cửa sổ bật lên'}). Bạn có thể thử "Đăng nhập chuyển hướng" hoặc mở ứng dụng trong tab trình duyệt mới.`,
      };
  }
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [isOwner, setIsOwner] = useState(false);
  const [isSigningIn, setIsSigningIn] = useState(false);
  const [connectionState, setConnectionState] = useState<ConnectionState>('checking');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authErrorCode, setAuthErrorCode] = useState<string | null>(null);

  useEffect(() => {
    void testConnection().then(setConnectionState);
  }, []);

  // Complete any pending Google Redirect sign-in on mount
  useEffect(() => {
    let active = true;
    getRedirectResult(auth, browserPopupRedirectResolver).catch((error) => {
      if (!active) return;
      const formatted = formatFirebaseAuthError(error);
      if (formatted) {
        console.error('Google Redirect Sign-In error:', formatted.code, error);
        setAuthErrorCode(formatted.code);
        setAuthError(formatted.message);
      }
    });
    return () => {
      active = false;
    };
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
          gradeLevel: typeof data.gradeLevel === 'number' ? data.gradeLevel : 4,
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
          gradeLevel: 4,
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
          gradeLevel: 4,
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
      setAuthErrorCode(null);
      if (nextUser) {
        try {
          await ensureUserProfile(nextUser);
        } catch (err) {
          console.error('Failed syncing profile:', err);
          setAuthError('Đã đăng nhập nhưng tạm chưa đồng bộ được hồ sơ đám mây. Bạn vẫn có thể sử dụng bình thường.');
        }
      } else {
        setProfile(null);
        setIsOwner(false);
      }
      setAuthReady(true);
    });
    return unsubscribe;
  }, [ensureUserProfile]);

  const clearAuthError = useCallback(() => {
    setAuthError(null);
    setAuthErrorCode(null);
  }, []);

  const signInWithGoogle = useCallback(async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      await signInWithPopup(auth, googleProvider, browserPopupRedirectResolver);
    } catch (error) {
      const formatted = formatFirebaseAuthError(error);
      if (formatted) {
        console.error('Google Popup Sign-In error:', formatted.code, error);
        setAuthErrorCode(formatted.code);
        setAuthError(formatted.message);
      }
    } finally {
      setIsSigningIn(false);
    }
  }, [isSigningIn]);

  const signInWithGoogleRedirect = useCallback(async () => {
    if (isSigningIn) return;
    setIsSigningIn(true);
    setAuthError(null);
    setAuthErrorCode(null);
    try {
      await signInWithRedirect(auth, googleProvider, browserPopupRedirectResolver);
    } catch (error) {
      const formatted = formatFirebaseAuthError(error);
      if (formatted) {
        console.error('Google Redirect Sign-In error:', formatted.code, error);
        setAuthErrorCode(formatted.code);
        setAuthError(formatted.message);
      }
      setIsSigningIn(false);
    }
  }, [isSigningIn]);

  const signOut = useCallback(async () => {
    setAuthError(null);
    setAuthErrorCode(null);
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
        isSigningIn,
        connectionState,
        authError,
        authErrorCode,
        clearAuthError,
        signInWithGoogle,
        signInWithGoogleRedirect,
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
