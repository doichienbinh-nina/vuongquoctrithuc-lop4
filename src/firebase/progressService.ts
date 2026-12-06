import {
  collection,
  deleteDoc,
  doc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db, handleFirestoreError, OperationType } from './config';
import { SavedSession, SubjectId } from '../types/curriculum';

const LOCAL_SESSIONS_KEY = 'vqtt_sessions_v1';
const LOCAL_SOUND_KEY = 'vqtt_sound_enabled_v1';
const LOCAL_MOCK_TIMER_KEY = 'vqtt_mock_exam_timers_v1';

export type MockExamTimerConfig = Partial<Record<SubjectId, number>>;

export function loadMockExamTimerConfig(): MockExamTimerConfig {
  try {
    const raw = localStorage.getItem(LOCAL_MOCK_TIMER_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return {};
    const clean: MockExamTimerConfig = {};
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'number' && Number.isFinite(v) && v >= 5 && v <= 180) {
        clean[k as SubjectId] = Math.round(v);
      }
    }
    return clean;
  } catch {
    return {};
  }
}

export function saveMockExamTimerConfig(config: MockExamTimerConfig): void {
  try {
    localStorage.setItem(LOCAL_MOCK_TIMER_KEY, JSON.stringify(config));
  } catch {
    // ignore storage quota issues
  }
}

export function getSoundPreference(): boolean {
  try {
    const raw = localStorage.getItem(LOCAL_SOUND_KEY);
    return raw === null ? true : raw === 'true';
  } catch {
    return true;
  }
}

export function setSoundPreference(enabled: boolean): void {
  try {
    localStorage.setItem(LOCAL_SOUND_KEY, String(enabled));
  } catch {
    // ignore storage quota issues
  }
}

export function loadLocalSessions(): SavedSession[] {
  try {
    const raw = localStorage.getItem(LOCAL_SESSIONS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed as SavedSession[];
  } catch {
    return [];
  }
}

export function saveLocalSession(session: SavedSession): SavedSession[] {
  const existing = loadLocalSessions();
  const idx = existing.findIndex((s) => s.sessionId === session.sessionId);
  const next = [...existing];
  if (idx >= 0) {
    next[idx] = session;
  } else {
    next.unshift(session);
  }
  // Keep latest 60 sessions locally
  const bounded = next
    .sort((a, b) => new Date(b.updatedAtIso).getTime() - new Date(a.updatedAtIso).getTime())
    .slice(0, 60);
  try {
    localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(bounded));
  } catch {
    // ignore
  }
  return bounded;
}

export function deleteLocalSession(sessionId: string): SavedSession[] {
  const next = loadLocalSessions().filter((s) => s.sessionId !== sessionId);
  try {
    localStorage.setItem(LOCAL_SESSIONS_KEY, JSON.stringify(next));
  } catch {
    // ignore
  }
  return next;
}

/**
 * Compact Firestore-safe representation of answers map (bounded <= 100 entries)
 */
function buildFirestoreAnswersMap(session: SavedSession): Record<string, string> {
  const result: Record<string, string> = {};
  const entries = Object.entries(session.answers).slice(0, 95);
  for (const [qId, ans] of entries) {
    const safeKey = qId.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 64);
    result[safeKey] = JSON.stringify(ans).slice(0, 1200);
  }
  return result;
}

function sanitizeId(raw: string, maxLen = 120): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : 'item_1';
}

