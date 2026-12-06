import React from 'react';
import { motion } from 'motion/react';
import {
  ArrowRight,
  BookOpen,
  Play,
  Compass,
  Award,
  RotateCcw,
} from 'lucide-react';
import { WORLD_MAP_BACKDROP_URL } from '../../data/subjects';
import { useSharedCurriculum } from '../../firebase/sharedCurriculumContext';
import { SavedSession, SubjectId } from '../../types/curriculum';

interface WorldMapHomeProps {
  sessions: SavedSession[];
  onSelectSubject: (subjectId: SubjectId) => void;
  onResumeSession: (session: SavedSession) => void;
  onOpenCatalog: () => void;
  onOpenProgress: () => void;
}

export const WorldMapHome: React.FC<WorldMapHomeProps> = ({
  sessions,
  onSelectSubject,
  onResumeSession,
  onOpenCatalog,
  onOpenProgress,
}) => {
  const {
    subjects: SUBJECTS,
    exams: EXAMS,
    topics: TOPICS,
    lessons: LESSONS,
    getExamsBySubject,
    getLessonsBySubject,
    getQuestionsBySubject,
    getTopicsBySubject,
  } = useSharedCurriculum();
  const latestDraft = sessions.find((s) => s.status === 'in_progress');
  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const perfectCount = completedSessions.filter((s) => s.accuracyPercent === 100).length;

  const getSubjectMastery = (subjectId: SubjectId) => {
    const subjCompleted = completedSessions.filter((s) => s.subjectId === subjectId);
    const uniqueTargets = new Set(subjCompleted.map((s) => s.targetId));
    const totalTargets =
      getExamsBySubject(subjectId).length +
      getTopicsBySubject(subjectId).length +
      getLessonsBySubject(subjectId).length;
    const bestPercent =
      subjCompleted.length > 0
        ? Math.max(...subjCompleted.map((s) => s.accuracyPercent))
        : 0;
    const progressPercent =
      totalTargets > 0
        ? Math.min(100, Math.round((uniqueTargets.size / totalTargets) * 100))
        : 0;
    return {
      completedCount: subjCompleted.length,
      bestPercent,
      progressPercent,
    };
  };

  return (
    <div className="space-y-10">
      {/* 1. Hero 3D Archipelago Canvas */}
      <section className="relative rounded-3xl overflow-hidden border-2 border-slate-300 shadow-sm bg-slate-900">
        <div className="relative min-h-[340px] sm:min-h-[400px] flex items-end">
          <img
            src={WORLD_MAP_BACKDROP_URL}
            alt="Bản đồ quần đảo tri thức 3D hoạt hình"
            referrerPolicy="no-referrer"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-900/50 to-slate-900/15" />

          <div className="relative z-10 w-full p-6 sm:p-10 flex flex-col lg:flex-row lg:items-end justify-between gap-6">
            <div className="max-w-2xl space-y-3">
              <p className="text-sm sm:text-base font-bold text-sky-200">
                Bản đồ thế giới tri thức · {SUBJECTS.length} hòn đảo môn học · Luyện tập tương tác
              </p>
              <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-extrabold text-white leading-tight tracking-tight">
                Khám phá {SUBJECTS.length} hòn đảo tri thức và làm chủ từng bài học
              </h1>
              <p className="text-base sm:text-lg text-slate-100 leading-relaxed max-w-xl">
                Luyện tập theo đề ôn tập, chuyên đề và bài học rõ ràng, chấm điểm chi tiết từng câu và lưu tiến độ tự động.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                onClick={onOpenCatalog}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-sky-500 hover:bg-sky-400 text-white text-base font-bold game-btn-primary cursor-pointer"
              >
                <Compass className="w-5 h-5" />
                <span>Mở mục lục bài học</span>
              </button>
              <button
                type="button"
                onClick={onOpenProgress}
                className="inline-flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-white hover:bg-slate-50 text-slate-950 text-base font-bold game-btn-secondary cursor-pointer"
              >
                <Award className="w-5 h-5 text-amber-600" />
                <span>Tiến độ của con</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Resume Paused Session Callout (if any) */}
      {latestDraft && (() => {
        const isMock = latestDraft.studyMode === 'mock_exam';
        const remSecs =
          isMock && latestDraft.timeLimitSeconds
            ? Math.max(0, latestDraft.timeLimitSeconds - latestDraft.elapsedSeconds)
            : null;
        const remText =
          remSecs !== null
            ? ` · Còn ${String(Math.floor(remSecs / 60)).padStart(2, '0')}:${String(remSecs % 60).padStart(2, '0')}`
            : '';

        return (
          <section
            className={`game-surface rounded-2xl p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
              isMock
                ? 'bg-amber-50 border-amber-300'
                : 'bg-sky-50 border-sky-300'
            }`}
          >
            <div className="space-y-1.5">
              <p
                className={`text-sm font-bold ${
                  isMock ? 'text-amber-900' : 'text-sky-800'
                }`}
              >
                {isMock
                  ? 'Bài Đấu trường thi thử đang tạm dừng'
                  : 'Bài luyện tập đang làm dở đã được lưu tự động'}
              </p>
              <h2 className="font-display text-xl font-extrabold text-slate-950">
                {latestDraft.targetTitle}
              </h2>
              <p className="text-sm font-medium text-slate-700 tabular-nums">
                Đang dừng ở câu {latestDraft.currentIndex + 1}/{latestDraft.questionIds.length} · Đã trả lời {Object.keys(latestDraft.answers).length} câu
                {remText}
              </p>
            </div>
            <button
              type="button"
              onClick={() => onResumeSession(latestDraft)}
              className="inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-base font-bold game-btn-amber whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-5 h-5" />
              <span>{isMock ? 'Tiếp tục thi thử' : 'Tiếp tục làm bài'}</span>
            </button>
          </section>
        );
      })()}

      {/* 3. Five Floating 3D Knowledge Islands */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950">
              Chọn hòn đảo môn học để bắt đầu
            </h2>
            <p className="text-base text-slate-700 mt-1">
              Mỗi hòn đảo gồm đầy đủ bộ đề ôn tập, chuyên đề và bài học phân cấp rõ ràng.
            </p>
          </div>
          <div className="text-sm font-bold text-slate-700 tabular-nums">
            {SUBJECTS.length} môn học · {EXAMS.length} bộ đề · {TOPICS.length} chuyên đề · {LESSONS.length} bài học
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {SUBJECTS.map((subject, idx) => {
            const mastery = getSubjectMastery(subject.id);
            const examCount = getExamsBySubject(subject.id).length;
            const topicCount = getTopicsBySubject(subject.id).length;
            const lessonCount = getLessonsBySubject(subject.id).length;
            const questionCount = getQuestionsBySubject(subject.id).length;

            return (
              <motion.article
                key={subject.id}
                initial={{ opacity: 0, y: 16 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.35, delay: idx * 0.05 }}
                onClick={() => onSelectSubject(subject.id)}
                className="group game-surface rounded-3xl overflow-hidden flex flex-col cursor-pointer hover:-translate-y-1 transition-transform duration-200"
              >
                {/* 3D Diorama Island Artwork */}
                <div className="relative aspect-[4/3] overflow-hidden bg-sky-100">
                  <img
                    src={subject.imageUrl}
                    alt={`${subject.islandName} — ${subject.name}`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover animate-island-float group-hover:scale-[1.04] transition-transform duration-300"
                    style={{ animationDelay: `${idx * 0.65}s` }}
                  />
                  <div className="absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-slate-950/85 via-slate-900/40 to-transparent" />
                  <div className="absolute bottom-3.5 left-4 right-4 flex items-end justify-between gap-2 text-white">
                    <div>
                      <p className="text-xs sm:text-sm font-semibold text-sky-100">
                        {subject.islandName}
                      </p>
                      <h3 className="font-display text-2xl font-extrabold leading-tight">
                        {subject.name}
                      </h3>
                    </div>
                    <span className="font-mono text-sm font-bold text-white tabular-nums shrink-0">
                      {questionCount} câu
                    </span>
                  </div>
                </div>

                {/* Clean Content Body */}
                <div className="p-5 sm:p-6 flex-1 flex flex-col justify-between gap-4">
                  <div className="space-y-2.5">
                    <div className="text-sm font-bold text-slate-700 tabular-nums">
                      {examCount} bộ đề · {topicCount} chuyên đề · {lessonCount} bài học
                    </div>
                    <p className="text-base text-slate-800 leading-relaxed">
                      {subject.description}
                    </p>
                  </div>

                  {/* Mastery Bar & CTA */}
                  <div className="space-y-3.5 pt-3 border-t border-slate-200">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between text-sm">
                        <span className="font-bold text-slate-700">
                          Tiến độ chinh phục
                        </span>
                        <span className="font-mono font-bold text-slate-950 tabular-nums">
                          {mastery.progressPercent}%
                          {mastery.bestPercent > 0 ? ` · Cao nhất ${mastery.bestPercent}%` : ''}
                        </span>
                      </div>
                      <div className="h-3 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-all duration-300 ${subject.accentBgClass}`}
                          style={{ width: `${Math.max(4, mastery.progressPercent)}%` }}
                        />
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-1">
                      <span className="text-sm text-slate-600 font-semibold truncate">
                        {subject.tagline}
                      </span>
                      <span
                        className={`inline-flex items-center gap-1.5 text-sm font-extrabold ${subject.accentTextClass} group-hover:translate-x-0.5 transition-transform whitespace-nowrap shrink-0`}
                      >
                        <span>Khám phá</span>
                        <ArrowRight className="w-4 h-4" />
                      </span>
                    </div>
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      </section>

      {/* 4. Compact Learner Summary Row */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="game-surface rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-slate-700">Bài đã hoàn thành</p>
            <p className="font-display text-3xl font-extrabold text-slate-950 tabular-nums mt-1">
              {completedSessions.length}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-sky-100 text-sky-800 flex items-center justify-center shrink-0">
            <BookOpen className="w-6 h-6" />
          </div>
        </div>

        <div className="game-surface rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-slate-700">Lần đạt điểm tuyệt đối 100%</p>
            <p className="font-display text-3xl font-extrabold text-slate-950 tabular-nums mt-1">
              {perfectCount}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-amber-100 text-amber-700 flex items-center justify-center shrink-0">
            <Award className="w-6 h-6" />
          </div>
        </div>

        <div className="game-surface rounded-2xl p-5 sm:p-6 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-bold text-slate-700">Bài đang lưu dở</p>
            <p className="font-display text-3xl font-extrabold text-slate-950 tabular-nums mt-1">
              {sessions.filter((s) => s.status === 'in_progress').length}
            </p>
          </div>
          <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center shrink-0">
            <Play className="w-6 h-6" />
          </div>
        </div>
      </section>
    </div>
  );
};
