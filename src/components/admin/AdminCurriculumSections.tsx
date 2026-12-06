import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Check,
  Save,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  BookOpen,
  Upload,
  Eye,
  EyeOff,
  Trash2,
  Link2,
  Unlink,
  Pencil,
} from 'lucide-react';
import { getQuestionTypeLabel } from '../../data/questionBank';
import {
  deleteEssayGradeInCloud,
  deleteKnowledgeUnitDoc,
  deleteMediaAssetDoc,
  tryUploadToCloudStorage,
  upsertKnowledgeUnitDoc,
  upsertMediaAssetDoc,
  writeAdminLogDoc,
} from '../../firebase/sharedDbService';
import {
  LessonMeta,
  Question,
  SubjectId,
  TopicMeta,
  UserAnswer,
} from '../../types/curriculum';
import { AdminSectionCommonProps } from './AdminCoreSections';

function getCorrectAnswerSummary(q: Question): string {
  switch (q.type) {
    case 'multiple_choice': {
      const opt = q.options.find((o) => o.id === q.correctOptionId);
      return opt ? opt.text : 'Chưa gắn đáp án';
    }
    case 'multi_part_choice':
      return q.statements
        .map((s) => `${s.label}: ${s.isTrue ? 'Đúng' : 'Sai'}`)
        .join(' · ');
    case 'vertical_math':
      return `${q.operandA} ${q.operator} ${q.operandB} = ${q.finalResult.displayAnswer}`;
    case 'convenient_calc':
      return `${q.expression} → ${q.steps.map((s) => s.displayAnswer).join(' = ')}`;
    case 'drag_drop':
      return q.zones
        .map((z) => {
          const labels = z.acceptedItemIds
            .map((id) => q.items.find((it) => it.id === id)?.label ?? id)
            .join(', ');
          return `${z.label}: ${labels}`;
        })
        .join(' · ');
    case 'word_problem':
      return `${q.steps
        .map((s) => `${s.displayExpression} = ${s.displayResult} ${s.unit}`.trim())
        .join('; ')} (Đáp số: ${q.displayFinalAnswer} ${q.finalAnswerUnit})`;
    case 'essay':
      return q.modelAnswer;
  }
}

function getStudentAnswerText(ans: UserAnswer | undefined): string {
  if (!ans) return '(Học sinh bỏ trống)';
  if (ans.kind === 'essay') return ans.text.trim() || '(Chưa viết bài)';
  if (ans.kind === 'word_problem') {
    if (ans.freeText?.trim()) return ans.freeText.trim();
    const stepLines = Object.values(ans.steps)
      .map((s) => [s.expressionText, s.resultText].filter(Boolean).join(' = '))
      .filter(Boolean)
      .join('\n');
    return (
      [stepLines, ans.finalAnswerText ? `Đáp số: ${ans.finalAnswerText}` : '']
        .filter(Boolean)
        .join('\n') || '(Chưa viết lời giải)'
    );
  }
  if (ans.kind === 'convenient_calc') {
    if (ans.freeText?.trim()) return ans.freeText.trim();
    const steps = Object.values(ans.stepValues)
      .filter((v) => v.trim())
      .join('\n');
    return steps || '(Chưa làm bài)';
  }
  return '(Dạng câu hỏi tự động chấm)';
}

/* ============================================================================
 * 7. QUẢN LÝ BÀI HỌC (Lessons — Thêm / Sửa / Ẩn-Hiện / Xóa)
 * ============================================================================ */