export async function syncSessionToCloud(
  session: SavedSession,
  isExistingCloudDoc: boolean,
): Promise<boolean> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return false;

  const uid = currentUser.uid;
  const sessionId = sanitizeId(session.sessionId);
  const path = `users/${uid}/progress/${sessionId}`;
  const docRef = doc(db, 'users', uid, 'progress', sessionId);

  const wrongIds = session.wrongQuestionIds
    .map((id) => sanitizeId(id))
    .slice(0, 100);

  const answersMap = buildFirestoreAnswersMap(session);

  try {
    if (isExistingCloudDoc) {
      await updateDoc(docRef, {
        status: session.status,
        currentIndex: Math.min(200, Math.max(0, session.currentIndex)),
        answeredCount: Math.min(200, Math.max(0, Object.keys(session.answers).length)),
        score: Math.min(1000, Math.max(0, Number(session.score.toFixed(2)))),
        maxScore: Math.min(1000, Math.max(0, Number(session.maxScore.toFixed(2)))),
        accuracyPercent: Math.min(100, Math.max(0, Math.round(session.accuracyPercent))),
        elapsedSeconds: Math.min(86400, Math.max(0, Math.round(session.elapsedSeconds))),
        wrongQuestionIds: wrongIds,
        answersMap,
        updatedAt: serverTimestamp(),
      });
    } else {
      await setDoc(docRef, {
        sessionId,
        userId: uid,
        mode: session.mode,
        subjectId: sanitizeId(session.subjectId, 64),
        targetId: sanitizeId(session.targetId),
        targetTitle: session.targetTitle.slice(0, 180) || 'Bài luyện tập',
        status: session.status,
        currentIndex: Math.min(200, Math.max(0, session.currentIndex)),
        answeredCount: Math.min(200, Math.max(0, Object.keys(session.answers).length)),
        totalQuestions: Math.min(200, Math.max(1, session.questionIds.length)),
        score: Math.min(1000, Math.max(0, Number(session.score.toFixed(2)))),
        maxScore: Math.min(1000, Math.max(0, Number(session.maxScore.toFixed(2)))),
        accuracyPercent: Math.min(100, Math.max(0, Math.round(session.accuracyPercent))),
        elapsedSeconds: Math.min(86400, Math.max(0, Math.round(session.elapsedSeconds))),
        wrongQuestionIds: wrongIds,
        answersMap,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    return true;
  } catch (error) {
    handleFirestoreError(
      error,
      isExistingCloudDoc ? OperationType.UPDATE : OperationType.CREATE,
      path,
    );
  }
}

export async function syncMasteryToCloud(
  subjectId: SubjectId,
  completedIds: string[],
  bestPercent: number,
  totalAttempts: number,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;

  const uid = currentUser.uid;
  const safeSubject = sanitizeId(subjectId, 64);
  const path = `users/${uid}/mastery/${safeSubject}`;
  const docRef = doc(db, 'users', uid, 'mastery', safeSubject);

  try {
    await setDoc(docRef, {
      userId: uid,
      subjectId: safeSubject,
      completedIds: completedIds.map((id) => sanitizeId(id)).slice(0, 200),
      bestPercent: Math.min(100, Math.max(0, Math.round(bestPercent))),
      totalAttempts: Math.min(100000, Math.max(0, totalAttempts)),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

export async function fetchCloudSessions(): Promise<Partial<SavedSession>[]> {
  const currentUser = auth.currentUser;
  if (!currentUser) return [];

  const uid = currentUser.uid;
  const path = `users/${uid}/progress`;
  try {
    const q = query(
      collection(db, 'users', uid, 'progress'),
      where('userId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(30),
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data();
      return {
        sessionId: String(data.sessionId || d.id),
        mode: data.mode,
        subjectId: data.subjectId,
        targetId: String(data.targetId || ''),
        targetTitle: String(data.targetTitle || ''),
        status: data.status,
        currentIndex: Number(data.currentIndex || 0),
        score: Number(data.score || 0),
        maxScore: Number(data.maxScore || 0),
        accuracyPercent: Number(data.accuracyPercent || 0),
        elapsedSeconds: Number(data.elapsedSeconds || 0),
        wrongQuestionIds: Array.isArray(data.wrongQuestionIds) ? data.wrongQuestionIds : [],
        updatedAtIso:
          data.updatedAt && typeof data.updatedAt.toDate === 'function'
            ? data.updatedAt.toDate().toISOString()
            : new Date().toISOString(),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function deleteCloudDraftSession(sessionId: string): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const uid = currentUser.uid;
  const safeId = sanitizeId(sessionId);
  const path = `users/${uid}/progress/${safeId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'progress', safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function publishBankMetaToCloud(
  bankId: string,
  subjectId: SubjectId,
  title: string,
  itemCount: number,
): Promise<void> {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) return;
  const safeBankId = sanitizeId(bankId);
  const path = `questionBanks/${safeBankId}`;
  try {
    await setDoc(doc(db, 'questionBanks', safeBankId), {
      bankId: safeBankId,
      ownerId: currentUser.uid,
      subjectId: sanitizeId(subjectId, 64),
      title: title.slice(0, 180),
      version: 1,
      isPublished: true,
      itemCount: Math.min(5000, Math.max(0, itemCount)),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}
