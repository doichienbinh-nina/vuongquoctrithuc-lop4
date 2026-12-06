import React, { useEffect, useMemo, useState, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Save,
  Send,
  Volume2,
  VolumeX,
  AlertCircle,
  Flag,
  Timer,
  AlertTriangle,
  ShieldAlert,
  HelpCircle,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { getQuestionTypeLabel } from '../../data/questionBank';
import { useSharedCurriculum } from '../../firebase/sharedCurriculumContext';
import {
  MultipleChoiceAnswer,
  QuestionGradeResult,
  SavedSession,
  UserAnswer,
} from '../../types/curriculum';
import { gradeQuestion, hasAttemptedQuestion } from '../../utils/gradingEngine';
import {
  playCorrectSound,
  playLowTimeWarningSound,
  playPartialSound,
  playWrongSound,
} from '../../utils/soundEffects';
import { QuestionRenderer } from '../practice/QuestionRenderer';
import { HintAndRubricDeck } from '../practice/HintAndRubricDeck';

interface PracticeArenaProps {
  session: SavedSession;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onUpdateSession: (next: SavedSession) => void;
  onSaveAndExit: (session: SavedSession) => Promise<void>;
  onFinishSession: (
    completedSession: SavedSession,
    grades: Record<string, QuestionGradeResult>,
  ) => Promise<void>;
}

function formatTimer(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const PracticeArena: React.FC<PracticeArenaProps> = ({
  session,
  soundEnabled,
  onToggleSound,
  onUpdateSession,
  onSaveAndExit,
  onFinishSession,
}) => {
  const isMockExam = session.studyMode === 'mock_exam';
  const timeLimitSeconds = isMockExam ? (session.timeLimitSeconds ?? 2400) : null;

  const [elapsed, setElapsed] = useState(session.elapsedSeconds);
  const [saveNotice, setSaveNotice] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);

  const hasAutoSubmittedRef = useRef(false);
  const warnedLowRef = useRef(false);
  const warnedCriticalRef = useRef(false);

  // Reset local timer/warning refs if session changes
  useEffect(() => {
    setElapsed(session.elapsedSeconds);
    setShowSubmitConfirm(false);
    setSaveNotice(null);
    hasAutoSubmittedRef.current = false;
    warnedLowRef.current = false;
    warnedCriticalRef.current = false;
  }, [session.sessionId]);

  const { questionMap, getSubjectMetaById: getSubjectMeta } = useSharedCurriculum();
  void getSubjectMeta;
  const questions = useMemo(
    () =>
      session.questionIds
        .map((id) => questionMap[id])
        .filter((q): q is NonNullable<typeof q> => Boolean(q)),
    [questionMap, session.questionIds],
  );

  const flaggedSet = useMemo(
    () => new Set(session.flaggedQuestionIds ?? []),
    [session.flaggedQuestionIds],
  );

  const currentQuestion = questions[session.currentIndex] ?? questions[0];
  const currentAnswer = currentQuestion
    ? session.answers[currentQuestion.id]
    : undefined;
  const isCurrentChecked =
    !isMockExam && currentQuestion
      ? Boolean(session.checkedMap[currentQuestion.id])
      : false;
  const isCurrentFlagged = currentQuestion
    ? flaggedSet.has(currentQuestion.id)
    : false;
  const currentHintLevel = currentQuestion
    ? session.hintLevels[currentQuestion.id] ?? 0
    : 0;

  // Live per-question grades for all checked questions (only used in practice mode)
  const checkedGrades = useMemo(() => {
    if (isMockExam) return {} as Record<string, QuestionGradeResult>;
    const map: Record<string, QuestionGradeResult> = {};
    for (const q of questions) {
      if (session.checkedMap[q.id]) {
        map[q.id] = gradeQuestion(q, session.answers[q.id]);
      }
    }
    return map;
  }, [isMockExam, questions, session.answers, session.checkedMap]);

  const currentGrade = currentQuestion
    ? checkedGrades[currentQuestion.id]
    : undefined;

  const canUnlockHint =
    !isMockExam && currentQuestion
      ? isCurrentChecked || hasAttemptedQuestion(currentQuestion, currentAnswer)
      : false;

  // Remaining time & low-time warning thresholds for Mock Exam mode
  const remainingSeconds =
    timeLimitSeconds !== null ? Math.max(0, timeLimitSeconds - elapsed) : null;
  const lowWarnThreshold =
    timeLimitSeconds !== null
      ? Math.min(300, Math.max(60, Math.floor(timeLimitSeconds * 0.2)))
      : 0;
  const isCriticalTime =
    isMockExam && remainingSeconds !== null && remainingSeconds > 0 && remainingSeconds <= 60;
  const isLowTime =
    isMockExam &&
    remainingSeconds !== null &&
    remainingSeconds > 0 &&
    remainingSeconds <= lowWarnThreshold;

  // Live timer (pauses once submitting)
  useEffect(() => {
    const interval = window.setInterval(() => {
      setElapsed((prev) => {
        if (timeLimitSeconds !== null && prev >= timeLimitSeconds) {
          return timeLimitSeconds;
        }
        return prev + 1;
      });
    }, 1000);
    return () => window.clearInterval(interval);
  }, [timeLimitSeconds]);

  // Low-time sound warning trigger (once at low threshold, once at 60s)
  useEffect(() => {
    if (!isMockExam || remainingSeconds === null) return;
    if (remainingSeconds <= 60 && remainingSeconds > 0 && !warnedCriticalRef.current) {
      warnedCriticalRef.current = true;
      warnedLowRef.current = true;
      playLowTimeWarningSound(soundEnabled);
    } else if (
      remainingSeconds <= lowWarnThreshold &&
      remainingSeconds > 60 &&
      !warnedLowRef.current
    ) {
      warnedLowRef.current = true;
      playLowTimeWarningSound(soundEnabled);
    }
  }, [isMockExam, lowWarnThreshold, remainingSeconds, soundEnabled]);

  const handleChangeAnswer = useCallback(
    (nextAnswer: UserAnswer) => {
      if (!currentQuestion || (!isMockExam && isCurrentChecked)) return;
      onUpdateSession({
        ...session,
        answers: { ...session.answers, [currentQuestion.id]: nextAnswer },
        elapsedSeconds: elapsed,
        updatedAtIso: new Date().toISOString(),
      });
    },
    [currentQuestion, elapsed, isCurrentChecked, isMockExam, onUpdateSession, session],
  );

  const handleToggleFlagCurrent = useCallback(() => {
    if (!currentQuestion) return;
    const currentFlags = session.flaggedQuestionIds ?? [];
    const exists = currentFlags.includes(currentQuestion.id);
    const nextFlags = exists
      ? currentFlags.filter((id) => id !== currentQuestion.id)
      : [...currentFlags, currentQuestion.id];

    onUpdateSession({
      ...session,
      flaggedQuestionIds: nextFlags,
      elapsedSeconds: elapsed,
      updatedAtIso: new Date().toISOString(),
    });
  }, [currentQuestion, elapsed, onUpdateSession, session]);

  const handleCheckCurrent = useCallback(() => {
    if (isMockExam || !currentQuestion || isCurrentChecked) return;
    const grade = gradeQuestion(currentQuestion, session.answers[currentQuestion.id]);
    if (grade.status === 'correct') {
      playCorrectSound(soundEnabled);
    } else if (grade.status === 'partial') {
      playPartialSound(soundEnabled);
    } else {
      playWrongSound(soundEnabled);
    }

    onUpdateSession({
      ...session,
      checkedMap: { ...session.checkedMap, [currentQuestion.id]: true },
      elapsedSeconds: elapsed,
      updatedAtIso: new Date().toISOString(),
    });
  }, [
    currentQuestion,
    elapsed,
    isCurrentChecked,
    isMockExam,
    onUpdateSession,
    session,
    soundEnabled,
  ]);

  const handleUnlockNextHint = useCallback(() => {
    if (isMockExam || !currentQuestion || !canUnlockHint) return;
    const nextLevel = Math.min(3, currentHintLevel + 1);
    onUpdateSession({
      ...session,
      hintLevels: { ...session.hintLevels, [currentQuestion.id]: nextLevel },
      elapsedSeconds: elapsed,
      updatedAtIso: new Date().toISOString(),
    });
  }, [
    canUnlockHint,
    currentHintLevel,
    currentQuestion,
    elapsed,
    isMockExam,
    onUpdateSession,
    session,
  ]);

  const goToIndex = useCallback(
    (idx: number) => {
      const clamped = Math.max(0, Math.min(questions.length - 1, idx));
      setShowSubmitConfirm(false);
      onUpdateSession({
        ...session,
        currentIndex: clamped,
        elapsedSeconds: elapsed,
        updatedAtIso: new Date().toISOString(),
      });
    },
    [elapsed, onUpdateSession, questions.length, session],
  );

  const handleFinishAll = useCallback(
    async (byTimeout = false) => {
      setIsSaving(true);
      setShowSubmitConfirm(false);
      const allGrades: Record<string, QuestionGradeResult> = {};
      const allChecked: Record<string, boolean> = {};
      let totalScore = 0;
      let totalMax = 0;
      const wrongIds: string[] = [];

      for (const q of questions) {
        const g = gradeQuestion(q, session.answers[q.id]);
        allGrades[q.id] = g;
        allChecked[q.id] = true;
        totalScore += g.earnedPoints;
        totalMax += g.maxPoints;
        if (g.status !== 'correct') {
          wrongIds.push(q.id);
        }
      }

      const accuracyPercent =
        totalMax > 0 ? Math.round((totalScore / totalMax) * 100) : 0;

      const finalElapsed =
        timeLimitSeconds !== null ? Math.min(elapsed, timeLimitSeconds) : elapsed;

      const completedSession: SavedSession = {
        ...session,
        status: 'completed',
        checkedMap: allChecked,
        score: Math.round(totalScore * 100) / 100,
        maxScore: Math.round(totalMax * 100) / 100,
        accuracyPercent,
        wrongQuestionIds: wrongIds,
        elapsedSeconds: finalElapsed,
        submittedByTimeout: byTimeout,
        updatedAtIso: new Date().toISOString(),
      };

      try {
        await onFinishSession(completedSession, allGrades);
      } finally {
        setIsSaving(false);
      }
    },
    [elapsed, onFinishSession, questions, session, timeLimitSeconds],
  );

  // Auto-submit when countdown hits 00:00 in Mock Exam mode
  useEffect(() => {
    if (
      isMockExam &&
      remainingSeconds === 0 &&
      !hasAutoSubmittedRef.current &&
      questions.length > 0
    ) {
      hasAutoSubmittedRef.current = true;
      void handleFinishAll(true);
    }
  }, [handleFinishAll, isMockExam, questions.length, remainingSeconds]);

  const handleRequestSubmit = () => {
    if (isMockExam) {
      setShowSubmitConfirm(true);
    } else {
      void handleFinishAll(false);
    }
  };

  const handleSavePauseClick = async () => {
    setIsSaving(true);
    setSaveNotice(null);
    const snapshot: SavedSession = {
      ...session,
      elapsedSeconds: elapsed,
      updatedAtIso: new Date().toISOString(),
    };
    try {
      await onSaveAndExit(snapshot);
      setSaveNotice('Đã lưu tiến độ bài làm!');
    } finally {
      setIsSaving(false);
    }
  };

  // Unanswered and flagged indices for quick jump
  const unansweredIndices = useMemo(() => {
    const indices: number[] = [];
    questions.forEach((q, idx) => {
      if (!hasAttemptedQuestion(q, session.answers[q.id])) {
        indices.push(idx);
      }
    });
    return indices;
  }, [questions, session.answers]);

  const flaggedIndices = useMemo(() => {
    const indices: number[] = [];
    questions.forEach((q, idx) => {
      if (flaggedSet.has(q.id)) {
        indices.push(idx);
      }
    });
    return indices;
  }, [flaggedSet, questions]);

  const jumpToNextUnanswered = useCallback(() => {
    if (unansweredIndices.length === 0) return;
    const afterCurrent = unansweredIndices.find((idx) => idx > session.currentIndex);
    goToIndex(afterCurrent !== undefined ? afterCurrent : unansweredIndices[0]);
  }, [goToIndex, session.currentIndex, unansweredIndices]);

  const jumpToNextFlagged = useCallback(() => {
    if (flaggedIndices.length === 0) return;
    const afterCurrent = flaggedIndices.find((idx) => idx > session.currentIndex);
    goToIndex(afterCurrent !== undefined ? afterCurrent : flaggedIndices[0]);
  }, [flaggedIndices, goToIndex, session.currentIndex]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable);

      if (isTyping) {
        if (
          !isMockExam &&
          e.key === 'Enter' &&
          target.tagName === 'INPUT' &&
          !isCurrentChecked
        ) {
          e.preventDefault();
          handleCheckCurrent();
        }
        return;
      }

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        goToIndex(session.currentIndex + 1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        goToIndex(session.currentIndex - 1);
        return;
      }
      if (isMockExam && e.key.toLowerCase() === 'f') {
        e.preventDefault();
        handleToggleFlagCurrent();
        return;
      }
      if (
        !isMockExam &&
        e.key.toLowerCase() === 'h' &&
        canUnlockHint &&
        currentHintLevel < 3
      ) {
        e.preventDefault();
        handleUnlockNextHint();
        return;
      }
      if (e.key === 'Enter') {
        e.preventDefault();
        if (isMockExam) {
          if (session.currentIndex < questions.length - 1) {
            goToIndex(session.currentIndex + 1);
          }
        } else if (!isCurrentChecked) {
          handleCheckCurrent();
        } else if (session.currentIndex < questions.length - 1) {
          goToIndex(session.currentIndex + 1);
        }
        return;
      }

      // Multiple-choice quick keys (1-4 or A-D)
      if (currentQuestion?.type === 'multiple_choice' && (isMockExam || !isCurrentChecked)) {
        const keyLower = e.key.toLowerCase();
        const keyMap: Record<string, number> = {
          '1': 0,
          '2': 1,
          '3': 2,
          '4': 3,
          a: 0,
          b: 1,
          c: 2,
          d: 3,
        };
        const optIdx = keyMap[keyLower];
        if (optIdx !== undefined) {
          const order =
            session.optionOrderMap[currentQuestion.id] ??
            currentQuestion.options.map((o) => o.id);
          const chosenId = order[optIdx];
          if (chosenId) {
            e.preventDefault();
            handleChangeAnswer({
              kind: 'multiple_choice',
              selectedOptionId: chosenId,
            } as MultipleChoiceAnswer);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    canUnlockHint,
    currentHintLevel,
    currentQuestion,
    goToIndex,
    handleChangeAnswer,
    handleCheckCurrent,
    handleToggleFlagCurrent,
    handleUnlockNextHint,
    isCurrentChecked,
    isMockExam,
    questions.length,
    session.currentIndex,
    session.optionOrderMap,
  ]);

  if (!currentQuestion) {
    return null;
  }

  const subject = getSubjectMeta(session.subjectId);
  const answeredCount = questions.length - unansweredIndices.length;

  return (
    <div className="space-y-5">
      {/* Top Bar — Visually Distinct between Practice Mode & Mock Exam Arena */}
      <div
        className={`game-surface rounded-2xl p-4 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
          isMockExam ? 'border-amber-400 bg-gradient-to-r from-amber-50/70 via-white to-white' : ''
        }`}
      >
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
            <span
              className={`inline-flex items-center gap-1.5 ${
                isMockExam ? 'text-amber-800' : 'text-sky-800'
              }`}
            >
              {isMockExam ? (
                <Trophy className="w-4 h-4 text-amber-600" />
              ) : (
                <Sparkles className="w-4 h-4 text-sky-600" />
              )}
              <span>{isMockExam ? 'Đấu trường thi thử' : 'Chế độ luyện tập'}</span>
            </span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-700">{subject.name}</span>
            <span className="text-slate-400">·</span>
            <span className="text-slate-600">
              {session.shuffleOptions ? 'Đã đảo đáp án' : 'Thứ tự đáp án gốc'}
            </span>
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950">
            {session.targetTitle}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {/* Timer: Countdown in Mock Exam vs Count-up in Practice */}
          {isMockExam && remainingSeconds !== null ? (
            <div
              className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 font-mono text-base font-extrabold tabular-nums transition-colors ${
                isCriticalTime
                  ? 'bg-rose-600 border-rose-700 text-white animate-pulse'
                  : isLowTime
                    ? 'bg-amber-100 border-amber-500 text-amber-950'
                    : 'bg-slate-900 border-slate-900 text-white'
              }`}
              title="Thời gian còn lại của bài thi thử"
            >
              <Timer className="w-5 h-5" />
              <span>Còn {formatTimer(remainingSeconds)}</span>
            </div>
          ) : (
            <div
              className="inline-flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 border border-slate-300 text-slate-900 font-mono text-sm font-bold tabular-nums"
              title="Không giới hạn thời gian"
            >
              <Clock className="w-4 h-4 text-sky-700" />
              <span>{formatTimer(elapsed)}</span>
            </div>
          )}

          <button
            type="button"
            onClick={onToggleSound}
            aria-label={soundEnabled ? 'Tắt âm thanh' : 'Bật âm thanh'}
            className="inline-flex items-center justify-center w-11 h-11 rounded-xl border-2 border-slate-300 bg-white text-slate-800 hover:bg-slate-50 cursor-pointer"
          >
            {soundEnabled ? (
              <Volume2 className="w-5 h-5 text-emerald-700" />
            ) : (
              <VolumeX className="w-5 h-5 text-slate-500" />
            )}
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={() => void handleSavePauseClick()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-bold whitespace-nowrap cursor-pointer disabled:opacity-60"
          >
            <Save className="w-4 h-4" />
            <span>Lưu & tạm dừng</span>
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleRequestSubmit}
            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm font-bold whitespace-nowrap cursor-pointer disabled:opacity-60 ${
              isMockExam
                ? 'bg-amber-600 hover:bg-amber-700 game-btn-amber'
                : 'bg-emerald-600 hover:bg-emerald-700 game-btn-emerald'
            }`}
          >
            <Send className="w-4 h-4" />
            <span>
              {isMockExam
                ? `Nộp bài thi (${answeredCount}/${questions.length})`
                : `Nộp bài (${answeredCount}/${questions.length})`}
            </span>
          </button>
        </div>
      </div>

      {/* Low-Time Warning Banner (Mock Exam Only) */}
      {isMockExam && isLowTime && remainingSeconds !== null && (
        <div
          role="alert"
          className={`rounded-2xl px-5 py-4 border-2 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
            isCriticalTime
              ? 'bg-rose-50 border-rose-500 text-rose-950'
              : 'bg-amber-50 border-amber-400 text-amber-950'
          }`}
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className={`w-6 h-6 shrink-0 mt-0.5 ${
                isCriticalTime ? 'text-rose-600' : 'text-amber-600'
              }`}
            />
            <div className="text-sm sm:text-base">
              <p className="font-extrabold">
                {isCriticalTime
                  ? `Cảnh báo khẩn: Chỉ còn ${formatTimer(remainingSeconds)} trước khi hết giờ!`
                  : `Sắp hết thời gian làm bài (còn ${formatTimer(remainingSeconds)}).`}
              </p>
              <p className="font-medium mt-0.5">
                Hãy rà soát nhanh các câu chưa làm hoặc câu đã đánh dấu xem lại. Hệ thống sẽ tự động nộp bài khi đồng hồ về 00:00.
              </p>
            </div>
          </div>
          {unansweredIndices.length > 0 && (
            <button
              type="button"
              onClick={jumpToNextUnanswered}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-white border-2 border-slate-300 hover:bg-slate-50 text-slate-900 text-sm font-bold whitespace-nowrap cursor-pointer shrink-0"
            >
              <span>Đến câu chưa làm ({unansweredIndices.length})</span>
            </button>
          )}
        </div>
      )}

      {/* Inline Submit Confirmation Panel (Mock Exam Only — replaces window.confirm) */}
      {isMockExam && showSubmitConfirm && (
        <div
          role="region"
          aria-label="Xác nhận nộp bài thi thử"
          className="rounded-2xl bg-white border-2 border-amber-500 shadow-md p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-950">
                Xác nhận nộp bài Đấu trường thi thử?
              </h2>
              <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                Con đã trả lời{' '}
                <strong className="text-slate-950">
                  {answeredCount}/{questions.length}
                </strong>{' '}
                câu hỏi
                {unansweredIndices.length > 0 ? (
                  <>
                    , còn{' '}
                    <strong className="text-rose-700">
                      {unansweredIndices.length} câu chưa làm
                    </strong>
                  </>
                ) : (
                  ' (đã hoàn thành tất cả các câu)'
                )}
                {flaggedIndices.length > 0 ? (
                  <>
                    {' '}
                    và{' '}
                    <strong className="text-amber-700">
                      {flaggedIndices.length} câu đang đánh dấu xem lại
                    </strong>
                  </>
                ) : null}
                . Sau khi nộp bài, hệ thống sẽ chấm điểm và công bố đáp án chi tiết.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {unansweredIndices.length > 0 && (
              <button
                type="button"
                onClick={jumpToNextUnanswered}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-50 border-2 border-rose-300 hover:bg-rose-100 text-rose-900 text-sm font-bold cursor-pointer"
              >
                <HelpCircle className="w-4 h-4" />
                <span>Quay lại câu chưa làm</span>
              </button>
            )}
            {flaggedIndices.length > 0 && (
              <button
                type="button"
                onClick={jumpToNextFlagged}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-amber-50 border-2 border-amber-300 hover:bg-amber-100 text-amber-900 text-sm font-bold cursor-pointer"
              >
                <Flag className="w-4 h-4" />
                <span>Xem câu đánh dấu ({flaggedIndices.length})</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setShowSubmitConfirm(false)}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white border-2 border-slate-300 hover:bg-slate-50 text-slate-800 text-sm font-bold cursor-pointer"
            >
              <span>Tiếp tục làm bài</span>
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={() => void handleFinishAll(false)}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold game-btn-emerald cursor-pointer disabled:opacity-60"
            >
              <Send className="w-4 h-4" />
              <span>Xác nhận nộp bài ngay</span>
            </button>
          </div>
        </div>
      )}

      {saveNotice && (
        <div className="rounded-xl bg-emerald-50 border-2 border-emerald-300 px-4 py-3 text-sm font-bold text-emerald-900">
          {saveNotice}
        </div>
      )}

      {/* Question Navigator Strip */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
        {questions.map((q, idx) => {
          const isCurrent = idx === session.currentIndex;
          const g = checkedGrades[q.id];
          const attempted = hasAttemptedQuestion(q, session.answers[q.id]);
          const flagged = flaggedSet.has(q.id);

          let style = 'bg-white border-slate-300 text-slate-800 hover:border-sky-500';
          if (!isMockExam && g) {
            if (g.status === 'correct') {
              style = 'bg-emerald-600 border-emerald-700 text-white';
            } else if (g.status === 'partial') {
              style = 'bg-amber-500 border-amber-600 text-white';
            } else {
              style = 'bg-rose-600 border-rose-700 text-white';
            }
          } else if (isMockExam && flagged) {
            style = attempted
              ? 'bg-amber-100 border-amber-500 text-amber-950'
              : 'bg-amber-50 border-amber-500 text-amber-900';
          } else if (attempted) {
            style = 'bg-sky-100 border-sky-500 text-sky-950';
          }

          return (
            <button
              key={q.id}
              type="button"
              onClick={() => goToIndex(idx)}
              className={`relative min-w-[46px] h-11 px-3 rounded-xl border-2 font-mono text-sm font-bold tabular-nums transition-all shrink-0 cursor-pointer ${style} ${
                isCurrent ? 'ring-2 ring-offset-2 ring-sky-600' : ''
              }`}
              title={
                isMockExam
                  ? `Câu ${idx + 1}${attempted ? ' — Đã làm' : ' — Chưa làm'}${flagged ? ' — Đánh dấu xem lại' : ''}`
                  : `Câu ${idx + 1}`
              }
            >
              <span>{idx + 1}</span>
              {isMockExam && flagged && (
                <span
                  aria-label="Đã đánh dấu xem lại"
                  className="absolute -top-1.5 -right-1.5 w-4 h-4 rounded-full bg-amber-500 text-white flex items-center justify-center shadow-xs"
                >
                  <Flag className="w-2.5 h-2.5 fill-current" />
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Main Two-Zone Educational Stage */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Zone (~66%): Interactive Question Stage */}
        <div className="lg:col-span-8 space-y-5">
          <div className="game-surface rounded-3xl p-6 sm:p-8 space-y-6">
            {/* Question Header Metadata */}
            <div className="flex flex-wrap items-center justify-between gap-3 pb-3.5 border-b-2 border-slate-100">
              <div className="text-sm sm:text-base font-bold text-slate-700">
                Câu {session.currentIndex + 1}/{questions.length} ·{' '}
                {getQuestionTypeLabel(currentQuestion.type)}
              </div>

              <div className="flex items-center gap-3">
                {isMockExam && (
                  <button
                    type="button"
                    onClick={handleToggleFlagCurrent}
                    className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 text-sm font-bold transition-colors cursor-pointer ${
                      isCurrentFlagged
                        ? 'bg-amber-100 border-amber-500 text-amber-950'
                        : 'bg-white border-slate-300 text-slate-700 hover:border-amber-400 hover:text-amber-900'
                    }`}
                  >
                    <Flag
                      className={`w-4 h-4 ${
                        isCurrentFlagged ? 'text-amber-600 fill-amber-500' : 'text-slate-500'
                      }`}
                    />
                    <span>{isCurrentFlagged ? 'Đã đánh dấu xem lại' : 'Đánh dấu xem lại'}</span>
                  </button>
                )}

                <div className="font-mono text-sm sm:text-base font-extrabold text-sky-800 tabular-nums">
                  {currentQuestion.points} điểm
                </div>
              </div>
            </div>

            {/* Optional Reading Passage */}
            {currentQuestion.contextPassage && (
              <div className="rounded-2xl bg-amber-50/70 border-2 border-amber-200 p-5 sm:p-6 text-base sm:text-lg text-slate-900 leading-relaxed whitespace-pre-line">
                {currentQuestion.contextPassage}
              </div>
            )}

            {/* Optional Textbook Figure / Map */}
            {currentQuestion.imageUrl && (
              <figure className="rounded-2xl bg-slate-50 border-2 border-slate-200 p-4 flex flex-col items-center gap-2.5">
                <img
                  src={currentQuestion.imageUrl}
                  alt={currentQuestion.imageCaption ?? 'Hình minh họa câu hỏi'}
                  className="max-h-[400px] w-auto max-w-full rounded-xl object-contain border border-slate-300 bg-white"
                />
                {currentQuestion.imageCaption && (
                  <figcaption className="text-sm font-medium text-slate-700 text-center">
                    {currentQuestion.imageCaption}
                  </figcaption>
                )}
              </figure>
            )}

            {/* Optional Geometric Angle SVG Diagram */}
            {currentQuestion.angleDiagram && (() => {
              const { vertex, ray1, ray2, degrees } = currentQuestion.angleDiagram;
              const cx = degrees >= 150 ? 140 : degrees >= 110 ? 125 : 70;
              const cy = 128;
              const len = 96;
              const rad = (degrees * Math.PI) / 180;
              const x1 = cx + len;
              const y1 = cy;
              const x2 = cx + len * Math.cos(rad);
              const y2 = cy - len * Math.sin(rad);
              const arcR = 30;
              const ax1 = cx + arcR;
              const ay1 = cy;
              const ax2 = cx + arcR * Math.cos(rad);
              const ay2 = cy - arcR * Math.sin(rad);
              const largeArc = degrees > 180 ? 1 : 0;

              return (
                <figure className="rounded-2xl bg-slate-50 border-2 border-slate-200 p-4 flex flex-col items-center gap-2">
                  <svg
                    viewBox="0 0 280 160"
                    className="w-full max-w-[320px] h-auto"
                    role="img"
                    aria-label={`Hình vẽ góc đỉnh ${vertex}, cạnh ${vertex}${ray1} và ${vertex}${ray2}`}
                  >
                    <defs>
                      <marker
                        id="angle-arrow"
                        markerWidth="8"
                        markerHeight="8"
                        refX="6"
                        refY="3"
                        orient="auto"
                      >
                        <path d="M0,0 L7,3 L0,6 Z" fill="#0369a1" />
                      </marker>
                    </defs>
                    {degrees === 90 ? (
                      <path
                        d={`M ${cx + 22} ${cy} L ${cx + 22} ${cy - 22} L ${cx} ${cy - 22}`}
                        fill="none"
                        stroke="#d97706"
                        strokeWidth="2.8"
                      />
                    ) : (
                      <path
                        d={`M ${ax1} ${ay1} A ${arcR} ${arcR} 0 ${largeArc} 0 ${ax2} ${ay2}`}
                        fill="none"
                        stroke="#d97706"
                        strokeWidth="2.8"
                      />
                    )}
                    <line
                      x1={cx}
                      y1={cy}
                      x2={x1}
                      y2={y1}
                      stroke="#0369a1"
                      strokeWidth="3.2"
                      markerEnd="url(#angle-arrow)"
                    />
                    <line
                      x1={cx}
                      y1={cy}
                      x2={x2}
                      y2={y2}
                      stroke="#0369a1"
                      strokeWidth="3.2"
                      markerEnd="url(#angle-arrow)"
                    />
                    <circle cx={cx} cy={cy} r="4.5" fill="#0f172a" />
                    <text
                      x={cx}
                      y={cy + 22}
                      textAnchor="middle"
                      className="fill-slate-950 font-bold text-base"
                    >
                      {vertex}
                    </text>
                    <text
                      x={x1 + 12}
                      y={y1 + 5}
                      textAnchor="start"
                      className="fill-sky-900 font-bold text-base"
                    >
                      {ray1}
                    </text>
                    <text
                      x={degrees >= 170 ? x2 - 14 : x2 + (Math.cos(rad) < 0 ? -12 : 10)}
                      y={degrees >= 170 ? y2 + 5 : y2 - 8}
                      textAnchor={Math.cos(rad) < -0.2 ? 'end' : 'start'}
                      className="fill-sky-900 font-bold text-base"
                    >
                      {ray2}
                    </text>
                  </svg>
                  <figcaption className="text-sm font-medium text-slate-700">
                    Hình vẽ góc đỉnh {vertex}, cạnh {vertex}
                    {ray1} và {vertex}
                    {ray2}
                  </figcaption>
                </figure>
              );
            })()}

            {/* Prompt */}
            <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950 leading-snug whitespace-pre-line">
              {currentQuestion.prompt}
            </h2>

            {/* Interactive Format Renderer (Always editable and unrevealed in Mock Exam mode) */}
            <QuestionRenderer
              question={currentQuestion}
              answer={currentAnswer}
              optionOrder={session.optionOrderMap[currentQuestion.id]}
              isChecked={isMockExam ? false : isCurrentChecked}
              gradeResult={isMockExam ? undefined : currentGrade}
              onChangeAnswer={handleChangeAnswer}
            />

            {/* Immediate Feedback Banner after checking (Practice Mode Only) */}
            {!isMockExam && isCurrentChecked && currentGrade && (
              <div
                className={`rounded-2xl p-4 sm:p-5 border-2 flex items-start gap-3 ${
                  currentGrade.status === 'correct'
                    ? 'bg-emerald-50 border-emerald-400 text-emerald-950'
                    : currentGrade.status === 'partial'
                      ? 'bg-amber-50 border-amber-400 text-amber-950'
                      : 'bg-rose-50 border-rose-400 text-rose-950'
                }`}
              >
                {currentGrade.status === 'correct' ? (
                  <CheckCircle2 className="w-6 h-6 text-emerald-700 shrink-0 mt-0.5" />
                ) : (
                  <AlertCircle
                    className={`w-6 h-6 shrink-0 mt-0.5 ${
                      currentGrade.status === 'partial'
                        ? 'text-amber-700'
                        : 'text-rose-700'
                    }`}
                  />
                )}
                <div className="space-y-1 text-base">
                  <p className="font-extrabold">
                    {currentGrade.status === 'correct'
                      ? 'Chính xác hoàn toàn'
                      : currentGrade.status === 'partial'
                        ? 'Đạt một phần điểm'
                        : 'Cần xem lại câu này'}{' '}
                    ({currentGrade.earnedPoints}/{currentGrade.maxPoints} điểm)
                  </p>
                  <p className="text-sm sm:text-base font-medium">
                    {currentGrade.summaryFeedback}
                  </p>
                </div>
              </div>
            )}

            {/* Action Footer Controls */}
            <div className="pt-5 border-t-2 border-slate-100 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                disabled={session.currentIndex === 0}
                onClick={() => goToIndex(session.currentIndex - 1)}
                className="inline-flex items-center gap-2 min-h-[46px] px-5 py-2.5 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm sm:text-base font-bold disabled:opacity-40 cursor-pointer"
              >
                <ArrowLeft className="w-4 h-4" />
                <span>Câu trước</span>
              </button>

              <div className="flex flex-wrap items-center gap-3">
                {!isMockExam && !isCurrentChecked && (
                  <button
                    type="button"
                    onClick={handleCheckCurrent}
                    className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm sm:text-base font-bold game-btn-primary cursor-pointer"
                  >
                    <CheckCircle2 className="w-5 h-5" />
                    <span>Kiểm tra câu này</span>
                  </button>
                )}

                {session.currentIndex < questions.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => goToIndex(session.currentIndex + 1)}
                    className="inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-sm sm:text-base font-bold cursor-pointer"
                  >
                    <span>Câu tiếp theo</span>
                    <ArrowRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSaving}
                    onClick={handleRequestSubmit}
                    className={`inline-flex items-center gap-2 min-h-[46px] px-6 py-2.5 rounded-xl text-white text-sm sm:text-base font-bold cursor-pointer disabled:opacity-60 ${
                      isMockExam
                        ? 'bg-amber-600 hover:bg-amber-700 game-btn-amber'
                        : 'bg-emerald-600 hover:bg-emerald-700 game-btn-emerald'
                    }`}
                  >
                    <Send className="w-4 h-4" />
                    <span>
                      {isMockExam
                        ? 'Nộp bài & Công bố kết quả'
                        : 'Hoàn thành & Xem tổng kết'}
                    </span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Right Zone (~34%): Practice Hint/Rubric Deck OR Mock Exam Control Panel */}
        <aside className="lg:col-span-4 space-y-5">
          {!isMockExam ? (
            <HintAndRubricDeck
              question={currentQuestion}
              canUnlockHint={canUnlockHint}
              unlockedHintLevel={currentHintLevel}
              isChecked={isCurrentChecked}
              gradeResult={currentGrade}
              onUnlockNextHint={handleUnlockNextHint}
            />
          ) : (
            <div className="game-surface rounded-3xl p-5 sm:p-6 space-y-5 border-amber-300">
              <div className="space-y-1">
                <h3 className="font-display text-lg font-extrabold text-slate-950 flex items-center gap-2">
                  <Trophy className="w-5 h-5 text-amber-600" />
                  <span>Phiếu theo dõi bài thi thử</span>
                </h3>
                <p className="text-sm text-slate-600 leading-relaxed">
                  Đáp án và hướng dẫn giải được ẩn trong giờ làm bài và sẽ công bố ngay sau khi nộp bài hoặc hết giờ.
                </p>
              </div>

              {/* Progress Counters */}
              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-sky-50 border border-sky-200 p-3">
                  <p className="font-mono text-2xl font-extrabold text-sky-900 tabular-nums">
                    {answeredCount}
                  </p>
                  <p className="text-xs font-bold text-slate-700 mt-0.5">Đã làm</p>
                </div>
                <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3">
                  <p className="font-mono text-2xl font-extrabold text-slate-900 tabular-nums">
                    {unansweredIndices.length}
                  </p>
                  <p className="text-xs font-bold text-slate-700 mt-0.5">Chưa làm</p>
                </div>
                <div className="rounded-2xl bg-amber-50 border border-amber-300 p-3">
                  <p className="font-mono text-2xl font-extrabold text-amber-900 tabular-nums">
                    {flaggedIndices.length}
                  </p>
                  <p className="text-xs font-bold text-amber-900 mt-0.5">Xem lại</p>
                </div>
              </div>

              {/* Quick Navigation Actions */}
              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={unansweredIndices.length === 0}
                  onClick={jumpToNextUnanswered}
                  className="w-full inline-flex items-center justify-between px-4 py-3 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-900 text-sm font-bold disabled:opacity-45 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <HelpCircle className="w-4 h-4 text-sky-700" />
                    <span>Quay lại câu chưa làm</span>
                  </span>
                  <span className="font-mono text-xs font-extrabold text-slate-600 tabular-nums">
                    {unansweredIndices.length} câu
                  </span>
                </button>

                <button
                  type="button"
                  disabled={flaggedIndices.length === 0}
                  onClick={jumpToNextFlagged}
                  className="w-full inline-flex items-center justify-between px-4 py-3 rounded-xl border-2 border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-950 text-sm font-bold disabled:opacity-45 cursor-pointer"
                >
                  <span className="inline-flex items-center gap-2">
                    <Flag className="w-4 h-4 text-amber-600" />
                    <span>Đi tới câu đánh dấu xem lại</span>
                  </span>
                  <span className="font-mono text-xs font-extrabold text-amber-900 tabular-nums">
                    {flaggedIndices.length} câu
                  </span>
                </button>
              </div>

              {/* Numbered Question Grid */}
              <div className="space-y-2.5 pt-2 border-t border-slate-200">
                <p className="text-xs font-bold text-slate-600">
                  Chọn nhanh câu hỏi ({questions.length} câu)
                </p>
                <div className="grid grid-cols-5 gap-2">
                  {questions.map((q, idx) => {
                    const isCurrent = idx === session.currentIndex;
                    const attempted = hasAttemptedQuestion(q, session.answers[q.id]);
                    const flagged = flaggedSet.has(q.id);

                    let cellClass =
                      'bg-white border-slate-300 text-slate-800 hover:border-sky-500';
                    if (flagged) {
                      cellClass = attempted
                        ? 'bg-amber-100 border-amber-500 text-amber-950'
                        : 'bg-amber-50 border-amber-500 text-amber-900';
                    } else if (attempted) {
                      cellClass = 'bg-sky-100 border-sky-500 text-sky-950';
                    }

                    return (
                      <button
                        key={q.id}
                        type="button"
                        onClick={() => goToIndex(idx)}
                        className={`relative h-10 rounded-xl border-2 font-mono text-sm font-bold tabular-nums cursor-pointer ${cellClass} ${
                          isCurrent ? 'ring-2 ring-offset-1 ring-slate-900' : ''
                        }`}
                      >
                        {idx + 1}
                        {flagged && (
                          <span className="absolute -top-1 -right-1 w-3 h-3 rounded-full bg-amber-500 border border-white" />
                        )}
                      </button>
                    );
                  })}
                </div>

                {/* Clear Legend */}
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 pt-2 text-xs font-semibold text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded bg-sky-100 border border-sky-500 inline-block" />
                    Đã làm
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded bg-white border border-slate-300 inline-block" />
                    Chưa làm
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="w-3.5 h-3.5 rounded bg-amber-100 border border-amber-500 inline-block" />
                    Xem lại
                  </span>
                </div>
              </div>

              <div className="pt-2 border-t border-slate-200 text-xs font-medium text-slate-600 leading-relaxed">
                Phím tắt: <strong className="text-slate-800">← / →</strong> chuyển câu ·{' '}
                <strong className="text-slate-800">A–D / 1–4</strong> chọn đáp án ·{' '}
                <strong className="text-slate-800">F</strong> đánh dấu xem lại.
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