export const AdminLessonsSection: React.FC<AdminSectionCommonProps> = ({
  data,
  globalSearch,
  onUpdateCms,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [editTopicId, setEditTopicId] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [newSubj, setNewSubj] = useState<SubjectId>(data.subjects[0]?.id ?? 'toan');
  const [newTopicId, setNewTopicId] = useState('');
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');

  const topicsForNewSubj = useMemo(
    () => data.topics.filter((t) => t.subjectId === newSubj),
    [data.topics, newSubj],
  );

  const query = (search || globalSearch).trim().toLowerCase();
  const filtered = useMemo(() => {
    return data.lessons.filter((l) => {
      if (subjectFilter !== 'all' && l.subjectId !== subjectFilter) return false;
      if (statusFilter === 'published' && !l.published) return false;
      if (statusFilter === 'hidden' && l.published) return false;
      if (query && !l.title.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [data.lessons, query, statusFilter, subjectFilter]);

  const handleAddLesson = () => {
    if (!newTitle.trim()) return;
    const topicId = newTopicId || topicsForNewSubj[0]?.id || `${newSubj}_topic_1`;
    const nextOrder = data.lessons.filter((l) => l.topicId === topicId).length + 1;
    const lesson: LessonMeta = {
      id: `lesson_custom_${newSubj}_${Date.now()}`,
      subjectId: newSubj,
      topicId,
      title: newTitle.trim(),
      summary: newSummary.trim() || 'Bài học bổ sung do giáo viên tạo.',
      order: nextOrder,
      estimatedMinutes: 15,
    };
    onUpdateCms(
      (prev) => ({
        ...prev,
        customLessons: [...prev.customLessons, lesson],
      }),
      'Quản lý bài học',
      'Thêm bài học mới',
      lesson.title,
    );
    setNewTitle('');
    setNewSummary('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên bài học..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
          >
            <option value="all">Tất cả môn học</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'hidden')}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="published">Đang hiển thị</option>
            <option value="hidden">Đang ẩn</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm bài học</span>
        </button>
      </div>

      {showAdd && (
        <div className="bg-white border border-sky-300 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900">Tạo bài học mới</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={newSubj}
              onChange={(e) => {
                setNewSubj(e.target.value as SubjectId);
                setNewTopicId('');
              }}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <select
              value={newTopicId || topicsForNewSubj[0]?.id || ''}
              onChange={(e) => setNewTopicId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {topicsForNewSubj.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Tên bài học (ví dụ: Bài 38. Ôn tập mở rộng)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
            <input
              type="text"
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Mô tả ngắn nội dung trọng tâm của bài học"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleAddLesson}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Lưu bài học
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Tên bài học</th>
                <th className="py-3 px-4">Chuyên đề</th>
                <th className="py-3 px-4">Môn học</th>
                <th className="py-3 px-4 text-right">Câu hỏi</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((lesson) => {
                const subj = data.subjects.find((s) => s.id === lesson.subjectId);
                const topic = data.topics.find((t) => t.id === lesson.topicId);
                const sameSubjTopics = data.topics.filter(
                  (t) => t.subjectId === lesson.subjectId,
                );
                const qCount = data.questions.filter((q) => q.lessonId === lesson.id).length;
                const isEditing = editingId === lesson.id;
                const isConfirmDelete = confirmDeleteId === lesson.id;

                return (
                  <tr
                    key={lesson.id}
                    className={`hover:bg-slate-50/70 ${!lesson.published ? 'bg-slate-50/60 opacity-75' : ''}`}
                  >
                    <td className="py-3 px-4">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-sm"
                          />
                          <input
                            type="text"
                            value={editSummary}
                            onChange={(e) => setEditSummary(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                          />
                        </div>
                      ) : (
                        <>
                          <p className="font-semibold text-slate-900">{lesson.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5 line-clamp-1">
                            {lesson.summary}
                          </p>
                        </>
                      )}
                    </td>
                    <td className="py-3 px-4 text-xs text-slate-600">
                      {isEditing ? (
                        <select
                          value={editTopicId}
                          onChange={(e) => setEditTopicId(e.target.value)}
                          className="w-full max-w-[220px] px-2 py-1.5 rounded border border-slate-300 bg-white text-xs"
                        >
                          {sameSubjTopics.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.title}
                            </option>
                          ))}
                        </select>
                      ) : (
                        topic?.title ?? lesson.topicId
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {subj?.name ?? lesson.subjectId}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {qCount}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          lesson.published ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {lesson.published ? 'Đang hiển thị' : 'Đang ẩn'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateCms(
                                (prev) => ({
                                  ...prev,
                                  lessonOverrides: {
                                    ...prev.lessonOverrides,
                                    [lesson.id]: {
                                      ...prev.lessonOverrides[lesson.id],
                                      title: editTitle.trim() || lesson.title,
                                      summary: editSummary.trim() || lesson.summary,
                                      topicId: editTopicId || lesson.topicId,
                                    },
                                  },
                                }),
                                'Quản lý bài học',
                                'Cập nhật bài học',
                                editTitle.trim() || lesson.title,
                              );
                              setEditingId(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Lưu</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : isConfirmDelete ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateCms(
                                (prev) => ({
                                  ...prev,
                                  customLessons: prev.customLessons.filter(
                                    (l) => l.id !== lesson.id,
                                  ),
                                  deletedLessonIds: Array.from(
                                    new Set([...(prev.deletedLessonIds ?? []), lesson.id]),
                                  ),
                                }),
                                'Quản lý bài học',
                                'Xóa bài học',
                                lesson.title,
                              );
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(lesson.id);
                              setEditTitle(lesson.title);
                              setEditSummary(lesson.summary);
                              setEditTopicId(lesson.topicId);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPub = !lesson.published;
                              onUpdateCms(
                                (prev) => ({
                                  ...prev,
                                  lessonOverrides: {
                                    ...prev.lessonOverrides,
                                    [lesson.id]: {
                                      ...prev.lessonOverrides[lesson.id],
                                      published: nextPub,
                                    },
                                  },
                                }),
                                'Quản lý bài học',
                                nextPub ? 'Hiện bài học' : 'Ẩn bài học',
                                lesson.title,
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            {lesson.published ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Ẩn</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-emerald-700" />
                                <span>Hiện</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(lesson.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 8. QUẢN LÝ CHUYÊN ĐỀ (Topics — Thêm / Sửa / Ẩn-Hiện / Xóa)
 * ============================================================================ */
export const AdminTopicsSection: React.FC<AdminSectionCommonProps> = ({
  data,
  globalSearch,
  onUpdateCms,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editSummary, setEditSummary] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [showAdd, setShowAdd] = useState(false);
  const [newSubj, setNewSubj] = useState<SubjectId>(data.subjects[0]?.id ?? 'toan');
  const [newTitle, setNewTitle] = useState('');
  const [newSummary, setNewSummary] = useState('');

  const query = (search || globalSearch).trim().toLowerCase();
  const filtered = useMemo(() => {
    return data.topics.filter((t) => {
      if (subjectFilter !== 'all' && t.subjectId !== subjectFilter) return false;
      if (statusFilter === 'published' && !t.published) return false;
      if (statusFilter === 'hidden' && t.published) return false;
      if (
        query &&
        !t.title.toLowerCase().includes(query) &&
        !t.description.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [data.topics, query, statusFilter, subjectFilter]);

  const handleAddTopic = () => {
    if (!newTitle.trim()) return;
    const topic: TopicMeta = {
      id: `topic_custom_${newSubj}_${Date.now()}`,
      subjectId: newSubj,
      title: newTitle.trim(),
      description: newSummary.trim() || 'Chuyên đề mở rộng do giáo viên thiết lập.',
      order: data.topics.filter((t) => t.subjectId === newSubj).length + 1,
    };
    onUpdateCms(
      (prev) => ({
        ...prev,
        customTopics: [...prev.customTopics, topic],
      }),
      'Quản lý chuyên đề',
      'Thêm chuyên đề mới',
      topic.title,
    );
    setNewTitle('');
    setNewSummary('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1">
          <div className="relative flex-1 min-w-[180px] max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên chuyên đề..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
            />
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
          >
            <option value="all">Tất cả môn học ({data.topics.length} chuyên đề)</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'hidden')}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
          >
            <option value="all">Tất cả trạng thái</option>
            <option value="published">Đang hiển thị</option>
            <option value="hidden">Đang ẩn</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm chuyên đề</span>
        </button>
      </div>

      {showAdd && (
        <div className="bg-white border border-sky-300 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900">Tạo chuyên đề mới</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <select
              value={newSubj}
              onChange={(e) => setNewSubj(e.target.value as SubjectId)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {data.subjects.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Tên chuyên đề"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
            <input
              type="text"
              value={newSummary}
              onChange={(e) => setNewSummary(e.target.value)}
              placeholder="Mô tả trọng tâm kiến thức"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-3"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleAddTopic}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Lưu chuyên đề
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Chuyên đề</th>
                <th className="py-3 px-4">Môn học</th>
                <th className="py-3 px-4 text-right">Số bài học</th>
                <th className="py-3 px-4 text-right">Số câu hỏi</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filtered.map((t) => {
                const subj = data.subjects.find((s) => s.id === t.subjectId);
                const lCount = data.lessons.filter((l) => l.topicId === t.id).length;
                const qCount = data.questions.filter((q) => q.topicId === t.id).length;
                const isEditing = editingId === t.id;
                const isConfirmDelete = confirmDeleteId === t.id;

                return (
                  <tr
                    key={t.id}
                    className={`hover:bg-slate-50/70 ${!t.published ? 'bg-slate-50/60 opacity-75' : ''}`}
                  >
                    <td className="py-3 px-4">
                      {isEditing ? (
                        <div className="space-y-2">
                          <input
                            type="text"
                            value={editTitle}
                            onChange={(e) => setEditTitle(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-sm"
                          />
                          <input
                            type="text"
                            value={editSummary}
                            onChange={(e) => setEditSummary(e.target.value)}
                            className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                          />
                        </div>
                      ) : (
                        <>
                          <p className="font-semibold text-slate-900">{t.title}</p>
                          <p className="text-xs text-slate-500 mt-0.5">{t.description}</p>
                        </>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {subj?.name ?? t.subjectId}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{lCount}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-sky-700 tabular-nums">
                      {qCount}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          t.published ? 'text-emerald-700' : 'text-amber-700'
                        }`}
                      >
                        {t.published ? 'Đang hiển thị' : 'Đang ẩn'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      {isEditing ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateCms(
                                (prev) => ({
                                  ...prev,
                                  topicOverrides: {
                                    ...prev.topicOverrides,
                                    [t.id]: {
                                      ...prev.topicOverrides[t.id],
                                      title: editTitle.trim() || t.title,
                                      description: editSummary.trim() || t.description,
                                    },
                                  },
                                }),
                                'Quản lý chuyên đề',
                                'Cập nhật chuyên đề',
                                editTitle.trim() || t.title,
                              );
                              setEditingId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                          >
                            Lưu
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : isConfirmDelete ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateCms(
                                (prev) => ({
                                  ...prev,
                                  customTopics: prev.customTopics.filter((x) => x.id !== t.id),
                                  deletedTopicIds: Array.from(
                                    new Set([...(prev.deletedTopicIds ?? []), t.id]),
                                  ),
                                }),
                                'Quản lý chuyên đề',
                                'Xóa chuyên đề',
                                t.title,
                              );
                              setConfirmDeleteId(null);
                            }}
                            className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(null)}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </div>
                      ) : (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingId(t.id);
                              setEditTitle(t.title);
                              setEditSummary(t.description);
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextPub = !t.published;
                              onUpdateCms(
                                (prev) => ({
                                  ...prev,
                                  topicOverrides: {
                                    ...prev.topicOverrides,
                                    [t.id]: {
                                      ...prev.topicOverrides[t.id],
                                      published: nextPub,
                                    },
                                  },
                                }),
                                'Quản lý chuyên đề',
                                nextPub ? 'Hiện chuyên đề' : 'Ẩn chuyên đề',
                                t.title,
                              );
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            {t.published ? (
                              <>
                                <EyeOff className="w-3.5 h-3.5" />
                                <span>Ẩn</span>
                              </>
                            ) : (
                              <>
                                <Eye className="w-3.5 h-3.5 text-emerald-700" />
                                <span>Hiện</span>
                              </>
                            )}
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteId(t.id)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                            <span>Xóa</span>
                          </button>
                        </div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 9. BẢN ĐỒ KIẾN THỨC (Knowledge Map — Thêm / Sửa / Ẩn-Hiện / Xóa)
 * ============================================================================ */
export const AdminKnowledgeMapSection: React.FC<AdminSectionCommonProps> = ({
  data,
  adminCloud,
  onSelectSection,
  onUpdateCms,
}) => {
  const [activeSubj, setActiveSubj] = useState<SubjectId>(data.subjects[0]?.id ?? 'toan');
  const [showAddUnit, setShowAddUnit] = useState(false);
  const [unitTopicId, setUnitTopicId] = useState('');
  const [unitLessonId, setUnitLessonId] = useState('');
  const [unitTitle, setUnitTitle] = useState('');
  const [unitDesc, setUnitDesc] = useState('');
  const [editingUnitId, setEditingUnitId] = useState<string | null>(null);
  const [editUnitTitle, setEditUnitTitle] = useState('');
  const [editUnitDesc, setEditUnitDesc] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const topics = useMemo(
    () => data.topics.filter((t) => t.subjectId === activeSubj),
    [activeSubj, data.topics],
  );
  const resolvedUnitTopicId = unitTopicId || topics[0]?.id || '';
  const lessonsForUnitTopic = useMemo(
    () => data.lessons.filter((l) => l.topicId === resolvedUnitTopicId),
    [data.lessons, resolvedUnitTopicId],
  );
  const resolvedUnitLessonId = unitLessonId || lessonsForUnitTopic[0]?.id || '';

  const knowledgeUnitsForSubj = useMemo(
    () =>
      adminCloud.allKnowledgeUnits.filter(
        (ku) => ku.subjectId === activeSubj && ku.status !== 'archived',
      ),
    [activeSubj, adminCloud.allKnowledgeUnits],
  );

  const handleAddUnit = async () => {
    if (!unitTitle.trim() || !resolvedUnitTopicId || !resolvedUnitLessonId) return;
    const id = `ku_${activeSubj}_${Date.now()}`;
    await upsertKnowledgeUnitDoc({
      id,
      subjectId: activeSubj,
      topicId: resolvedUnitTopicId,
      lessonId: resolvedUnitLessonId,
      title: unitTitle.trim(),
      description: unitDesc.trim() || undefined,
      order: knowledgeUnitsForSubj.length + 1,
      status: 'published',
    });
    await writeAdminLogDoc({
      section: 'Bản đồ kiến thức',
      action: 'Thêm đơn vị kiến thức',
      targetCollection: 'knowledgeUnits',
      targetId: id,
      detail: unitTitle.trim(),
    });
    setUnitTitle('');
    setUnitDesc('');
    setShowAddUnit(false);
    setNotice('Đã thêm đơn vị kiến thức mới lên Cloud Firestore.');
  };

  return (
    <div className="space-y-5">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          {data.subjects.map((s) => (
            <button
              key={s.id}
              type="button"
              onClick={() => {
                setActiveSubj(s.id);
                setUnitTopicId('');
                setUnitLessonId('');
              }}
              className={`px-3.5 py-2 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                activeSubj === s.id
                  ? 'bg-slate-900 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {s.name}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAddUnit((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm đơn vị kiến thức</span>
        </button>
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-2.5 text-xs font-semibold text-emerald-800 flex items-center justify-between">
          <span>{notice}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-emerald-700 hover:underline cursor-pointer"
          >
            Đóng
          </button>
        </div>
      )}

      {showAddUnit && (
        <div className="bg-white border border-sky-300 rounded-xl p-5 space-y-3">
          <h3 className="font-display text-sm font-bold text-slate-900">
            Tạo đơn vị kiến thức gắn theo Chuyên đề & Bài học
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <select
              value={resolvedUnitTopicId}
              onChange={(e) => {
                setUnitTopicId(e.target.value);
                setUnitLessonId('');
              }}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {topics.map((t) => (
                <option key={t.id} value={t.id}>
                  {t.title}
                </option>
              ))}
            </select>
            <select
              value={resolvedUnitLessonId}
              onChange={(e) => setUnitLessonId(e.target.value)}
              className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
            >
              {lessonsForUnitTopic.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={unitTitle}
              onChange={(e) => setUnitTitle(e.target.value)}
              placeholder="Tên đơn vị kiến thức (ví dụ: Đọc viết số có sáu chữ số)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
            <input
              type="text"
              value={unitDesc}
              onChange={(e) => setUnitDesc(e.target.value)}
              placeholder="Mô tả mục tiêu kiến thức / kỹ năng cần đạt (tùy chọn)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddUnit(false)}
              className="px-3.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              disabled={!unitTitle.trim() || !resolvedUnitLessonId}
              onClick={() => void handleAddUnit()}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              Lưu đơn vị kiến thức
            </button>
          </div>
        </div>
      )}

      <div className="space-y-4">
        {topics.map((topic) => {
          const lessons = data.lessons.filter((l) => l.topicId === topic.id);
          const topicQs = data.questions.filter((q) => q.topicId === topic.id).length;

          return (
            <div
              key={topic.id}
              className={`bg-white border border-slate-200 rounded-xl p-5 space-y-4 ${
                !topic.published ? 'opacity-75 bg-slate-50/70' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="font-display text-base font-bold text-slate-900">
                      {topic.title}
                    </h3>
                    {!topic.published && (
                      <span className="text-[11px] font-semibold text-amber-700">(Đang ẩn)</span>
                    )}
                  </div>
                  <p className="text-xs text-slate-500 mt-0.5">{topic.description}</p>
                </div>
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs font-semibold text-sky-700 tabular-nums">
                    {lessons.length} bài học · {topicQs} câu hỏi
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextPub = !topic.published;
                      onUpdateCms(
                        (prev) => ({
                          ...prev,
                          topicOverrides: {
                            ...prev.topicOverrides,
                            [topic.id]: {
                              ...prev.topicOverrides[topic.id],
                              published: nextPub,
                            },
                          },
                        }),
                        'Bản đồ kiến thức',
                        nextPub ? 'Hiện chuyên đề' : 'Ẩn chuyên đề',
                        topic.title,
                      );
                    }}
                    className="px-2 py-1 rounded border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                  >
                    {topic.published ? 'Ẩn' : 'Hiện'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
                {lessons.map((lesson) => {
                  const lQs = data.questions.filter((q) => q.lessonId === lesson.id);
                  const lessonUnits = knowledgeUnitsForSubj.filter(
                    (ku) => ku.lessonId === lesson.id,
                  );
                  const coveragePct = Math.min(100, Math.round((lQs.length / 10) * 100));

                  return (
                    <div
                      key={lesson.id}
                      className={`rounded-lg border border-slate-200 bg-slate-50/50 p-3.5 space-y-2.5 ${
                        !lesson.published ? 'opacity-70' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-sm font-semibold text-slate-900 leading-snug">
                          {lesson.title}
                          {!lesson.published && (
                            <span className="ml-1.5 text-[11px] font-normal text-amber-700">
                              (Đang ẩn)
                            </span>
                          )}
                        </p>
                        <span
                          className={`font-mono text-xs font-bold tabular-nums shrink-0 ${
                            lQs.length === 0 ? 'text-rose-600' : 'text-slate-700'
                          }`}
                        >
                          {lQs.length} câu
                        </span>
                      </div>

                      <div className="h-1.5 rounded-full bg-slate-200 overflow-hidden">
                        <div
                          className={`h-full rounded-full ${
                            lQs.length === 0 ? 'bg-rose-400' : 'bg-sky-600'
                          }`}
                          style={{ width: `${Math.max(4, coveragePct)}%` }}
                        />
                      </div>

                      {lessonUnits.length > 0 && (
                        <div className="space-y-1.5 pt-1 border-t border-slate-200/80">
                          {lessonUnits.map((ku) => {
                            const isEditKu = editingUnitId === ku.id;
                            return (
                              <div
                                key={ku.id}
                                className="rounded bg-white border border-slate-200 px-2.5 py-1.5 text-xs space-y-1"
                              >
                                {isEditKu ? (
                                  <div className="space-y-1.5">
                                    <input
                                      type="text"
                                      value={editUnitTitle}
                                      onChange={(e) => setEditUnitTitle(e.target.value)}
                                      className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                                    />
                                    <input
                                      type="text"
                                      value={editUnitDesc}
                                      onChange={(e) => setEditUnitDesc(e.target.value)}
                                      placeholder="Mô tả..."
                                      className="w-full px-2 py-1 rounded border border-slate-300 text-[11px]"
                                    />
                                    <div className="flex justify-end gap-1">
                                      <button
                                        type="button"
                                        onClick={() => setEditingUnitId(null)}
                                        className="px-2 py-0.5 rounded border border-slate-300 text-[11px] cursor-pointer"
                                      >
                                        Hủy
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          void (async () => {
                                            await upsertKnowledgeUnitDoc({
                                              id: ku.id,
                                              subjectId: ku.subjectId,
                                              topicId: ku.topicId,
                                              lessonId: ku.lessonId,
                                              title: editUnitTitle.trim() || ku.title,
                                              description: editUnitDesc.trim() || undefined,
                                              order: ku.order,
                                              status: ku.status,
                                            });
                                            setEditingUnitId(null);
                                          })();
                                        }}
                                        className="px-2 py-0.5 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                                      >
                                        Lưu
                                      </button>
                                    </div>
                                  </div>
                                ) : (
                                  <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                      <p
                                        className={`font-semibold ${
                                          ku.status === 'draft'
                                            ? 'text-slate-400 line-through'
                                            : 'text-slate-800'
                                        }`}
                                      >
                                        {ku.title}
                                      </p>
                                      {ku.description && (
                                        <p className="text-[11px] text-slate-500">
                                          {ku.description}
                                        </p>
                                      )}
                                    </div>
                                    <div className="flex items-center gap-1 shrink-0">
                                      <button
                                        type="button"
                                        title="Sửa đơn vị kiến thức"
                                        onClick={() => {
                                          setEditingUnitId(ku.id);
                                          setEditUnitTitle(ku.title);
                                          setEditUnitDesc(ku.description ?? '');
                                        }}
                                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                      >
                                        <Pencil className="w-3 h-3" />
                                      </button>
                                      <button
                                        type="button"
                                        title={ku.status === 'published' ? 'Ẩn' : 'Hiện'}
                                        onClick={() => {
                                          void upsertKnowledgeUnitDoc({
                                            id: ku.id,
                                            subjectId: ku.subjectId,
                                            topicId: ku.topicId,
                                            lessonId: ku.lessonId,
                                            title: ku.title,
                                            description: ku.description,
                                            order: ku.order,
                                            status:
                                              ku.status === 'published' ? 'draft' : 'published',
                                          });
                                        }}
                                        className="p-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                                      >
                                        {ku.status === 'published' ? (
                                          <EyeOff className="w-3 h-3" />
                                        ) : (
                                          <Eye className="w-3 h-3 text-emerald-700" />
                                        )}
                                      </button>
                                      <button
                                        type="button"
                                        title="Xóa đơn vị kiến thức"
                                        onClick={() => {
                                          void (async () => {
                                            await deleteKnowledgeUnitDoc(ku.id);
                                            await writeAdminLogDoc({
                                              section: 'Bản đồ kiến thức',
                                              action: 'Xóa đơn vị kiến thức',
                                              targetCollection: 'knowledgeUnits',
                                              targetId: ku.id,
                                              detail: ku.title,
                                            });
                                          })();
                                        }}
                                        className="p-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                                      >
                                        <Trash2 className="w-3 h-3" />
                                      </button>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      )}

                      <div className="flex items-center justify-between gap-2 text-xs text-slate-500 pt-0.5">
                        <button
                          type="button"
                          onClick={() => {
                            const nextPub = !lesson.published;
                            onUpdateCms(
                              (prev) => ({
                                ...prev,
                                lessonOverrides: {
                                  ...prev.lessonOverrides,
                                  [lesson.id]: {
                                    ...prev.lessonOverrides[lesson.id],
                                    published: nextPub,
                                  },
                                },
                              }),
                              'Bản đồ kiến thức',
                              nextPub ? 'Hiện bài học' : 'Ẩn bài học',
                              lesson.title,
                            );
                          }}
                          className="text-slate-600 hover:text-slate-900 font-semibold cursor-pointer"
                        >
                          {lesson.published ? 'Ẩn bài' : 'Hiện bài'}
                        </button>
                        {lQs[0] ? (
                          <button
                            type="button"
                            onClick={() => onSelectSection('questions', lQs[0].id)}
                            className="text-sky-700 hover:underline font-semibold cursor-pointer"
                          >
                            Xem câu hỏi
                          </button>
                        ) : (
                          <span className="text-rose-600">Chưa có câu hỏi</span>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 10. QUẢN LÝ ĐÁP ÁN VÀ LỜI GIẢI (Sửa đáp án + Lời giải 3 bước + Ẩn/Xóa)
 * ============================================================================ */
export const AdminAnswersSolutionsSection: React.FC<AdminSectionCommonProps> = ({
  data,
  globalSearch,
  onUpdateCms,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'published' | 'hidden'>('all');
  const [search, setSearch] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [step1, setStep1] = useState('');
  const [step2, setStep2] = useState('');
  const [step3, setStep3] = useState('');
  const [editCorrectOptId, setEditCorrectOptId] = useState('');
  const [editModelAnswer, setEditModelAnswer] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const query = (search || globalSearch).trim().toLowerCase();
  const rows = useMemo(() => {
    return data.questions
      .filter((q) => {
        if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) return false;
        if (statusFilter === 'published' && !q.published) return false;
        if (statusFilter === 'hidden' && q.published) return false;
        if (
          query &&
          !q.prompt.toLowerCase().includes(query) &&
          !q.hints.step3.toLowerCase().includes(query)
        ) {
          return false;
        }
        return true;
      })
      .slice(0, 40);
  }, [data.questions, query, statusFilter, subjectFilter]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Tìm theo câu hỏi hoặc lời giải..."
            className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
        >
          <option value="all">Tất cả môn học</option>
          {data.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'published' | 'hidden')}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
        >
          <option value="all">Tất cả trạng thái</option>
          <option value="published">Đang hiển thị</option>
          <option value="hidden">Đang ẩn</option>
        </select>
      </div>

      <div className="space-y-3">
        {rows.map((q) => {
          const isEditing = editingId === q.id;
          const isConfirmDel = confirmDeleteId === q.id;

          return (
            <div
              key={q.id}
              className={`bg-white border border-slate-200 rounded-xl p-5 space-y-3 ${
                !q.published ? 'bg-slate-50/70 opacity-75' : ''
              }`}
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1 max-w-3xl">
                  <p className="font-mono text-xs text-slate-400">
                    {q.id} · {getQuestionTypeLabel(q.type)}{' '}
                    {!q.published && <span className="text-amber-700 font-sans font-semibold">· Đang ẩn</span>}
                  </p>
                  <p className="text-sm font-semibold text-slate-900">{q.prompt}</p>
                  <p className="text-xs text-emerald-800 font-medium">
                    Đáp án chuẩn: {getCorrectAnswerSummary(q)}
                  </p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      if (isEditing) {
                        setEditingId(null);
                      } else {
                        setEditingId(q.id);
                        setStep1(q.hints.step1);
                        setStep2(q.hints.step2);
                        setStep3(q.hints.step3);
                        setEditCorrectOptId(q.type === 'multiple_choice' ? q.correctOptionId : '');
                        setEditModelAnswer(q.type === 'essay' ? q.modelAnswer : '');
                      }
                    }}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {isEditing ? 'Đóng' : 'Sửa đáp án & lời giải'}
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      const nextPub = !q.published;
                      onUpdateCms(
                        (prev) => ({
                          ...prev,
                          questionOverrides: {
                            ...prev.questionOverrides,
                            [q.id]: {
                              ...prev.questionOverrides[q.id],
                              published: nextPub,
                            },
                          },
                        }),
                        'Đáp án và lời giải',
                        nextPub ? 'Hiện câu hỏi' : 'Ẩn câu hỏi',
                        q.id,
                      );
                    }}
                    className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                  >
                    {q.published ? 'Ẩn' : 'Hiện'}
                  </button>

                  {isConfirmDel ? (
                    <>
                      <button
                        type="button"
                        onClick={() => {
                          onUpdateCms(
                            (prev) => ({
                              ...prev,
                              customQuestions: prev.customQuestions.filter((x) => x.id !== q.id),
                              deletedQuestionIds: Array.from(
                                new Set([...prev.deletedQuestionIds, q.id]),
                              ),
                            }),
                            'Đáp án và lời giải',
                            'Xóa câu hỏi',
                            q.id,
                          );
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
                      >
                        Xác nhận xóa
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Hủy
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setConfirmDeleteId(q.id)}
                      className="px-2.5 py-1.5 rounded-lg border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer"
                    >
                      Xóa
                    </button>
                  )}
                </div>
              </div>

              {isEditing ? (
                <div className="pt-3 border-t border-slate-100 space-y-3">
                  {q.type === 'multiple_choice' && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        Chọn đáp án đúng (Trắc nghiệm)
                      </span>
                      <select
                        value={editCorrectOptId}
                        onChange={(e) => setEditCorrectOptId(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-xs"
                      >
                        {q.options.map((opt, idx) => (
                          <option key={opt.id} value={opt.id}>
                            {String.fromCharCode(65 + idx)}. {opt.text}
                          </option>
                        ))}
                      </select>
                    </label>
                  )}

                  {q.type === 'essay' && (
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        Đáp án mẫu / Gợi ý chấm tự luận
                      </span>
                      <textarea
                        rows={2}
                        value={editModelAnswer}
                        onChange={(e) => setEditModelAnswer(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </label>
                  )}

                  <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        Bước 1: Định hướng
                      </span>
                      <textarea
                        rows={3}
                        value={step1}
                        onChange={(e) => setStep1(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        Bước 2: Phương pháp
                      </span>
                      <textarea
                        rows={3}
                        value={step2}
                        onChange={(e) => setStep2(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-xs font-semibold text-slate-700">
                        Bước 3: Lời giải chi tiết
                      </span>
                      <textarea
                        rows={3}
                        value={step3}
                        onChange={(e) => setStep3(e.target.value)}
                        className="w-full px-3 py-2 rounded-lg border border-slate-300 text-xs"
                      />
                    </label>
                  </div>
                  <div className="flex justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="px-3 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                    >
                      Hủy
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        onUpdateCms(
                          (prev) => ({
                            ...prev,
                            questionOverrides: {
                              ...prev.questionOverrides,
                              [q.id]: {
                                ...prev.questionOverrides[q.id],
                                ...(q.type === 'multiple_choice' && editCorrectOptId
                                  ? { correctOptionId: editCorrectOptId }
                                  : {}),
                                ...(q.type === 'essay' && editModelAnswer.trim()
                                  ? { modelAnswer: editModelAnswer.trim() }
                                  : {}),
                                hints: {
                                  step1: step1.trim() || q.hints.step1,
                                  step2: step2.trim() || q.hints.step2,
                                  step3: step3.trim() || q.hints.step3,
                                },
                              },
                            },
                          }),
                          'Đáp án và lời giải',
                          'Cập nhật đáp án và lời giải 3 bước',
                          q.id,
                        );
                        setEditingId(null);
                      }}
                      className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>Lưu thay đổi</span>
                    </button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-3 gap-3 pt-2 border-t border-slate-100 text-xs text-slate-600">
                  <div>
                    <strong className="text-slate-800">Bước 1:</strong> {q.hints.step1}
                  </div>
                  <div>
                    <strong className="text-slate-800">Bước 2:</strong> {q.hints.step2}
                  </div>
                  <div>
                    <strong className="text-slate-800">Bước 3:</strong> {q.hints.step3}
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ============================================================================
 * 11. QUẢN LÝ THANG ĐIỂM (Scoring Scales + Liên kết bộ đề + Ẩn/Xóa)
 * ============================================================================ */
export const AdminScoringSection: React.FC<AdminSectionCommonProps> = ({
  data,
  onUpdateCms,
}) => {
  const UNASSIGNED_KEY = '__unassigned__';
  const [selectedExamId, setSelectedExamId] = useState<string>(data.exams[0]?.id ?? UNASSIGNED_KEY);
  const [pointDrafts, setPointDrafts] = useState<Record<string, string>>({});
  const [attachQId, setAttachQId] = useState('');

  const isUnassignedMode = selectedExamId === UNASSIGNED_KEY;
  const selectedExam = isUnassignedMode
    ? null
    : data.exams.find((e) => e.id === selectedExamId) ?? data.exams[0] ?? null;

  const unassignedQuestions = useMemo(
    () => data.questions.filter((q) => q.examIds.length === 0),
    [data.questions],
  );

  const activeQuestions = useMemo(() => {
    if (isUnassignedMode) return unassignedQuestions;
    return selectedExam
      ? data.questions.filter((q) => q.examIds.includes(selectedExam.id))
      : [];
  }, [data.questions, isUnassignedMode, selectedExam, unassignedQuestions]);

  const attachableQuestions = useMemo(() => {
    if (!selectedExam) return [];
    return data.questions.filter(
      (q) => q.subjectId === selectedExam.subjectId && !q.examIds.includes(selectedExam.id),
    );
  }, [data.questions, selectedExam]);

  const currentTotal =
    Math.round(activeQuestions.reduce((sum, q) => sum + q.points, 0) * 100) / 100;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
      <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700">
          Rà soát tổng điểm {data.exams.length} bộ đề & câu hỏi độc lập
        </div>
        <div className="max-h-[560px] overflow-y-auto divide-y divide-slate-100">
          <button
            type="button"
            onClick={() => {
              setSelectedExamId(UNASSIGNED_KEY);
              setPointDrafts({});
            }}
            className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
              isUnassignedMode ? 'bg-sky-50' : 'hover:bg-slate-50'
            }`}
          >
            <div>
              <p className="text-sm font-semibold text-slate-900">
                Câu hỏi độc lập (chưa gắn bộ đề)
              </p>
              <p className="text-xs text-slate-500">
                {unassignedQuestions.length} câu hỏi chỉ gắn Chuyên đề / Bài học
              </p>
            </div>
            <span className="font-mono text-xs font-bold text-slate-600 tabular-nums">
              {unassignedQuestions.length} câu
            </span>
          </button>

          {data.exams.map((ex) => {
            const qs = data.questions.filter((q) => q.examIds.includes(ex.id));
            const total = Math.round(qs.reduce((s, q) => s + q.points, 0) * 100) / 100;
            const subj = data.subjects.find((s) => s.id === ex.subjectId);
            const isActive = !isUnassignedMode && ex.id === selectedExam?.id;
            const isExact10 = Math.abs(total - 10) < 0.01;

            return (
              <button
                key={ex.id}
                type="button"
                onClick={() => {
                  setSelectedExamId(ex.id);
                  setPointDrafts({});
                  setAttachQId('');
                }}
                className={`w-full text-left px-4 py-3 flex items-center justify-between gap-2 transition-colors cursor-pointer ${
                  isActive ? 'bg-sky-50' : 'hover:bg-slate-50'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {ex.title}
                    {!ex.published && (
                      <span className="ml-1.5 text-[11px] font-normal text-amber-700">(Ẩn)</span>
                    )}
                  </p>
                  <p className="text-xs text-slate-500">
                    {subj?.name} · {qs.length} câu
                  </p>
                </div>
                <span
                  className={`font-mono text-xs font-bold tabular-nums ${
                    isExact10 ? 'text-emerald-700' : 'text-amber-700'
                  }`}
                >
                  {total}đ
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200">
          <div>
            <h3 className="font-display text-base font-bold text-slate-900">
              {isUnassignedMode
                ? 'Thang điểm câu hỏi chưa gắn bộ đề'
                : `Chi tiết phân bổ điểm — ${selectedExam?.title ?? ''}`}
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Chỉnh điểm trực tiếp, gắn thêm hoặc gỡ câu hỏi khỏi bộ đề
            </p>
          </div>
          {!isUnassignedMode && (
            <div
              className={`font-mono text-sm font-bold tabular-nums ${
                Math.abs(currentTotal - 10) < 0.01 ? 'text-emerald-700' : 'text-amber-700'
              }`}
            >
              Tổng: {currentTotal} / 10 điểm
            </div>
          )}
        </div>

        {/* Quick attach existing question into this exam */}
        {selectedExam && attachableQuestions.length > 0 && (
          <div className="rounded-lg bg-slate-50 border border-slate-200 p-3 flex flex-wrap items-center gap-2">
            <select
              value={attachQId}
              onChange={(e) => setAttachQId(e.target.value)}
              className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg border border-slate-300 bg-white text-xs"
            >
              <option value="">-- Chọn câu hỏi cùng môn để gắn thêm vào đề này --</option>
              {attachableQuestions.slice(0, 120).map((q) => (
                <option key={q.id} value={q.id}>
                  [{q.points}đ] {q.prompt.slice(0, 75)}
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={!attachQId}
              onClick={() => {
                const target = data.questions.find((q) => q.id === attachQId);
                if (!target) return;
                const nextExamIds = Array.from(new Set([...target.examIds, selectedExam.id]));
                onUpdateCms(
                  (prev) => ({
                    ...prev,
                    questionOverrides: {
                      ...prev.questionOverrides,
                      [target.id]: {
                        ...prev.questionOverrides[target.id],
                        examIds: nextExamIds,
                      },
                    },
                  }),
                  'Quản lý thang điểm',
                  'Gắn câu hỏi vào bộ đề',
                  `${target.id} → ${selectedExam.title}`,
                );
                setAttachQId('');
              }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
            >
              <Link2 className="w-3.5 h-3.5" />
              <span>Gắn vào đề</span>
            </button>
          </div>
        )}

        <div className="divide-y divide-slate-100">
          {activeQuestions.length === 0 ? (
            <p className="py-6 text-sm text-slate-500 text-center">
              Chưa có câu hỏi nào trong mục này.
            </p>
          ) : (
            activeQuestions.map((q, idx) => {
              const draftVal = pointDrafts[q.id] ?? String(q.points);
              const changed =
                pointDrafts[q.id] !== undefined && Number(pointDrafts[q.id]) !== q.points;

              return (
                <div
                  key={q.id}
                  className={`py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                    !q.published ? 'opacity-65' : ''
                  }`}
                >
                  <div className="space-y-0.5 max-w-xl">
                    <p className="text-sm font-medium text-slate-900 line-clamp-2">
                      <span className="font-mono text-slate-500 mr-1.5">Câu {idx + 1}.</span>
                      {q.prompt}
                    </p>
                    <p className="text-xs text-slate-500">
                      {getQuestionTypeLabel(q.type)}
                      {!q.published && ' · Đang ẩn'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <input
                      type="number"
                      step="0.25"
                      min="0.25"
                      max="10"
                      value={draftVal}
                      onChange={(e) =>
                        setPointDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      className="w-20 px-2.5 py-1.5 rounded-lg border border-slate-300 text-right font-mono text-sm"
                    />
                    <button
                      type="button"
                      disabled={!changed}
                      onClick={() => {
                        const pts = Math.max(0.25, Number(draftVal) || q.points);
                        onUpdateCms(
                          (prev) => ({
                            ...prev,
                            questionOverrides: {
                              ...prev.questionOverrides,
                              [q.id]: {
                                ...prev.questionOverrides[q.id],
                                points: pts,
                              },
                            },
                          }),
                          'Quản lý thang điểm',
                          'Điều chỉnh điểm câu hỏi',
                          `${q.id}: ${q.points}đ → ${pts}đ`,
                        );
                        setPointDrafts((prev) => {
                          const next = { ...prev };
                          delete next[q.id];
                          return next;
                        });
                      }}
                      className="px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-35 cursor-pointer"
                    >
                      Lưu
                    </button>
                    {selectedExam && (
                      <button
                        type="button"
                        title="Gỡ câu hỏi khỏi bộ đề này (không xóa câu hỏi khỏi ngân hàng)"
                        onClick={() => {
                          const nextExamIds = q.examIds.filter((id) => id !== selectedExam.id);
                          onUpdateCms(
                            (prev) => ({
                              ...prev,
                              questionOverrides: {
                                ...prev.questionOverrides,
                                [q.id]: {
                                  ...prev.questionOverrides[q.id],
                                  examIds: nextExamIds,
                                },
                              },
                            }),
                            'Quản lý thang điểm',
                            'Gỡ câu hỏi khỏi bộ đề',
                            `${q.id} khỏi ${selectedExam.title}`,
                          );
                        }}
                        className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-600 cursor-pointer"
                      >
                        <Unlink className="w-3.5 h-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      title={q.published ? 'Ẩn câu hỏi' : 'Hiện câu hỏi'}
                      onClick={() => {
                        const nextPub = !q.published;
                        onUpdateCms(
                          (prev) => ({
                            ...prev,
                            questionOverrides: {
                              ...prev.questionOverrides,
                              [q.id]: {
                                ...prev.questionOverrides[q.id],
                                published: nextPub,
                              },
                            },
                          }),
                          'Quản lý thang điểm',
                          nextPub ? 'Hiện câu hỏi' : 'Ẩn câu hỏi',
                          q.id,
                        );
                      }}
                      className="p-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-600 cursor-pointer"
                    >
                      {q.published ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5 text-emerald-700" />
                      )}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 12. QUẢN LÝ HÌNH ẢNH (Media — Thêm / Sửa / Ẩn-Hiện / Xóa)
 * ============================================================================ */
export const AdminMediaSection: React.FC<AdminSectionCommonProps> = ({
  data,
  adminCloud,
  onUpdateCms,
}) => {
  const [selectedQId, setSelectedQId] = useState<string>('');
  const [imgUrlDraft, setImgUrlDraft] = useState('');
  const [captionDraft, setCaptionDraft] = useState('');
  const [mediaNotice, setMediaNotice] = useState<string | null>(null);
  const [isUploadingMedia, setIsUploadingMedia] = useState(false);

  const [editingQId, setEditingQId] = useState<string | null>(null);
  const [editUrl, setEditUrl] = useState('');
  const [editCaption, setEditCaption] = useState('');

  const questionsWithMedia = useMemo(
    () => data.questions.filter((q) => Boolean(q.imageUrl || q.angleDiagram)),
    [data.questions],
  );

  const mediaDocByQuestionId = useMemo(() => {
    const map = new Map<string, (typeof adminCloud.allMediaAssets)[number]>();
    for (const m of adminCloud.allMediaAssets) {
      if (m.questionId) map.set(m.questionId, m);
    }
    return map;
  }, [adminCloud.allMediaAssets]);

  const handleUploadLocalImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 4_000_000) {
      setMediaNotice('Vui lòng chọn ảnh dung lượng dưới 4 MB để đảm bảo tốc độ tải.');
      return;
    }
    setIsUploadingMedia(true);
    setMediaNotice('Đang tải hình ảnh lên Cloud Storage...');
    const cloudUpload = await tryUploadToCloudStorage(file, 'media_assets');
    if (cloudUpload) {
      setImgUrlDraft(cloudUpload.downloadUrl);
      setMediaNotice(
        'Đã tải ảnh lên Cloud Storage. Chọn câu hỏi và nhấn "Gắn hình ảnh" để xuất bản.',
      );
    } else {
      setMediaNotice(
        'Cloud Storage chưa bật CORS hoặc quyền ghi — vui lòng dán đường dẫn URL hình ảnh trực tiếp (ví dụ /assets/... hoặc https://...).',
      );
    }
    setIsUploadingMedia(false);
  };

  const handleAttach = async () => {
    if (!selectedQId || !imgUrlDraft.trim()) return;
    const targetQ = data.questions.find((q) => q.id === selectedQId);
    if (targetQ) {
      await upsertMediaAssetDoc({
        id: `media_${selectedQId}`,
        subjectId: targetQ.subjectId,
        questionId: selectedQId,
        title: captionDraft.trim() || `Hình minh họa câu ${selectedQId}`,
        altText: captionDraft.trim() || targetQ.prompt.slice(0, 120),
        url: imgUrlDraft.trim(),
        status: 'published',
      });
    }
    onUpdateCms(
      (prev) => ({
        ...prev,
        questionOverrides: {
          ...prev.questionOverrides,
          [selectedQId]: {
            ...prev.questionOverrides[selectedQId],
            imageUrl: imgUrlDraft.trim(),
            imageCaption: captionDraft.trim() || undefined,
          },
        },
      }),
      'Quản lý hình ảnh',
      'Gắn hình minh họa câu hỏi',
      `${selectedQId}`,
    );
    setImgUrlDraft('');
    setCaptionDraft('');
    setSelectedQId('');
    setMediaNotice(`Đã lưu và gắn hình ảnh cho câu hỏi ${selectedQId}.`);
  };

  return (
    <div className="space-y-6">
      {/* Quick Attach Image to Any Question */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Gắn hoặc thay thế hình minh họa cho câu hỏi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Hỗ trợ tải tệp hình ảnh lên Cloud Storage hoặc nhập đường dẫn hình ảnh
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <select
            value={selectedQId}
            onChange={(e) => setSelectedQId(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
          >
            <option value="">-- Chọn câu hỏi cần gắn ảnh --</option>
            {data.questions.map((q) => (
              <option key={q.id} value={q.id}>
                [{q.id}] {q.prompt.slice(0, 55)}
              </option>
            ))}
          </select>

          <input
            type="text"
            value={imgUrlDraft}
            onChange={(e) => setImgUrlDraft(e.target.value)}
            placeholder="Đường dẫn ảnh (/assets/...) hoặc tải từ máy"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />

          <input
            type="text"
            value={captionDraft}
            onChange={(e) => setCaptionDraft(e.target.value)}
            placeholder="Chú thích hình minh họa (tùy chọn)"
            className="px-3 py-2 rounded-lg border border-slate-300 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-3">
          <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>{isUploadingMedia ? 'Đang tải ảnh...' : 'Tải ảnh lên Cloud Storage'}</span>
            <input
              type="file"
              accept="image/*"
              onChange={(e) => void handleUploadLocalImage(e)}
              className="hidden"
            />
          </label>

          <button
            type="button"
            disabled={!selectedQId || !imgUrlDraft.trim() || isUploadingMedia}
            onClick={() => void handleAttach()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold disabled:opacity-40 cursor-pointer"
          >
            <ImageIcon className="w-4 h-4" />
            <span>Gắn hình ảnh vào câu hỏi</span>
          </button>
        </div>

        {mediaNotice && <p className="text-xs font-semibold text-emerald-700">{mediaNotice}</p>}
      </div>

      {/* Existing Media Library Grid */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <h3 className="font-display text-base font-bold text-slate-900">
          Thư viện hình ảnh câu hỏi & đảo môn học (
          {questionsWithMedia.length + data.subjects.length} mục)
        </h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
          {data.subjects.map((s) => (
            <div
              key={s.id}
              className="border border-slate-200 rounded-xl overflow-hidden bg-slate-50"
            >
              <div className="aspect-[4/3] bg-slate-200 overflow-hidden">
                <img
                  src={s.imageUrl}
                  alt={s.islandName}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <div className="p-3 space-y-0.5">
                <p className="text-xs font-semibold text-slate-900 truncate">{s.name}</p>
                <p className="text-[11px] text-slate-500 truncate">{s.islandName}</p>
              </div>
            </div>
          ))}

          {questionsWithMedia.map((q) => {
            const mediaDoc = mediaDocByQuestionId.get(q.id);
            const isHidden = mediaDoc?.status === 'draft';
            const isEditing = editingQId === q.id;

            return (
              <div
                key={q.id}
                className={`border border-slate-200 rounded-xl overflow-hidden bg-white flex flex-col ${
                  isHidden ? 'opacity-65' : ''
                }`}
              >
                <div className="aspect-[4/3] bg-slate-50 flex items-center justify-center p-2 overflow-hidden">
                  {q.imageUrl ? (
                    <img
                      src={q.imageUrl}
                      alt={q.imageCaption ?? q.id}
                      referrerPolicy="no-referrer"
                      className="max-h-full max-w-full object-contain"
                    />
                  ) : (
                    <div className="text-center space-y-1">
                      <BookOpen className="w-6 h-6 text-sky-600 mx-auto" />
                      <p className="text-xs font-semibold text-slate-700">
                        Hình vẽ góc hình học SVG ({q.angleDiagram?.degrees}°)
                      </p>
                    </div>
                  )}
                </div>

                <div className="p-3 space-y-2 border-t border-slate-100 flex-1 flex flex-col justify-between">
                  {isEditing ? (
                    <div className="space-y-2">
                      <input
                        type="text"
                        value={editUrl}
                        onChange={(e) => setEditUrl(e.target.value)}
                        placeholder="URL hình ảnh"
                        className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                      />
                      <input
                        type="text"
                        value={editCaption}
                        onChange={(e) => setEditCaption(e.target.value)}
                        placeholder="Chú thích ảnh"
                        className="w-full px-2 py-1 rounded border border-slate-300 text-xs"
                      />
                      <div className="flex justify-end gap-1.5">
                        <button
                          type="button"
                          onClick={() => setEditingQId(null)}
                          className="px-2 py-1 rounded border border-slate-300 text-[11px] cursor-pointer"
                        >
                          Hủy
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (!editUrl.trim()) return;
                            void upsertMediaAssetDoc({
                              id: mediaDoc?.id ?? `media_${q.id}`,
                              subjectId: q.subjectId,
                              questionId: q.id,
                              title: editCaption.trim() || `Hình minh họa câu ${q.id}`,
                              altText: editCaption.trim() || q.prompt.slice(0, 120),
                              url: editUrl.trim(),
                              status: 'published',
                            });
                            onUpdateCms(
                              (prev) => ({
                                ...prev,
                                questionOverrides: {
                                  ...prev.questionOverrides,
                                  [q.id]: {
                                    ...prev.questionOverrides[q.id],
                                    imageUrl: editUrl.trim(),
                                    imageCaption: editCaption.trim() || undefined,
                                  },
                                },
                              }),
                              'Quản lý hình ảnh',
                              'Cập nhật hình minh họa',
                              q.id,
                            );
                            setEditingQId(null);
                          }}
                          className="px-2.5 py-1 rounded bg-slate-900 text-white text-[11px] font-semibold cursor-pointer"
                        >
                          Lưu
                        </button>
                      </div>
                    </div>
                  ) : (
                    <>
                      <div className="space-y-0.5">
                        <p className="font-mono text-[11px] text-sky-700 truncate">
                          {q.id} {isHidden ? '· Đang ẩn' : ''}
                        </p>
                        <p className="text-xs text-slate-700 line-clamp-2">{q.prompt}</p>
                      </div>

                      {q.imageUrl && (
                        <div className="flex items-center justify-end gap-1.5 pt-2 border-t border-slate-100">
                          <button
                            type="button"
                            onClick={() => {
                              setEditingQId(q.id);
                              setEditUrl(q.imageUrl ?? '');
                              setEditCaption(q.imageCaption ?? '');
                            }}
                            className="px-2 py-1 rounded border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              const nextStatus = isHidden ? 'published' : 'draft';
                              void upsertMediaAssetDoc({
                                id: mediaDoc?.id ?? `media_${q.id}`,
                                subjectId: q.subjectId,
                                questionId: q.id,
                                title: q.imageCaption || `Hình minh họa câu ${q.id}`,
                                altText: q.prompt.slice(0, 120),
                                url: q.imageUrl ?? '',
                                status: nextStatus,
                              });
                              setMediaNotice(
                                nextStatus === 'draft'
                                  ? `Đã ẩn hồ sơ ảnh của câu ${q.id}.`
                                  : `Đã hiển thị lại ảnh của câu ${q.id}.`,
                              );
                            }}
                            className="px-2 py-1 rounded border border-slate-300 text-[11px] font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
                          >
                            {isHidden ? 'Hiện' : 'Ẩn'}
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              void (async () => {
                                if (mediaDoc) {
                                  await deleteMediaAssetDoc(mediaDoc.id);
                                }
                                onUpdateCms(
                                  (prev) => ({
                                    ...prev,
                                    questionOverrides: {
                                      ...prev.questionOverrides,
                                      [q.id]: {
                                        ...prev.questionOverrides[q.id],
                                        imageUrl: undefined,
                                        imageCaption: undefined,
                                      },
                                    },
                                  }),
                                  'Quản lý hình ảnh',
                                  'Xóa hình minh họa khỏi câu hỏi',
                                  q.id,
                                );
                                setMediaNotice(`Đã gỡ hình ảnh khỏi câu hỏi ${q.id}.`);
                              })();
                            }}
                            className="px-2 py-1 rounded border border-rose-200 text-[11px] font-semibold text-rose-700 hover:bg-rose-50 cursor-pointer"
                          >
                            Xóa
                          </button>
                        </div>
                      )}
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 13. CHẤM BÀI TỰ LUẬN (Manual Essay Grading — Lưu / Sửa / Xóa điểm chấm)
 * ============================================================================ */
export const AdminEssayGradingSection: React.FC<AdminSectionCommonProps> = ({
  cms,
  data,
  adminCloud,
  sessions,
  actorEmail,
  onUpdateCms,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [scoreDrafts, setScoreDrafts] = useState<Record<string, string>>({});
  const [feedbackDrafts, setFeedbackDrafts] = useState<Record<string, string>>({});
  const [confirmDeleteKey, setConfirmDeleteKey] = useState<string | null>(null);

  const essaySubmissions = useMemo(() => {
    const qMap = new Map(data.questions.map((q) => [q.id, q]));
    const attemptMap = new Map(adminCloud.studentAttempts.map((a) => [a.id, a]));
    const seenKeys = new Set<string>();
    const list: {
      key: string;
      cloudAnswerId?: string;
      sessionId: string;
      sessionTitle: string;
      updatedAtIso: string;
      question: Question;
      answer: UserAnswer | undefined;
    }[] = [];

    // 1. Cross-device student submissions from Cloud Firestore (/studentAnswers)
    for (const sa of adminCloud.studentAnswers) {
      if (subjectFilter !== 'all' && sa.subjectId !== subjectFilter) continue;
      const q = qMap.get(sa.questionId);
      if (!q) continue;
      if (q.type === 'essay' || q.type === 'word_problem' || q.type === 'convenient_calc') {
        const key = `${sa.attemptId}__${q.id}`;
        if (seenKeys.has(key)) continue;
        seenKeys.add(key);
        const att = attemptMap.get(sa.attemptId);
        list.push({
          key,
          cloudAnswerId: sa.id,
          sessionId: sa.attemptId,
          sessionTitle: att
            ? `${att.studentName ? `${att.studentName} · ` : ''}${att.targetTitle}`
            : `Bài nộp Cloud (${sa.attemptId})`,
          updatedAtIso: sa.updatedAtIso,
          question: q,
          answer: sa.answerPayload as unknown as UserAnswer,
        });
      }
    }

    // 2. Also include local sessions on this browser (if not already in Cloud)
    for (const sess of sessions.filter((s) => s.status === 'completed')) {
      if (subjectFilter !== 'all' && sess.subjectId !== subjectFilter) continue;
      for (const qId of sess.questionIds) {
        const q = qMap.get(qId);
        if (!q) continue;
        if (
          q.type === 'essay' ||
          q.type === 'word_problem' ||
          q.type === 'convenient_calc'
        ) {
          const key = `${sess.sessionId}__${q.id}`;
          if (seenKeys.has(key)) continue;
          seenKeys.add(key);
          list.push({
            key,
            sessionId: sess.sessionId,
            sessionTitle: sess.targetTitle,
            updatedAtIso: sess.updatedAtIso,
            question: q,
            answer: sess.answers[q.id],
          });
        }
      }
    }
    return list;
  }, [
    adminCloud.studentAnswers,
    adminCloud.studentAttempts,
    data.questions,
    sessions,
    subjectFilter,
  ]);

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Chấm điểm & nhận xét bài tự luận của học sinh ({essaySubmissions.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Hiển thị toàn bộ bài viết tự luận, giải toán có lời văn và tính thuận tiện từ các lượt đã nộp
          </p>
        </div>
        <select
          value={subjectFilter}
          onChange={(e) => setSubjectFilter(e.target.value)}
          className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
        >
          <option value="all">Tất cả môn học</option>
          {data.subjects.map((s) => (
            <option key={s.id} value={s.id}>
              {s.name}
            </option>
          ))}
        </select>
      </div>

      {essaySubmissions.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-xl p-10 text-center space-y-2">
          <AlertCircle className="w-8 h-8 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-800">
            Chưa có bài tự luận nào được học sinh nộp
          </p>
          <p className="text-xs text-slate-500 max-w-md mx-auto">
            Khi học sinh hoàn thành đề có câu Tự luận, Toán có lời văn hoặc Tính thuận tiện, bài làm sẽ xuất hiện tại đây để giáo viên chấm điểm và ghi nhận xét.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {essaySubmissions.map((item) => {
            const saved = cms.essayGrades[item.key];
            const scoreVal =
              scoreDrafts[item.key] ?? (saved ? String(saved.earnedPoints) : '');
            const fbVal = feedbackDrafts[item.key] ?? saved?.teacherFeedback ?? '';
            const isConfirmDel = confirmDeleteKey === item.key;

            return (
              <div
                key={item.key}
                className="bg-white border border-slate-200 rounded-xl p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2 pb-3 border-b border-slate-100">
                  <div>
                    <p className="text-xs font-semibold text-slate-500">
                      {item.sessionTitle} · Nộp lúc{' '}
                      {new Date(item.updatedAtIso).toLocaleString('vi-VN')}
                    </p>
                    <p className="text-sm font-bold text-slate-900 mt-1">
                      {item.question.prompt}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <span
                      className={`text-xs font-semibold ${
                        saved ? 'text-emerald-700' : 'text-amber-700'
                      }`}
                    >
                      {saved
                        ? `Đã chấm: ${saved.earnedPoints}/${item.question.points}đ`
                        : `Chờ chấm (Tối đa ${item.question.points}đ)`}
                    </span>
                  </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 text-sm">
                  <div className="rounded-lg bg-slate-50 border border-slate-200 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-slate-600">Bài làm của học sinh</p>
                    <p className="text-slate-900 whitespace-pre-line leading-relaxed">
                      {getStudentAnswerText(item.answer)}
                    </p>
                  </div>
                  <div className="rounded-lg bg-emerald-50/50 border border-emerald-200 p-3.5 space-y-1">
                    <p className="text-xs font-semibold text-emerald-800">
                      Đáp án mẫu & hướng dẫn chấm
                    </p>
                    <p className="text-slate-800 leading-relaxed">
                      {getCorrectAnswerSummary(item.question)}
                    </p>
                  </div>
                </div>

                <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-slate-100">
                  <input
                    type="number"
                    step="0.25"
                    min="0"
                    max={item.question.points}
                    value={scoreVal}
                    onChange={(e) =>
                      setScoreDrafts((prev) => ({ ...prev, [item.key]: e.target.value }))
                    }
                    placeholder={`Điểm (0–${item.question.points})`}
                    className="w-36 px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
                  />
                  <input
                    type="text"
                    value={fbVal}
                    onChange={(e) =>
                      setFeedbackDrafts((prev) => ({ ...prev, [item.key]: e.target.value }))
                    }
                    placeholder="Nhập lời nhận xét của giáo viên..."
                    className="flex-1 px-3 py-2 rounded-lg border border-slate-300 text-sm"
                  />
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const earned = Math.max(
                          0,
                          Math.min(item.question.points, Number(scoreVal) || 0),
                        );
                        onUpdateCms(
                          (prev) => ({
                            ...prev,
                            essayGrades: {
                              ...prev.essayGrades,
                              [item.key]: {
                                sessionId: item.sessionId,
                                questionId: item.question.id,
                                earnedPoints: earned,
                                maxPoints: item.question.points,
                                teacherFeedback: fbVal.trim(),
                                gradedAtIso: new Date().toISOString(),
                                graderEmail: actorEmail,
                              },
                            },
                          }),
                          'Chấm bài tự luận',
                          'Chấm điểm tự luận',
                          `${item.question.id}: ${earned}/${item.question.points}đ`,
                        );
                      }}
                      className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                    >
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Lưu điểm chấm</span>
                    </button>

                    {(saved || item.cloudAnswerId) &&
                      (isConfirmDel ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              void (async () => {
                                const docId =
                                  item.cloudAnswerId ??
                                  `${item.sessionId}_${item.question.id}`;
                                await deleteEssayGradeInCloud(docId);
                                onUpdateCms(
                                  (prev) => {
                                    const nextGrades = { ...prev.essayGrades };
                                    delete nextGrades[item.key];
                                    return { ...prev, essayGrades: nextGrades };
                                  },
                                  'Chấm bài tự luận',
                                  'Xóa bản ghi chấm tự luận',
                                  item.question.id,
                                );
                                setConfirmDeleteKey(null);
                              })();
                            }}
                            className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer whitespace-nowrap"
                          >
                            Xác nhận xóa
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteKey(null)}
                            className="px-2.5 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Hủy
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteKey(item.key)}
                          className="inline-flex items-center gap-1 px-3 py-2 rounded-lg border border-rose-200 hover:bg-rose-50 text-xs font-semibold text-rose-700 cursor-pointer whitespace-nowrap"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Xóa</span>
                        </button>
                      ))}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
