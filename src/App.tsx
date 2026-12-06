import React, { useState, useCallback, useEffect } from 'react';
import { AuthProvider, useAuth } from './firebase/authContext';
import {
  deleteCloudDraftSession,
  deleteLocalSession,
  getSoundPreference,
  loadLocalSessions,
  loadMockExamTimerConfig,
  MockExamTimerConfig,
  saveLocalSession,
  saveMockExamTimerConfig,
  setSoundPreference,
  syncMasteryToCloud,
  syncSessionToCloud,
} from './firebase/progressService';
import {
  SharedCurriculumProvider,
  useSharedCurriculum,
} from './firebase/sharedCurriculumContext';
import {
  saveAppSettingsToCloud,
  syncStudentAttemptAndAnswersToCloud,
} from './firebase/sharedDbService';
import {
  PracticeMode,
  QuestionGradeResult,
  SavedSession,
  StudyMode,
  SubjectId,
} from './types/curriculum';
import { shuffleIds } from './utils/gradingEngine';
import { ErrorBoundary } from './components/ErrorBoundary';
import { Header, AppRoute } from './components/Header';
import { Footer } from './components/Footer';
import { WorldMapHome } from './components/views/WorldMapHome';
import { CatalogView } from './components/views/CatalogView';
import { PracticeArena } from './components/views/PracticeArena';
import { SummaryView } from './components/views/SummaryView';
import { ProgressView } from './components/views/ProgressView';
import { AdminDashboardShell } from './components/admin/AdminDashboardShell';
import { AdminLoginGate } from './components/admin/AdminLoginGate';

function createSessionId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

function isAdminUrlLocation(): boolean {
  if (typeof window === 'undefined') return false;
  const p = window.location.pathname.toLowerCase();
  const h = window.location.hash.toLowerCase();
  return p === '/admin' || p.startsWith('/admin/') || h === '#/admin' || h.startsWith('#/admin/');
}

