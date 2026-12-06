import React, { useState } from 'react';
import {
  ArrowLeft,
  Play,
  RotateCcw,
  Shuffle,
  Volume2,
  VolumeX,
  BookOpen,
  Layers,
  FileSpreadsheet,
  CheckCircle2,
  Trophy,
  GraduationCap,
  Clock,
} from 'lucide-react';
import { useSharedCurriculum } from '../../firebase/sharedCurriculumContext';
import { MockExamTimerConfig } from '../../firebase/progressService';
import {
  PracticeMode,
  SavedSession,
  StudyMode,
  SubjectId,
} from '../../types/curriculum';

interface CatalogViewProps {
  selectedSubjectId: SubjectId;
  onChangeSubject: (subjectId: SubjectId) => void;
  studyMode: StudyMode;
  onChangeStudyMode: (mode: StudyMode) => void;
  mockTimerConfig: MockExamTimerConfig;
  sessions: SavedSession[];
  shuffleOptions: boolean;
  onToggleShuffle: () => void;
  soundEnabled: boolean;
  onToggleSound: () => void;
  onStartPractice: (params: {
    mode: PracticeMode;
    studyMode?: StudyMode;
    durationMinutes?: number;
    subjectId: SubjectId;
    targetId: string;
    targetTitle: string;
    questionIds: string[];
  }) => void;
  onResumeSession: (session: SavedSession) => void;
  onBackToMap: () => void;
}

