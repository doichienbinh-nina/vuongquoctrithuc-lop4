import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  CheckCircle2,
  XCircle,
  AlertCircle,
  RotateCcw,
  Compass,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Trophy,
  Sparkles,
  Timer,
  Flag,
} from 'lucide-react';
import { getQuestionTypeLabel } from '../../data/questionBank';
import { useSharedCurriculum } from '../../firebase/sharedCurriculumContext';
import { QuestionGradeResult, SavedSession, StudyMode } from '../../types/curriculum';
import { gradeQuestion } from '../../utils/gradingEngine';
import {
  playPerfectFanfare,
  triggerPerfectFireworks,
} from '../../utils/soundEffects';

interface SummaryViewProps {
  session: SavedSession;
  soundEnabled: boolean;
  onRetryWrongOnly: (wrongIds: string[]) => void;
  onRetryAll: (overrideStudyMode?: StudyMode) => void;
  onBackToCatalog: () => void;
  onBackToMap: () => void;
}

function formatDuration(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m} phút ${s} giây` : `${s} giây`;
}

export const SummaryView: React.FC<SummaryViewProps> = ({
  session,
  soundEnabled,
  onRetryWrongOnly,
  onRetryAll,
  onBackToCatalog,
  onBackToMap,
}) => {
  const { questionMap, getSubjectMetaById: getSubjectMeta } = useSharedCurriculum();
  const [expandedSolutions, setExpandedSolutions] = useState<Record<string, boolean>>({});
  const subject = getSubjectMeta(session.subjectId);
  const isMockExam = session.studyMode === 'mock_exam';
  const isPerfect = session.accuracyPercent === 100 && session.maxScore > 0;
  const flaggedSet = useMemo(
    () => new Set(session.flaggedQuestionIds ?? []),
    [session.flaggedQuestionIds],
  );

  useEffect(() => {
    if (isPerfect) {
      triggerPerfectFireworks();
      playPerfectFanfare(soundEnabled);
    }
  }, [isPerfect, soundEnabled]);

  const gradedList = useMemo(() => {
    const rows = session.questionIds
      .map((id, originalIndex) => {
        const q = questionMap[id];
        if (!q) return null;
        const grade: QuestionGradeResult = gradeQuestion(q, session.answers[id]);
        return { question: q, grade, originalIndex };
      })
      .filter((r): r is NonNullable<typeof r> => Boolean(r));

    const priority = { wrong: 0, partial: 1, correct: 2 };
    return rows.sort((a, b) => {
      const diff = priority[a.grade.status] - priority[b.grade.status];
      return diff !== 0 ? diff : a.originalIndex - b.originalIndex;
    });
  }, [questionMap, session.answers, session.questionIds]);

  const wrongOrPartialIds = gradedList
    .filter((r) => r.grade.status !== 'correct')
    .map((r) => r.question.id);
  const fullCorrectCount = gradedList.filter(
    (r) => r.grade.status === 'correct',
  ).length;

  const toggleSolution = (qId: string) => {
    setExpandedSolutions((prev) => ({ ...prev, [qId]: !prev[qId] }));
  };

  return (
    <div className="space-y-8">
      {/* 1. Celebratory Hero Summary Card */}
      <section
        className={`game-surface rounded-3xl p-6 sm:p-8 ${
          isPerfect
            ? 'bg-gradient-to-br from-emerald-50 via-white to-amber-50 border-emerald-400'
            : isMockExam
              ? 'bg-gradient-to-br from-amber-50/40 via-white to-white border-amber-300'
              : 'bg-white'
        }`}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p
              className={`inline-flex items-center gap-1.5 text-sm font-bold ${
                isMockExam ? 'text-amber-800' : 'text-sky-800'
              }`}
            >
              {isMockExam ? (
                <Trophy className="w-4 h-4 text-amber-600" />
              ) : (
                <Sparkles className="w-4 h-4 text-sky-600" />
              )}
              <span>
                {isMockExam
                  ? `Kết quả Đấu trường thi thử · ${subject.name}`
                  : `Tổng kết chế độ luyện tập · ${subject.name}`}
              </span>
            </p>
            <h1 className="font-display text-2xl sm:text-4xl font-extrabold text-slate-950">
              {isPerfect
                ? 'Tuyệt vời! Con đã đạt điểm tuyệt đối 100%!'
                : session.accuracyPercent >= 80
                  ? 'Kết quả rất tốt! Cùng rà soát lại các ý cần củng cố.'
                  : isMockExam
                    ? 'Bài thi thử đã được chấm điểm! Hãy xem lại các câu sai ở ngay phía dưới.'
                    : 'Con đã hoàn thành bài luyện tập! Hãy ôn lại các câu sai ở ngay phía dưới.'}
            </h1>
            <p className="text-base font-medium text-slate-700">{session.targetTitle}</p>

            {session.submittedByTimeout && (
              <div className="mt-2 inline-flex items-center gap-2 rounded-xl bg-amber-100 border border-amber-300 px-3.5 py-2 text-sm font-bold text-amber-950">
                <Timer className="w-4 h-4 text-amber-700 shrink-0" />
                <span>Hết thời gian làm bài — Hệ thống đã tự động nộp bài và công bố kết quả.</span>
              </div>
            )}
          </div>

          <div className="flex items-center gap-4 shrink-0">
            <div
              className={`w-28 h-28 rounded-3xl flex flex-col items-center justify-center border-2 ${
                isPerfect
                  ? 'bg-emerald-600 border-emerald-700 text-white'
                  : isMockExam
                    ? 'bg-amber-50 border-amber-400 text-amber-950'
                    : 'bg-sky-50 border-sky-300 text-sky-950'
              }`}
            >
              <span className="font-display text-3xl sm:text-4xl font-extrabold tabular-nums">
                {session.accuracyPercent}%
              </span>
              <span className="text-xs font-bold opacity-90">
                Chính xác
              </span>
            </div>
          </div>
        </div>

        {/* 4-Column Quantitative KPI Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 mt-6 pt-6 border-t-2 border-slate-200">
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="text-sm font-bold text-slate-600">Tổng điểm đạt được</p>
            <p className="font-mono text-2xl font-extrabold text-slate-950 tabular-nums mt-1">
              {session.score} / {session.maxScore}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="text-sm font-bold text-slate-600">Số câu đúng trọn vẹn</p>
            <p className="font-mono text-2xl font-extrabold text-emerald-700 tabular-nums mt-1">
              {fullCorrectCount} / {gradedList.length}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="text-sm font-bold text-slate-600">Câu cần ôn lại</p>
            <p className="font-mono text-2xl font-extrabold text-rose-700 tabular-nums mt-1">
              {wrongOrPartialIds.length}
            </p>
          </div>
          <div className="rounded-2xl bg-slate-50 border border-slate-200 p-4">
            <p className="text-sm font-bold text-slate-600">Thời gian làm bài</p>
            <p className="font-mono text-xl font-extrabold text-slate-950 tabular-nums mt-1">
              {formatDuration(session.elapsedSeconds)}
            </p>
            {isMockExam && session.timeLimitSeconds && (
              <p className="text-xs font-semibold text-slate-600 mt-0.5 tabular-nums">
                Giới hạn: {Math.round(session.timeLimitSeconds / 60)} phút
              </p>
            )}
          </div>
        </div>

        {/* Action Buttons */}
        <div className="flex flex-wrap items-center gap-3 mt-6">
          {wrongOrPartialIds.length > 0 && (
            <button
              type="button"
              onClick={() => onRetryWrongOnly(wrongOrPartialIds)}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-base font-bold game-btn-amber cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>Luyện lại {wrongOrPartialIds.length} câu sai ngay</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => onRetryAll(isMockExam ? 'mock_exam' : 'practice')}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-base font-bold game-btn-primary cursor-pointer"
          >
            {isMockExam ? (
              <Trophy className="w-5 h-5" />
            ) : (
              <Award className="w-5 h-5" />
            )}
            <span>{isMockExam ? 'Thi thử lại toàn bộ' : 'Làm lại toàn bộ'}</span>
          </button>
          {isMockExam ? (
            <button
              type="button"
              onClick={() => onRetryAll('practice')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white border-2 border-sky-300 hover:bg-sky-50 text-sky-900 text-base font-bold cursor-pointer"
            >
              <Sparkles className="w-5 h-5 text-sky-600" />
              <span>Ôn toàn bộ (Chế độ luyện tập)</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onRetryAll('mock_exam')}
              className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white border-2 border-amber-300 hover:bg-amber-50 text-amber-900 text-base font-bold cursor-pointer"
            >
              <Trophy className="w-5 h-5 text-amber-600" />
              <span>Thử sức Đấu trường thi thử</span>
            </button>
          )}
          <button
            type="button"
            onClick={onBackToCatalog}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white border-2 border-slate-300 hover:bg-slate-50 text-slate-900 text-base font-bold cursor-pointer"
          >
            <BookOpen className="w-5 h-5" />
            <span>Về mục lục {subject.name}</span>
          </button>
          <button
            type="button"
            onClick={onBackToMap}
            className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-white border-2 border-slate-300 hover:bg-slate-50 text-slate-900 text-base font-bold cursor-pointer"
          >
            <Compass className="w-5 h-5" />
            <span>Về bản đồ</span>
          </button>
        </div>
      </section>

      {/* 2. Detailed Review List (Wrong & Partial Questions Automatically First) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950">
              Chi tiết chấm điểm từng câu, từng ý
            </h2>
            <p className="text-base text-slate-700 mt-1">
              {wrongOrPartialIds.length > 0
                ? 'Các câu làm sai hoặc thiếu ý đã được ưu tiên đưa lên đầu danh sách để con sửa lỗi nhanh nhất.'
                : 'Tất cả các câu đều đạt điểm tối đa! Con có thể xem lại lời giải chuẩn bên dưới.'}
            </p>
          </div>
        </div>

        <div className="space-y-4">
          {gradedList.map(({ question, grade, originalIndex }) => {
            const isExpanded =
              expandedSolutions[question.id] ?? grade.status !== 'correct';

            return (
              <article
                key={question.id}
                className={`game-surface rounded-2xl p-5 sm:p-6 space-y-4 ${
                  grade.status === 'wrong'
                    ? 'border-rose-400 bg-rose-50/25'
                    : grade.status === 'partial'
                      ? 'border-amber-400 bg-amber-50/25'
                      : 'border-emerald-300 bg-white'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-sm font-bold">
                      {grade.status === 'correct' ? (
                        <span className="inline-flex items-center gap-1.5 text-emerald-700">
                          <CheckCircle2 className="w-4 h-4" />
                          <span>Chính xác</span>
                        </span>
                      ) : grade.status === 'partial' ? (
                        <span className="inline-flex items-center gap-1.5 text-amber-700">
                          <AlertCircle className="w-4 h-4" />
                          <span>Đạt một phần — Cần bổ sung</span>
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 text-rose-700">
                          <XCircle className="w-4 h-4" />
                          <span>Chưa đúng — Ưu tiên ôn lại</span>
                        </span>
                      )}
                      <span className="text-slate-400">·</span>
                      <span className="text-slate-600">
                        Câu số {originalIndex + 1} · {getQuestionTypeLabel(question.type)}
                      </span>
                      {isMockExam && flaggedSet.has(question.id) && (
                        <>
                          <span className="text-slate-400">·</span>
                          <span className="inline-flex items-center gap-1 text-amber-800">
                            <Flag className="w-3.5 h-3.5 fill-amber-500 text-amber-600" />
                            <span>Đã đánh dấu xem lại</span>
                          </span>
                        </>
                      )}
                    </div>

                    <h3 className="font-display text-lg sm:text-xl font-bold text-slate-950">
                      {question.prompt}
                    </h3>
                  </div>

                  <div className="font-mono text-base font-extrabold text-slate-950 tabular-nums shrink-0">
                    {grade.earnedPoints} / {grade.maxPoints} điểm
                  </div>
                </div>

                {/* Per-item rubric table */}
                <div className="space-y-2.5">
                  {grade.items.map((item) => (
                    <div
                      key={item.id}
                      className={`rounded-xl p-4 border-2 text-sm sm:text-base ${
                        item.isCorrect
                          ? 'bg-emerald-50/70 border-emerald-300'
                          : 'bg-rose-50/70 border-rose-300'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 font-bold text-slate-950">
                        <span className="flex items-center gap-2">
                          {item.isCorrect ? (
                            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
                          ) : (
                            <XCircle className="w-5 h-5 text-rose-700 shrink-0" />
                          )}
                          <span>{item.label}</span>
                        </span>
                        <span className="font-mono tabular-nums shrink-0">
                          {item.earned}/{item.max}đ
                        </span>
                      </div>
                      <div className="mt-2 grid grid-cols-1 sm:grid-cols-2 gap-2 text-sm sm:text-base text-slate-800">
                        <p>
                          Bài làm của con:{' '}
                          <span className="font-bold text-slate-950">
                            {item.userDisplay}
                          </span>
                        </p>
                        <p>
                          Đáp án chuẩn:{' '}
                          <span className="font-bold text-emerald-900">
                            {item.expectedDisplay}
                          </span>
                        </p>
                      </div>
                      {item.note && (
                        <p className="mt-1.5 text-sm text-slate-700 italic">{item.note}</p>
                      )}
                    </div>
                  ))}
                </div>

                {/* Expandable 3-step Solution */}
                <div className="pt-3 border-t border-slate-200">
                  <button
                    type="button"
                    onClick={() => toggleSolution(question.id)}
                    className="inline-flex items-center gap-1.5 text-sm font-bold text-sky-800 hover:text-sky-950 cursor-pointer"
                  >
                    {isExpanded ? (
                      <ChevronUp className="w-5 h-5" />
                    ) : (
                      <ChevronDown className="w-5 h-5" />
                    )}
                    <span>
                      {isExpanded
                        ? 'Thu gọn hướng dẫn giải 3 bước'
                        : 'Xem hướng dẫn giải 3 bước'}
                    </span>
                  </button>

                  {isExpanded && (
                    <div className="mt-3.5 grid grid-cols-1 md:grid-cols-3 gap-3.5 text-sm sm:text-base text-slate-800">
                      <div className="rounded-xl bg-amber-50 border border-amber-300 p-4">
                        <p className="font-bold text-amber-950 mb-1.5">Bước 1: Định hướng</p>
                        <p className="leading-relaxed">{question.hints.step1}</p>
                      </div>
                      <div className="rounded-xl bg-amber-50 border border-amber-300 p-4">
                        <p className="font-bold text-amber-950 mb-1.5">Bước 2: Phương pháp</p>
                        <p className="leading-relaxed">{question.hints.step2}</p>
                      </div>
                      <div className="rounded-xl bg-emerald-50 border border-emerald-300 p-4">
                        <p className="font-bold text-emerald-950 mb-1.5">Bước 3: Lời giải chi tiết</p>
                        <p className="leading-relaxed">{question.hints.step3}</p>
                      </div>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </div>
  );
};
