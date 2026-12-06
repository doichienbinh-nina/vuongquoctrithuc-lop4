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
import { QUESTION_MAP } from './data/questionBank';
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
import { AdminFoundationView } from './components/views/AdminFoundationView';

function createSessionId(prefix: string): string {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
}

const AppShell: React.FC = () => {
  const { user, isOwner, authReady, updateLearnerStats, authError } = useAuth();
  const [route, setRoute] = useState<AppRoute>('map');
  const [selectedSubjectId, setSelectedSubjectId] = useState<SubjectId>('toan');
  const [studyMode, setStudyMode] = useState<StudyMode>('practice');
  const [mockTimerConfig, setMockTimerConfig] = useState<MockExamTimerConfig>(() =>
    loadMockExamTimerConfig(),
  );
  const [sessions, setSessions] = useState<SavedSession[]>(() =>
    loadLocalSessions().filter((s) =>
      s.questionIds.some((qId) => Boolean(QUESTION_MAP[qId])),
    ),
  );
  const [activeSession, setActiveSession] = useState<SavedSession | null>(null);
  const [syncedSessionIds, setSyncedSessionIds] = useState<Record<string, boolean>>({});
  const [shuffleOptions, setShuffleOptions] = useState<boolean>(true);
  const [soundEnabled, setSoundEnabled] = useState<boolean>(() => getSoundPreference());

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [route]);

  // Immediately kick guests or non-owner accounts out of the admin route (e.g. after sign-out)
  useEffect(() => {
    if (route === 'admin' && authReady && (!user || !isOwner)) {
      setRoute('map');
    }
  }, [authReady, isOwner, route, user]);

  const handleToggleSound = useCallback(() => {
    setSoundEnabled((prev) => {
      const next = !prev;
      setSoundPreference(next);
      return next;
    });
  }, []);

  const handleUpdateMockTimerConfig = useCallback((nextConfig: MockExamTimerConfig) => {
    setMockTimerConfig(nextConfig);
    saveMockExamTimerConfig(nextConfig);
  }, []);

  const buildOptionOrderMap = useCallback(
    (questionIds: string[], shouldShuffle: boolean): Record<string, string[]> => {
      const map: Record<string, string[]> = {};
      for (const qId of questionIds) {
        const q = QUESTION_MAP[qId];
        if (q && q.type === 'multiple_choice') {
          const ids = q.options.map((o) => o.id);
          map[qId] = shouldShuffle ? shuffleIds(ids) : ids;
        }
      }
      return map;
    },
    [],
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
        (sum, id) => sum + (QUESTION_MAP[id]?.points ?? 0),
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
    [buildOptionOrderMap, mockTimerConfig, shuffleOptions, studyMode],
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
      _grades: Record<string, QuestionGradeResult>,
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
      if (nextRoute === 'admin' && (!user || !isOwner)) {
        setRoute('map');
        return;
      }
      setRoute(nextRoute);
    },
    [isOwner, user],
  );

  return (
    <div className="min-h-screen flex flex-col bg-[#EEF4FA] text-slate-900">
      <Header activeRoute={route} onNavigate={handleNavigate} />

      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-8">
        {authError && (
          <div className="mb-6 rounded-2xl bg-rose-50 border-2 border-rose-200 px-4 py-3 text-sm font-bold text-rose-800">
            {authError}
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

        {route === 'admin' && user && isOwner && (
          <AdminFoundationView
            mockTimerConfig={mockTimerConfig}
            onUpdateMockTimerConfig={handleUpdateMockTimerConfig}
            onBackToMap={() => setRoute('map')}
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
        <AppShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