export const CatalogView: React.FC<CatalogViewProps> = ({
  selectedSubjectId,
  onChangeSubject,
  studyMode,
  onChangeStudyMode,
  mockTimerConfig,
  sessions,
  shuffleOptions,
  onToggleShuffle,
  soundEnabled,
  onToggleSound,
  onStartPractice,
  onResumeSession,
  onBackToMap,
}) => {
  const {
    subjects: SUBJECTS,
    getSubjectMetaById: getSubjectMeta,
    getExamsBySubject,
    getLessonsByTopic,
    getQuestionsByExam,
    getQuestionsByLesson,
    getQuestionsByTopic,
    getTopicsBySubject,
  } = useSharedCurriculum();
  const [activeMode, setActiveMode] = useState<PracticeMode>('exam');
  const subject = getSubjectMeta(selectedSubjectId);

  const exams = getExamsBySubject(subject.id);
  const topics = getTopicsBySubject(subject.id);
  const adminDurationOverride = mockTimerConfig[subject.id];
  const isMockMode = studyMode === 'mock_exam';

  const findDraftForTarget = (mode: PracticeMode, targetId: string) =>
    sessions.find(
      (s) =>
        s.status === 'in_progress' &&
        s.mode === mode &&
        s.targetId === targetId &&
        (s.studyMode ?? 'practice') === studyMode,
    );

  const findBestCompleted = (mode: PracticeMode, targetId: string) => {
    const matches = sessions.filter(
      (s) =>
        s.status === 'completed' &&
        s.mode === mode &&
        s.targetId === targetId &&
        (s.studyMode ?? 'practice') === studyMode,
    );
    if (matches.length === 0) return null;
    return matches.reduce((best, cur) =>
      cur.accuracyPercent > best.accuracyPercent ? cur : best,
    );
  };

  return (
    <div className="space-y-8">
      {/* Top Breadcrumb & Practice Preferences */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBackToMap}
          className="inline-flex items-center gap-2 text-base font-bold text-slate-700 hover:text-slate-950 cursor-pointer"
        >
          <ArrowLeft className="w-5 h-5" />
          <span>Quay lại Bản đồ {SUBJECTS.length} môn</span>
        </button>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={onToggleShuffle}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              shuffleOptions
                ? 'bg-sky-50 border-sky-400 text-sky-900'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            <Shuffle className="w-4 h-4" />
            <span>Đảo đáp án: {shuffleOptions ? 'Bật' : 'Tắt'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleSound}
            className={`inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border-2 text-sm font-bold transition-colors cursor-pointer whitespace-nowrap ${
              soundEnabled
                ? 'bg-emerald-50 border-emerald-400 text-emerald-900'
                : 'bg-white border-slate-300 text-slate-700'
            }`}
          >
            {soundEnabled ? (
              <Volume2 className="w-4 h-4" />
            ) : (
              <VolumeX className="w-4 h-4" />
            )}
            <span>Âm thanh: {soundEnabled ? 'Bật' : 'Tắt'}</span>
          </button>
        </div>
      </div>

      {/* Subject Switcher Tabs */}
      <div className="flex items-center gap-2.5 overflow-x-auto pb-1">
        {SUBJECTS.map((s) => {
          const isSelected = s.id === subject.id;
          return (
            <button
              key={s.id}
              type="button"
              onClick={() => onChangeSubject(s.id)}
              className={`px-5 py-3 rounded-2xl text-base font-bold transition-all whitespace-nowrap shrink-0 cursor-pointer border-2 ${
                isSelected
                  ? `${s.accentBgClass} text-white border-transparent shadow-sm`
                  : 'bg-white text-slate-800 border-slate-300 hover:border-slate-400'
              }`}
            >
              {s.name}
            </button>
          );
        })}
      </div>

      {/* Selected Subject Header Card */}
      <section className="game-surface rounded-3xl overflow-hidden grid grid-cols-1 lg:grid-cols-12 items-stretch">
        <div className="lg:col-span-4 relative min-h-[210px] bg-sky-100">
          <img
            src={subject.imageUrl}
            alt={subject.islandName}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover"
          />
        </div>
        <div className="lg:col-span-8 p-6 sm:p-8 flex flex-col justify-between gap-6">
          <div className="space-y-2.5">
            <p className={`text-sm font-bold ${subject.accentTextClass}`}>
              {subject.islandName} · {subject.tagline}
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950">
              Mục lục môn {subject.name}
            </h1>
            <p className="text-base text-slate-700 leading-relaxed max-w-2xl">
              {subject.description}
            </p>
          </div>

          {/* Segmented Content Scope: Bộ đề | Chuyên đề | Bài học */}
          <div className="inline-flex flex-wrap items-center gap-2 p-1.5 bg-slate-200/80 rounded-2xl w-fit">
            <button
              type="button"
              onClick={() => setActiveMode('exam')}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm sm:text-base font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeMode === 'exam'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <FileSpreadsheet className="w-4 h-4" />
              <span>Theo Bộ đề</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('topic')}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm sm:text-base font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeMode === 'topic'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <Layers className="w-4 h-4" />
              <span>Theo Chuyên đề</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveMode('lesson')}
              className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-sm sm:text-base font-bold transition-colors whitespace-nowrap cursor-pointer ${
                activeMode === 'lesson'
                  ? 'bg-white text-slate-950 shadow-sm'
                  : 'text-slate-700 hover:text-slate-950'
              }`}
            >
              <BookOpen className="w-4 h-4" />
              <span>Theo Bài học</span>
            </button>
          </div>
        </div>
      </section>

      {/* Study Mode Switcher: Chế độ luyện tập vs Chế độ đấu trường thi thử */}
      <section className="space-y-3" aria-label="Chọn chế độ học tập">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-950">
            Chọn chế độ làm bài
          </h2>
          {isMockMode && adminDurationOverride && (
            <span className="text-sm font-bold text-amber-800">
              Quản trị viên đang cấu hình thời gian thi thử môn {subject.name}: {adminDurationOverride} phút
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <button
            type="button"
            onClick={() => onChangeStudyMode('practice')}
            className={`text-left rounded-2xl p-5 border-2 transition-all cursor-pointer ${
              !isMockMode
                ? 'bg-sky-50 border-sky-600 shadow-sm'
                : 'bg-white border-slate-300 hover:border-sky-400'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    !isMockMode ? 'bg-sky-600 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <GraduationCap className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-950">
                    Chế độ luyện tập
                  </h3>
                  <p className="text-sm font-semibold text-sky-800">
                    Không giới hạn thời gian · Học thoải mái từng câu
                  </p>
                </div>
              </div>
              {!isMockMode && (
                <CheckCircle2 className="w-6 h-6 text-sky-600 shrink-0" />
              )}
            </div>
            <p className="mt-3 text-sm sm:text-base text-slate-700 leading-relaxed">
              Phản hồi ngay sau mỗi câu, có âm thanh đúng/sai, hướng dẫn giải 3 bước sau khi làm bài, trả lời sai vẫn chuyển tiếp được và có thể ôn riêng các câu sai.
            </p>
          </button>

          <button
            type="button"
            onClick={() => onChangeStudyMode('mock_exam')}
            className={`text-left rounded-2xl p-5 border-2 transition-all cursor-pointer ${
              isMockMode
                ? 'bg-amber-50 border-amber-600 shadow-sm'
                : 'bg-white border-slate-300 hover:border-amber-400'
            }`}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div
                  className={`w-11 h-11 rounded-xl flex items-center justify-center shrink-0 ${
                    isMockMode ? 'bg-amber-600 text-white' : 'bg-slate-100 text-slate-700'
                  }`}
                >
                  <Trophy className="w-6 h-6" />
                </div>
                <div>
                  <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-950">
                    Đấu trường thi thử
                  </h3>
                  <p className="text-sm font-semibold text-amber-800">
                    Tính giờ đếm ngược · Công bố điểm khi nộp bài hoặc hết giờ
                  </p>
                </div>
              </div>
              {isMockMode && (
                <CheckCircle2 className="w-6 h-6 text-amber-600 shrink-0" />
              )}
            </div>
            <p className="mt-3 text-sm sm:text-base text-slate-700 leading-relaxed">
              Ẩn đáp án và gợi ý trong khi làm bài, cho phép đánh dấu câu cần xem lại, quay lại nhanh câu chưa làm và cảnh báo khi sắp hết thời gian.
            </p>
          </button>
        </div>
      </section>

      {/* Mode 1: Exam Sets (Bộ đề — chỉ hiển thị tên đánh số gọn rõ, không tóm tắt đề) */}
      {activeMode === 'exam' && (
        <section className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {exams.map((exam) => {
            const qs = getQuestionsByExam(exam.id);
            const totalPoints = qs.reduce((acc, q) => acc + q.points, 0);
            const draft = findDraftForTarget('exam', exam.id);
            const best = findBestCompleted('exam', exam.id);
            const effectiveDuration = adminDurationOverride ?? exam.durationMinutes;

            return (
              <div
                key={exam.id}
                className={`game-surface rounded-2xl p-6 flex flex-col justify-between gap-5 ${
                  isMockMode ? 'border-amber-300' : ''
                }`}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-sm font-bold text-slate-600 tabular-nums">
                    <span>{qs.length} câu hỏi</span>
                    <span className="font-mono text-sky-800">{totalPoints} điểm</span>
                  </div>

                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950">
                    {exam.title}
                  </h2>

                  {best ? (
                    <p className="inline-flex items-center gap-1.5 text-sm font-bold text-emerald-700 tabular-nums">
                      <CheckCircle2 className="w-4 h-4 shrink-0" />
                      <span>
                        Cao nhất ({isMockMode ? 'Thi thử' : 'Luyện tập'}): {best.accuracyPercent}% ({best.score}/{best.maxScore}đ)
                      </span>
                    </p>
                  ) : isMockMode ? (
                    <p className="inline-flex items-center gap-1.5 text-sm font-bold text-amber-800 tabular-nums">
                      <Clock className="w-4 h-4 shrink-0" />
                      <span>Thời gian làm bài: {effectiveDuration} phút</span>
                    </p>
                  ) : (
                    <p className="text-sm font-medium text-slate-600">
                      Luyện tập tự do · Không giới hạn giờ
                    </p>
                  )}
                </div>

                <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-end gap-2.5">
                  {draft && (
                    <button
                      type="button"
                      onClick={() => onResumeSession(draft)}
                      className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold game-btn-amber whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Tiếp tục</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onStartPractice({
                        mode: 'exam',
                        studyMode,
                        durationMinutes: effectiveDuration,
                        subjectId: subject.id,
                        targetId: exam.id,
                        targetTitle: `${subject.name} — ${exam.title}`,
                        questionIds: qs.map((q) => q.id),
                      })
                    }
                    className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm sm:text-base font-bold whitespace-nowrap cursor-pointer ${
                      isMockMode
                        ? 'bg-amber-600 hover:bg-amber-700 game-btn-amber'
                        : 'bg-sky-600 hover:bg-sky-700 game-btn-primary'
                    }`}
                  >
                    {isMockMode ? <Trophy className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>
                      {draft
                        ? 'Làm mới'
                        : isMockMode
                          ? `Thi thử (${effectiveDuration} phút)`
                          : 'Bắt đầu luyện tập'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Mode 2: Topics (Chuyên đề) */}
      {activeMode === 'topic' && (
        <section className="space-y-5">
          {topics.map((topic) => {
            const qs = getQuestionsByTopic(topic.id);
            const lessons = getLessonsByTopic(topic.id);
            const totalPoints = qs.reduce((acc, q) => acc + q.points, 0);
            const draft = findDraftForTarget('topic', topic.id);
            const best = findBestCompleted('topic', topic.id);
            const topicMinutes =
              adminDurationOverride ??
              Math.max(15, Math.min(60, Math.round(qs.length * 1.5)));

            return (
              <div
                key={topic.id}
                className={`game-surface rounded-2xl p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6 ${
                  isMockMode ? 'border-amber-300' : ''
                }`}
              >
                <div className="space-y-2.5 max-w-2xl">
                  <div className="text-sm font-bold text-slate-600 tabular-nums">
                    {lessons.length} bài học · {qs.length} câu hỏi · {totalPoints} điểm tối đa
                    {isMockMode ? ` · Thời gian thi thử: ${topicMinutes} phút` : ''}
                    {best ? ` · Cao nhất ${best.accuracyPercent}%` : ''}
                  </div>
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950">
                    {topic.title}
                  </h2>
                  <p className="text-base text-slate-700 leading-relaxed">
                    {topic.description}
                  </p>
                  <div className="text-sm font-medium text-slate-600 pt-1">
                    Gồm các bài: {lessons.map((l) => l.title).join(' / ')}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 shrink-0">
                  {draft && (
                    <button
                      type="button"
                      onClick={() => onResumeSession(draft)}
                      className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm sm:text-base font-bold game-btn-amber whitespace-nowrap cursor-pointer"
                    >
                      <RotateCcw className="w-4 h-4" />
                      <span>Tiếp tục</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      onStartPractice({
                        mode: 'topic',
                        studyMode,
                        durationMinutes: topicMinutes,
                        subjectId: subject.id,
                        targetId: topic.id,
                        targetTitle: `${subject.name} — ${topic.title}`,
                        questionIds: qs.map((q) => q.id),
                      })
                    }
                    className={`inline-flex items-center gap-2 px-6 py-3 rounded-xl text-white text-sm sm:text-base font-bold whitespace-nowrap cursor-pointer ${
                      isMockMode
                        ? 'bg-amber-600 hover:bg-amber-700 game-btn-amber'
                        : 'bg-sky-600 hover:bg-sky-700 game-btn-primary'
                    }`}
                  >
                    {isMockMode ? <Trophy className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                    <span>
                      {isMockMode
                        ? `Thi thử chuyên đề (${topicMinutes}p)`
                        : 'Luyện cả chuyên đề'}
                    </span>
                  </button>
                </div>
              </div>
            );
          })}
        </section>
      )}

      {/* Mode 3: Lessons grouped under Topics (Phân cấp Chuyên đề -> Bài học) */}
      {activeMode === 'lesson' && (
        <section className="space-y-8">
          {topics.map((topic) => {
            const lessons = getLessonsByTopic(topic.id);
            return (
              <div key={topic.id} className="space-y-4">
                <div className="border-b-2 border-slate-300 pb-2.5">
                  <h2 className="font-display text-xl sm:text-2xl font-extrabold text-slate-950">
                    {topic.title}
                  </h2>
                  <p className="text-sm sm:text-base text-slate-700 mt-1">{topic.description}</p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                  {lessons.map((lesson) => {
                    const qs = getQuestionsByLesson(lesson.id);
                    const totalPoints = qs.reduce((acc, q) => acc + q.points, 0);
                    const draft = findDraftForTarget('lesson', lesson.id);
                    const best = findBestCompleted('lesson', lesson.id);
                    const lessonMinutes =
                      adminDurationOverride ?? Math.max(5, lesson.estimatedMinutes);

                    return (
                      <div
                        key={lesson.id}
                        className={`game-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 ${
                          isMockMode ? 'border-amber-300' : ''
                        }`}
                      >
                        <div className="space-y-2">
                          <div className="flex items-center justify-between gap-2 text-sm font-bold text-slate-600 tabular-nums">
                            <span>
                              {qs.length} câu · {totalPoints} điểm
                              {isMockMode ? ` · ${lessonMinutes} phút` : ''}
                            </span>
                            {best && (
                              <span className="text-emerald-700">
                                Đạt {best.accuracyPercent}%
                              </span>
                            )}
                          </div>
                          <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-950">
                            {lesson.title}
                          </h3>
                          <p className="text-sm sm:text-base text-slate-700 leading-relaxed">
                            {lesson.summary}
                          </p>
                        </div>

                        <div className="flex items-center justify-end gap-2.5 pt-3.5 border-t border-slate-200">
                          {draft && (
                            <button
                              type="button"
                              onClick={() => onResumeSession(draft)}
                              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold game-btn-amber whitespace-nowrap cursor-pointer"
                            >
                              <RotateCcw className="w-4 h-4" />
                              <span>Tiếp tục</span>
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              onStartPractice({
                                mode: 'lesson',
                                studyMode,
                                durationMinutes: lessonMinutes,
                                subjectId: subject.id,
                                targetId: lesson.id,
                                targetTitle: `${subject.name} — ${lesson.title}`,
                                questionIds: qs.map((q) => q.id),
                              })
                            }
                            className={`inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-white text-sm sm:text-base font-bold whitespace-nowrap cursor-pointer ${
                              isMockMode
                                ? 'bg-amber-600 hover:bg-amber-700 game-btn-amber'
                                : 'bg-sky-600 hover:bg-sky-700 game-btn-primary'
                            }`}
                          >
                            {isMockMode ? <Trophy className="w-4 h-4" /> : <Play className="w-4 h-4" />}
                            <span>
                              {isMockMode
                                ? `Thi thử (${lessonMinutes}p)`
                                : 'Luyện bài này'}
                            </span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </section>
      )}
    </div>
  );
};