const AppShell: React.FC = () => {
  const {
    user,
    isOwner,
    isSigningIn,
    updateLearnerStats,
    authError,
    authErrorCode,
    clearAuthError,
    signInWithGoogleRedirect,
  } = useAuth();
  const {
    questionMap,
    appSettings,
    cloudMockTimerConfig,
  } = useSharedCurriculum();
  const [route, setRoute] = useState<AppRoute>(() =>
    isAdminUrlLocation() ? 'admin' : 'map',
  );
  const [selectedSubjectId, setSelectedSubjectId] = useState<SubjectId>('toan');
  const [studyMode, setStudyMode] = useState<StudyMode>('practice');
  const [localTimerFallback, setLocalTimerFallback] = useState<MockExamTimerConfig>(() =>
    loadMockExamTimerConfig(),
  );
  const mockTimerConfig: MockExamTimerConfig =
    Object.keys(cloudMockTimerConfig).length > 0 ? cloudMockTimerConfig : localTimerFallback;

  const [sessions, setSessions] = useState<SavedSession[]>(() => loadLocalSessions());
  const [activeSession, setActiveSession] = useState<SavedSession | null>(null);
  const [syncedSessionIds, setSyncedSessionIds] = useState<Record<string, boolean>>({});
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getSoundPreference());

  useEffect(() => {
    if (appSettings) {
      setShuffleOptions(appSettings.defaultShuffleOptions);
    }
  }, [appSettings]);

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [route]);

  // Keep /admin URL synced with browser history (Back/Forward and direct URL /admin)
  useEffect(() => {
    const syncFromUrl = () => {
      if (isAdminUrlLocation()) {
        setRoute('admin');
      } else {
        setRoute((prev) => (prev === 'admin' ? 'map' : prev));
      }
    };
    window.addEventListener('popstate', syncFromUrl);
    window.addEventListener('hashchange', syncFromUrl);
    return () => {
      window.removeEventListener('popstate', syncFromUrl);
      window.removeEventListener('hashchange', syncFromUrl);
    };
  }, []);

  const exitAdminToStudent = useCallback(() => {
    if (isAdminUrlLocation()) {
      window.history.pushState(null, '', '/');
    }
    setRoute('map');
  }, []);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setSoundPreference(next);
      return next;
    });
  }, []);

  const handleUpdateMockTimerConfig = useCallback(
    (nextConfig: MockExamTimerConfig) => {
      setLocalTimerFallback(nextConfig);
      saveMockExamTimerConfig(nextConfig);
      if (user && user.emailVerified && isOwner) {
        void saveAppSettingsToCloud({
          appDisplayName: appSettings?.appDisplayName ?? 'Vương Quốc Tri Thức',
          defaultShuffleOptions: appSettings?.defaultShuffleOptions ?? true,
          defaultSoundEnabled: appSettings?.defaultSoundEnabled ?? true,
          allowGuestPractice: appSettings?.allowGuestPractice ?? true,
          mockExamLowTimePercent: appSettings?.mockExamLowTimePercent ?? 20,
          mockExamTimers: nextConfig,
          announcementBanner: appSettings?.announcementBanner ?? '',
        });
      }
    },
    [appSettings, isOwner, user],
  );

  const buildOptionOrderMap = useCallback(
    (questionIds: string[], shouldShuffle: boolean): Record<string, string[]> => {
      const map: Record<string, string[]> = {};
      for (const qId of questionIds) {
        const q = questionMap[qId];
        if (q && q.type === 'multiple_choice') {
          const ids = q.options.map((o) => o.id);
          map[qId] = shouldShuffle ? shuffleIds(ids) : ids;
        }
      }
      return map;
    },
    [questionMap],
  );

  const handleStartPractice = useCallback(
    (params: {
      mode: PracticeMode;
      studyMode?: StudyMode;
      durationMinutes?: number;
      subjectId: SubjectId;
      targetId: string;
      targetTitle: string;
      questionIds: string[];
    }) => {
      const resolvedStudyMode: StudyMode = params.studyMode ?? studyMode;
      const maxScore = params.questionIds.reduce(
        (sum, id) => sum + (questionMap[id]?.points ?? 0),
        0,
      );

      let timeLimitSeconds: number | null = null;
      if (resolvedStudyMode === 'mock_exam') {
        const adminMinutes = mockTimerConfig[params.subjectId];
        const fallbackMinutes =
          params.durationMinutes ??
          Math.max(10, Math.min(60, Math.ceil(params.questionIds.length * 2.5)));
        const finalMinutes = adminMinutes ?? fallbackMinutes;
        timeLimitSeconds = finalMinutes * 60;
      }

      const nowIso = new Date().toISOString();
      const newSession: SavedSession = {
        sessionId: createSessionId(
          resolvedStudyMode === 'mock_exam'
            ? `mock_${params.subjectId}`
            : `sess_${params.subjectId}`,
        ),
        mode: params.mode,
        studyMode: resolvedStudyMode,
        timeLimitSeconds,
        flaggedQuestionIds: [],
        submittedByTimeout: false,
        subjectId: params.subjectId,
        targetId: params.targetId,
        targetTitle: params.targetTitle,
        status: 'in_progress',
        questionIds: params.questionIds,
        shuffleOptions,
        optionOrderMap: buildOptionOrderMap(params.questionIds, shuffleOptions),
        currentIndex: 0,
        answers: {},
        checkedMap: {},
        hintLevels: {},
        score: 0,
        maxScore: Math.round(maxScore * 100) / 100,
        accuracyPercent: 0,
        wrongQuestionIds: [],
        elapsedSeconds: 0,
        createdAtIso: nowIso,
        updatedAtIso: nowIso,
      };
      setSelectedSubjectId(params.subjectId);
      setActiveSession(newSession);
      const updatedList = saveLocalSession(newSession);
      setSessions(updatedList);
      setRoute('practice');
    },
    [buildOptionOrderMap, mockTimerConfig, questionMap, shuffleOptions, studyMode],
  );

  const handleResumeSession = useCallback((session: SavedSession) => {
    setSelectedSubjectId(session.subjectId);
    setStudyMode(session.studyMode ?? 'practice');
    setActiveSession(session);
    setRoute('practice');
  }, []);

  const handleUpdateSession = useCallback((next: SavedSession) => {
    setActiveSession(next);
    const updatedList = saveLocalSession(next);
    setSessions(updatedList);
  }, []);

  const handleSaveAndExit = useCallback(
    async (snapshot: SavedSession) => {
      const updatedList = saveLocalSession(snapshot);
      setSessions(updatedList);
      setActiveSession(snapshot);

      if (user && user.emailVerified) {
        try {
          const alreadyCloud = Boolean(syncedSessionIds[snapshot.sessionId]);
          const ok = await syncSessionToCloud(snapshot, alreadyCloud);
          if (ok) {
            setSyncedSessionIds((prev) => ({ ...prev, [snapshot.sessionId]: true }));
          }
        } catch (err) {
          console.error('Cloud draft save failed (local backup preserved):', err);
        }
      }
      setRoute('progress');
    },
    [syncedSessionIds, user],
  );

  const handleFinishSession = useCallback(
    async (
      completedSession: SavedSession,
      grades: Record<string, QuestionGradeResult>,
    ) => {
      const updatedList = saveLocalSession(completedSession);
      setSessions(updatedList);
      setActiveSession(completedSession);
      setRoute('summary');

      if (user && user.emailVerified) {
        try {
          const alreadyCloud = Boolean(syncedSessionIds[completedSession.sessionId]);
          const ok = await syncSessionToCloud(completedSession, alreadyCloud);
          if (ok) {
            setSyncedSessionIds((prev) => ({
              ...prev,
              [completedSession.sessionId]: true,
            }));
          }

          const subjDone = updatedList.filter(
            (s) =>
              s.status === 'completed' && s.subjectId === completedSession.subjectId,
          );
          const completedIds = Array.from(new Set(subjDone.map((s) => s.targetId)));
          const bestPercent = Math.max(
            ...subjDone.map((s) => s.accuracyPercent),
            completedSession.accuracyPercent,
          );
          await syncMasteryToCloud(
            completedSession.subjectId,
            completedIds,
            bestPercent,
            subjDone.length,
          );

          // Sync to top-level shared collections (studentAttempts, studentAnswers, studentProgress, achievements)
          await syncStudentAttemptAndAnswersToCloud(
            completedSession,
            grades,
            subjDone,
          );

          const earnedXp = Math.round(completedSession.score * 20);
          await updateLearnerStats(
            earnedXp,
            completedSession.accuracyPercent === 100,
          );
        } catch (err) {
          console.error('Cloud completion sync warning (local copy saved):', err);
        }
      }
    },
    [syncedSessionIds, updateLearnerStats, user],
  );

  const handleDeleteDraft = useCallback(
    async (sessionId: string) => {
      const next = deleteLocalSession(sessionId);
      setSessions(next);
      if (user && user.emailVerified && syncedSessionIds[sessionId]) {
        try {
          await deleteCloudDraftSession(sessionId);
        } catch (err) {
          console.error('Cloud draft delete warning:', err);
        }
      }
    },
    [syncedSessionIds, user],
  );

  const handleNavigate = useCallback(
    (nextRoute: 'map' | 'catalog' | 'progress' | 'admin') => {
      if (nextRoute === 'admin') {
        window.history.pushState(null, '', '/admin');
        setRoute('admin');
        return;
      }
      if (isAdminUrlLocation()) {
        window.history.pushState(null, '', '/');
      }
      setRoute(nextRoute);
    },
    [],
  );

  // Dedicated standalone Admin Area (/admin) — completely distinct from student game shell
  if (route === 'admin') {
    if (!user || !isOwner) {
      return <AdminLoginGate onBackToStudentApp={exitAdminToStudent} />;
    }
    return (
      <AdminDashboardShell
        sessions={sessions}
        mockTimerConfig={mockTimerConfig}
        onUpdateMockTimerConfig={handleUpdateMockTimerConfig}
        onExitToStudentApp={exitAdminToStudent}
      />
    );
  }

  // Student Educational Game Shell
  return (
    <div className="min-h-screen flex flex-col bg-[#EEF4FA] text-slate-900">
      <Header activeRoute={route} onNavigate={handleNavigate} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authError && (
          <div
            role="alert"
            className="mb-6 rounded-2xl bg-rose-50 border-2 border-rose-200 px-5 py-4 text-sm text-rose-900 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          >
            <p className="font-semibold leading-relaxed">{authError}</p>
            <div className="flex items-center gap-2 shrink-0">
              {authErrorCode !== 'auth/owner-only' && (
                <button
                  type="button"
                  disabled={isSigningIn}
                  onClick={() => void signInWithGoogleRedirect()}
                  className="px-3.5 py-2 rounded-xl bg-rose-700 hover:bg-rose-800 text-white text-xs font-bold whitespace-nowrap cursor-pointer disabled:opacity-50"
                >
                  Thử đăng nhập chuyển hướng
                </button>
              )}
              <button
                type="button"
                onClick={clearAuthError}
                className="px-3 py-2 rounded-xl bg-white border border-rose-300 hover:bg-rose-100 text-rose-800 text-xs font-bold cursor-pointer"
              >
                Đóng
              </button>
            </div>
          </div>
        )}

        {route === 'map' && (
          <WorldMapHome
            sessions={sessions}
            onSelectSubject={(subjectId) => {
              setSelectedSubjectId(subjectId);
              setRoute('catalog');
            }}
            onResumeSession={handleResumeSession}
            onOpenCatalog={() => setRoute('catalog')}
            onOpenProgress={() => setRoute('progress')}
          />
        )}

        {route === 'catalog' && (
          <CatalogView
            selectedSubjectId={selectedSubjectId}
            onChangeSubject={setSelectedSubjectId}
            studyMode={studyMode}
            onChangeStudyMode={setStudyMode}
            mockTimerConfig={mockTimerConfig}
            sessions={sessions}
            shuffleOptions={shuffleOptions}
            onToggleShuffle={() => setShuffleOptions((v) => !v)}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            onStartPractice={handleStartPractice}
            onResumeSession={handleResumeSession}
            onBackToMap={() => setRoute('map')}
          />
        )}

        {route === 'practice' && activeSession && (
          <PracticeArena
            session={activeSession}
            soundEnabled={soundEnabled}
            onToggleSound={handleToggleSound}
            onUpdateSession={handleUpdateSession}
            onSaveAndExit={handleSaveAndExit}
            onFinishSession={handleFinishSession}
          />
        )}

        {route === 'summary' && activeSession && (
          <SummaryView
            session={activeSession}
            soundEnabled={soundEnabled}
            onRetryWrongOnly={(wrongIds) =>
              handleStartPractice({
                mode: activeSession.mode,
                studyMode: 'practice',
                subjectId: activeSession.subjectId,
                targetId: activeSession.targetId,
                targetTitle: `Ôn lại câu sai — ${activeSession.targetTitle}`,
                questionIds: wrongIds,
              })
            }
            onRetryAll={(overrideStudyMode) => {
              const nextStudyMode = overrideStudyMode ?? activeSession.studyMode ?? 'practice';
              const prevLimitMins = activeSession.timeLimitSeconds
                ? Math.round(activeSession.timeLimitSeconds / 60)
                : undefined;
              handleStartPractice({
                mode: activeSession.mode,
                studyMode: nextStudyMode,
                durationMinutes: prevLimitMins,
                subjectId: activeSession.subjectId,
                targetId: activeSession.targetId,
                targetTitle: activeSession.targetTitle,
                questionIds: activeSession.questionIds,
              });
            }}
            onBackToCatalog={() => {
              setSelectedSubjectId(activeSession.subjectId);
              setRoute('catalog');
            }}
            onBackToMap={() => setRoute('map')}
          />
        )}

        {route === 'progress' && (
          <ProgressView
            sessions={sessions}
            onResumeSession={handleResumeSession}
            onViewCompletedSummary={(completedSession) => {
              setSelectedSubjectId(completedSession.subjectId);
              setActiveSession(completedSession);
              setRoute('summary');
            }}
            onDeleteDraft={handleDeleteDraft}
            onOpenCatalog={() => setRoute('catalog')}
          />
        )}
      </main>

      <Footer onNavigate={handleNavigate} />
    </div>
  );
};

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <SharedCurriculumProvider>
          <AppShell />
        </SharedCurriculumProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
