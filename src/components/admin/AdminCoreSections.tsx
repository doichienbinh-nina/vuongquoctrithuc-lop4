import React, { useMemo, useState } from 'react';
import {
  Plus,
  Search,
  Edit3,
  Check,
  X,
  Upload,
  CheckCircle2,
  AlertTriangle,
  FileText,
  Trash2,
  ArrowRight,
  Save,
} from 'lucide-react';
import { getQuestionTypeLabel } from '../../data/questionBank';
import { MockExamTimerConfig } from '../../firebase/progressService';
import {
  AdminCloudCollections,
  publishImportedExamAndQuestionsToCloud,
  writeAdminLogDoc,
} from '../../firebase/sharedDbService';
import {
  ExamMeta,
  MultipleChoiceQuestion,
  Question,
  SavedSession,
  SubjectId,
} from '../../types/curriculum';
import {
  AdminCmsState,
  AdminEffectiveData,
  AdminSectionId,
  ModerationStatus,
} from '../../admin/adminTypes';
import { AdminCharts } from './AdminCharts';

export interface AdminSectionCommonProps {
  cms: AdminCmsState;
  data: AdminEffectiveData;
  adminCloud: AdminCloudCollections;
  sessions: SavedSession[];
  mockTimerConfig: MockExamTimerConfig;
  globalSearch: string;
  actorEmail: string;
  focusedQuestionId: string | null;
  onClearFocusedQuestion: () => void;
  onSelectSection: (section: AdminSectionId, questionId?: string) => void;
  onUpdateCms: (
    updater: (prev: AdminCmsState) => AdminCmsState,
    logSection: string,
    logAction: string,
    logDetail: string,
  ) => void;
  onUpdateMockTimerConfig: (next: MockExamTimerConfig) => void;
}

function getModerationLabel(status: ModerationStatus | undefined): {
  label: string;
  textClass: string;
} {
  if (status === 'pending') {
    return { label: 'Chờ duyệt', textClass: 'text-amber-700' };
  }
  if (status === 'needs_revision') {
    return { label: 'Cần chỉnh sửa', textClass: 'text-rose-700' };
  }
  return { label: 'Đã duyệt', textClass: 'text-emerald-700' };
}

/* ============================================================================
 * 1. TỔNG QUAN (Overview)
 * ============================================================================ */
export const AdminOverviewSection: React.FC<AdminSectionCommonProps> = ({
  cms,
  data,
  sessions,
  onSelectSection,
}) => {
  const completedSessions = sessions.filter((s) => s.status === 'completed');
  const avgAccuracy =
    completedSessions.length > 0
      ? Math.round(
          completedSessions.reduce((sum, s) => sum + s.accuracyPercent, 0) /
            completedSessions.length,
        )
      : 0;
  const pendingModCount = Object.values(cms.moderationMap).filter(
    (m) => m.status === 'pending' || m.status === 'needs_revision',
  ).length;

  return (
    <div className="space-y-6">
      {/* 4-Column Quantitative KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Tổng ngân hàng câu hỏi</p>
          <p className="font-mono text-3xl font-bold text-slate-950 tabular-nums mt-1.5">
            {data.questions.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {data.subjects.length} môn học · {cms.customQuestions.length} câu bổ sung
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Bộ đề & Chương trình</p>
          <p className="font-mono text-3xl font-bold text-slate-950 tabular-nums mt-1.5">
            {data.exams.length} đề
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {data.topics.length} chuyên đề · {data.lessons.length} bài học
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Kiểm duyệt nội dung</p>
          <p className="font-mono text-3xl font-bold text-slate-950 tabular-nums mt-1.5">
            {pendingModCount}
          </p>
          <p className="text-xs text-slate-500 mt-1">
            {pendingModCount > 0
              ? 'Câu hỏi đang chờ duyệt hoặc cần sửa'
              : 'Tất cả câu hỏi đang ở trạng thái đã duyệt'}
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Lượt làm bài ghi nhận</p>
          <p className="font-mono text-3xl font-bold text-slate-950 tabular-nums mt-1.5">
            {completedSessions.length}
          </p>
          <p className="text-xs text-slate-500 mt-1 tabular-nums">
            {completedSessions.length > 0
              ? `Độ chính xác trung bình: ${avgAccuracy}%`
              : 'Chưa có lượt hoàn thành trên thiết bị này'}
          </p>
        </div>
      </div>

      {/* Live Analytics Charts */}
      <AdminCharts data={data} />

      {/* Quick Actions & Recent Activity */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h2 className="font-display text-base font-bold text-slate-900">
            Thao tác nhanh cho giáo viên
          </h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {[
              { id: 'questions' as const, label: 'Mở ngân hàng câu hỏi', desc: 'Tìm kiếm & chỉnh sửa nhanh' },
              { id: 'import_docs' as const, label: 'Nhập tài liệu đề mới', desc: 'Dán văn bản hoặc tải tệp JSON' },
              { id: 'essay_grading' as const, label: 'Chấm bài tự luận', desc: 'Xem bài viết và ghi nhận xét' },
              { id: 'quality_audit' as const, label: 'Kiểm định chất lượng', desc: 'Quét lỗi định dạng & điểm số' },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectSection(item.id)}
                className="text-left p-3.5 rounded-lg border border-slate-200 hover:border-sky-500 hover:bg-sky-50/40 transition-colors cursor-pointer group"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-semibold text-slate-900">
                    {item.label}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400 group-hover:text-sky-600 shrink-0" />
                </div>
                <p className="text-xs text-slate-500 mt-1">{item.desc}</p>
              </button>
            ))}
          </div>
        </div>

        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-base font-bold text-slate-900">
              Hoạt động quản trị gần đây
            </h2>
            <button
              type="button"
              onClick={() => onSelectSection('activity_logs')}
              className="text-xs font-semibold text-sky-700 hover:text-sky-900 cursor-pointer"
            >
              Xem toàn bộ nhật ký
            </button>
          </div>

          {cms.activityLogs.length === 0 ? (
            <p className="text-sm text-slate-500 py-6 text-center">
              Chưa có thao tác chỉnh sửa nào trong phiên làm việc. Mọi thay đổi về câu hỏi, bộ đề hoặc cài đặt sẽ được ghi nhận tại đây.
            </p>
          ) : (
            <div className="divide-y divide-slate-100">
              {cms.activityLogs.slice(0, 5).map((log) => (
                <div
                  key={log.id}
                  className="py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 text-sm"
                >
                  <div>
                    <span className="font-semibold text-slate-900">{log.action}</span>
                    <span className="text-slate-400 mx-1.5">·</span>
                    <span className="text-slate-600">{log.detail}</span>
                  </div>
                  <span className="font-mono text-xs text-slate-400 tabular-nums whitespace-nowrap">
                    {new Date(log.timestampIso).toLocaleTimeString('vi-VN', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
 * 2. QUẢN LÝ MÔN HỌC (Subjects)
 * ============================================================================ */
export const AdminSubjectsSection: React.FC<AdminSectionCommonProps> = ({
  data,
  mockTimerConfig,
  onUpdateCms,
  onUpdateMockTimerConfig,
}) => {
  const [editingId, setEditingId] = useState<SubjectId | null>(null);
  const [draftName, setDraftName] = useState('');
  const [draftIsland, setDraftIsland] = useState('');
  const [draftTagline, setDraftTagline] = useState('');
  const [draftDesc, setDraftDesc] = useState('');
  const [draftTimer, setDraftTimer] = useState('');

  const startEdit = (subj: AdminEffectiveData['subjects'][number]) => {
    setEditingId(subj.id);
    setDraftName(subj.name);
    setDraftIsland(subj.islandName);
    setDraftTagline(subj.tagline);
    setDraftDesc(subj.description);
    setDraftTimer(mockTimerConfig[subj.id] ? String(mockTimerConfig[subj.id]) : '');
  };

  const handleSave = (subjectId: SubjectId) => {
    onUpdateCms(
      (prev) => ({
        ...prev,
        subjectOverrides: {
          ...prev.subjectOverrides,
          [subjectId]: {
            ...prev.subjectOverrides[subjectId],
            name: draftName.trim() || undefined,
            islandName: draftIsland.trim() || undefined,
            tagline: draftTagline.trim() || undefined,
            description: draftDesc.trim() || undefined,
          },
        },
      }),
      'Quản lý môn học',
      'Cập nhật môn học',
      `Đã chỉnh sửa thông tin môn ${draftName.trim() || subjectId}`,
    );

    const parsedMins = Number(draftTimer.trim());
    const nextTimers = { ...mockTimerConfig };
    if (draftTimer.trim() && Number.isFinite(parsedMins) && parsedMins >= 5 && parsedMins <= 180) {
      nextTimers[subjectId] = Math.round(parsedMins);
    } else {
      delete nextTimers[subjectId];
    }
    onUpdateMockTimerConfig(nextTimers);
    setEditingId(null);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Danh sách {data.subjects.length} môn học
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Chỉnh sửa nhanh tên hiển thị, mô tả hòn đảo và thời lượng thi thử theo từng môn
          </p>
        </div>
      </div>

      <div className="overflow-x-auto">
        <table className="w-full text-left border-collapse text-sm">
          <thead>
            <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
              <th className="py-3 px-4">Môn học</th>
              <th className="py-3 px-4">Tên hòn đảo</th>
              <th className="py-3 px-4 text-right">Bộ đề</th>
              <th className="py-3 px-4 text-right">Chuyên đề</th>
              <th className="py-3 px-4 text-right">Bài học</th>
              <th className="py-3 px-4 text-right">Câu hỏi</th>
              <th className="py-3 px-4 text-right">Thi thử (phút)</th>
              <th className="py-3 px-4 text-right">Thao tác</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {data.subjects.map((s) => {
              const examList = data.exams.filter((e) => e.subjectId === s.id);
              const topicCount = data.topics.filter((t) => t.subjectId === s.id).length;
              const lessonCount = data.lessons.filter((l) => l.subjectId === s.id).length;
              const qCount = data.questions.filter((q) => q.subjectId === s.id).length;
              const defaultDuration = examList[0]?.durationMinutes ?? 40;
              const effectiveDuration = mockTimerConfig[s.id] ?? defaultDuration;
              const isEditing = editingId === s.id;

              return (
                <React.Fragment key={s.id}>
                  <tr className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">{s.name}</td>
                    <td className="py-3 px-4 text-slate-600">{s.islandName}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{examList.length}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{topicCount}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{lessonCount}</td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-sky-700 tabular-nums">
                      {qCount}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {effectiveDuration}p
                      {mockTimerConfig[s.id] ? ' *' : ''}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => (isEditing ? setEditingId(null) : startEdit(s))}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>{isEditing ? 'Đóng' : 'Chỉnh sửa'}</span>
                      </button>
                    </td>
                  </tr>
                  {isEditing && (
                    <tr className="bg-slate-50">
                      <td colSpan={8} className="p-5">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">Tên môn học</span>
                            <input
                              type="text"
                              value={draftName}
                              onChange={(e) => setDraftName(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">Tên hòn đảo</span>
                            <input
                              type="text"
                              value={draftIsland}
                              onChange={(e) => setDraftIsland(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                            />
                          </label>
                          <label className="block space-y-1">
                            <span className="text-xs font-semibold text-slate-700">
                              Thời gian thi thử tùy chỉnh (5–180 phút, trống = mặc định)
                            </span>
                            <input
                              type="number"
                              min={5}
                              max={180}
                              value={draftTimer}
                              onChange={(e) => setDraftTimer(e.target.value)}
                              placeholder={`Mặc định (${defaultDuration} phút)`}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-mono"
                            />
                          </label>
                          <label className="block space-y-1 md:col-span-2 lg:col-span-3">
                            <span className="text-xs font-semibold text-slate-700">Tóm tắt nội dung</span>
                            <input
                              type="text"
                              value={draftTagline}
                              onChange={(e) => setDraftTagline(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                            />
                          </label>
                          <label className="block space-y-1 md:col-span-2 lg:col-span-3">
                            <span className="text-xs font-semibold text-slate-700">Mô tả chi tiết</span>
                            <textarea
                              rows={2}
                              value={draftDesc}
                              onChange={(e) => setDraftDesc(e.target.value)}
                              className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
                            />
                          </label>
                        </div>
                        <div className="flex items-center justify-end gap-2 mt-4">
                          <button
                            type="button"
                            onClick={() => setEditingId(null)}
                            className="px-4 py-2 rounded-lg border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Hủy
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSave(s.id)}
                            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>Lưu thay đổi</span>
                          </button>
                        </div>
                      </td>
                    </tr>
                  )}
                </React.Fragment>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* ============================================================================
 * 3. QUẢN LÝ BỘ ĐỀ (Exams)
 * ============================================================================ */
export const AdminExamsSection: React.FC<AdminSectionCommonProps> = ({
  data,
  globalSearch,
  onUpdateCms,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [showAddForm, setShowAddForm] = useState(false);
  const [newSubject, setNewSubject] = useState<SubjectId>('toan');
  const [newTitle, setNewTitle] = useState('');
  const [newDuration, setNewDuration] = useState('40');
  const [editingExamId, setEditingExamId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDuration, setEditDuration] = useState('40');

  const query = (search || globalSearch).trim().toLowerCase();

  const filteredExams = useMemo(() => {
    return data.exams.filter((ex) => {
      if (subjectFilter !== 'all' && ex.subjectId !== subjectFilter) return false;
      if (query && !ex.title.toLowerCase().includes(query) && !ex.id.toLowerCase().includes(query)) {
        return false;
      }
      return true;
    });
  }, [data.exams, query, subjectFilter]);

  const handleAddExam = () => {
    if (!newTitle.trim()) return;
    const mins = Math.max(5, Math.min(180, Number(newDuration) || 40));
    const exam: ExamMeta = {
      id: `exam_custom_${newSubject}_${Date.now()}`,
      subjectId: newSubject,
      code: `DE-${Date.now().toString().slice(-4)}`,
      title: newTitle.trim(),
      durationMinutes: mins,
      description: '',
      difficulty: 'co_ban',
    };
    onUpdateCms(
      (prev) => ({
        ...prev,
        customExams: [...prev.customExams, exam],
      }),
      'Quản lý bộ đề',
      'Thêm bộ đề mới',
      `${exam.title} (${mins} phút)`,
    );
    setNewTitle('');
    setShowAddForm(false);
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3 flex-1 min-w-[260px]">
          <div className="relative flex-1 max-w-xs">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm tên bộ đề..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-sky-600 focus:outline-none"
            />
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => setSubjectFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700"
          >
            <option value="all">Tất cả môn học</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowAddForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm bộ đề mới</span>
        </button>
      </div>

      {showAddForm && (
        <div className="bg-white border border-sky-300 rounded-xl p-5 space-y-4">
          <h3 className="font-display text-sm font-bold text-slate-900">Tạo bộ đề mới</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Môn học</span>
              <select
                value={newSubject}
                onChange={(e) => setNewSubject(e.target.value as SubjectId)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Tên bộ đề</span>
              <input
                type="text"
                value={newTitle}
                onChange={(e) => setNewTitle(e.target.value)}
                placeholder="Ví dụ: Đề ôn tập số 16"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Thời gian thi thử (phút)</span>
              <input
                type="number"
                min={5}
                max={180}
                value={newDuration}
                onChange={(e) => setNewDuration(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAddForm(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
            <button
              type="button"
              onClick={handleAddExam}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Tạo bộ đề
            </button>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Tên bộ đề</th>
                <th className="py-3 px-4">Môn học</th>
                <th className="py-3 px-4 text-right">Số câu</th>
                <th className="py-3 px-4 text-right">Tổng điểm</th>
                <th className="py-3 px-4 text-right">Thời lượng</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {filteredExams.map((ex) => {
                const subj = data.subjects.find((s) => s.id === ex.subjectId);
                const examQs = data.questions.filter((q) => q.examIds.includes(ex.id));
                const totalPts =
                  Math.round(examQs.reduce((s, q) => s + q.points, 0) * 100) / 100;
                const isEditing = editingExamId === ex.id;

                return (
                  <tr key={ex.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-semibold text-slate-900">
                      {isEditing ? (
                        <input
                          type="text"
                          value={editTitle}
                          onChange={(e) => setEditTitle(e.target.value)}
                          className="w-full px-2.5 py-1.5 rounded border border-slate-300 text-sm"
                        />
                      ) : (
                        ex.title
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {subj?.name ?? ex.subjectId}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {examQs.length}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {totalPts}đ
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">
                      {isEditing ? (
                        <input
                          type="number"
                          min={5}
                          max={180}
                          value={editDuration}
                          onChange={(e) => setEditDuration(e.target.value)}
                          className="w-20 px-2 py-1 rounded border border-slate-300 text-right text-sm font-mono"
                        />
                      ) : (
                        `${ex.durationMinutes} phút`
                      )}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span
                        className={`text-xs font-semibold ${
                          ex.published ? 'text-emerald-700' : 'text-slate-500'
                        }`}
                      >
                        {ex.published ? 'Đang hiển thị' : 'Tạm ẩn'}
                      </span>
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-2">
                      {isEditing ? (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              const mins = Math.max(5, Math.min(180, Number(editDuration) || 40));
                              onUpdateCms(
                                (prev) => ({
                                  ...prev,
                                  examOverrides: {
                                    ...prev.examOverrides,
                                    [ex.id]: {
                                      ...prev.examOverrides[ex.id],
                                      title: editTitle.trim() || ex.title,
                                      durationMinutes: mins,
                                    },
                                  },
                                }),
                                'Quản lý bộ đề',
                                'Cập nhật bộ đề',
                                `${editTitle.trim() || ex.title} (${mins} phút)`,
                              );
                              setEditingExamId(null);
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            <span>Lưu</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingExamId(null)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            <span>Hủy</span>
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingExamId(ex.id);
                              setEditTitle(ex.title);
                              setEditDuration(String(ex.durationMinutes));
                            }}
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            Sửa
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              onUpdateCms(
                                (prev) => ({
                                  ...prev,
                                  examOverrides: {
                                    ...prev.examOverrides,
                                    [ex.id]: {
                                      ...prev.examOverrides[ex.id],
                                      published: !ex.published,
                                    },
                                  },
                                }),
                                'Quản lý bộ đề',
                                ex.published ? 'Tạm ẩn bộ đề' : 'Hiển thị bộ đề',
                                ex.title,
                              )
                            }
                            className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                          >
                            {ex.published ? 'Ẩn' : 'Hiện'}
                          </button>
                        </>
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
 * 4. NGÂN HÀNG CÂU HỎI (Question Bank with Inline Editor & Quick Add)
 * ============================================================================ */
export const AdminQuestionsSection: React.FC<AdminSectionCommonProps> = ({
  data,
  globalSearch,
  focusedQuestionId,
  onClearFocusedQuestion,
  onUpdateCms,
}) => {
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [editingId, setEditingId] = useState<string | null>(focusedQuestionId);
  const [showAdd, setShowAdd] = useState(false);

  // Quick-add form state
  const [addSubj, setAddSubj] = useState<SubjectId>('toan');
  const [addPrompt, setAddPrompt] = useState('');
  const [addPoints, setAddPoints] = useState('1');
  const [addOptA, setAddOptA] = useState('');
  const [addOptB, setAddOptB] = useState('');
  const [addOptC, setAddOptC] = useState('');
  const [addOptD, setAddOptD] = useState('');
  const [addCorrect, setAddCorrect] = useState('a');
  const [addStep1, setAddStep1] = useState('');
  const [addStep2, setAddStep2] = useState('');
  const [addStep3, setAddStep3] = useState('');

  // Inline edit state
  const activeEditingQ = useMemo(
    () => data.questions.find((q) => q.id === (editingId ?? focusedQuestionId)) ?? null,
    [data.questions, editingId, focusedQuestionId],
  );
  const [editPrompt, setEditPrompt] = useState('');
  const [editPoints, setEditPoints] = useState('1');
  const [editStep1, setEditStep1] = useState('');
  const [editStep2, setEditStep2] = useState('');
  const [editStep3, setEditStep3] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const openEditor = (q: Question) => {
    setEditingId(q.id);
    setEditPrompt(q.prompt);
    setEditPoints(String(q.points));
    setEditStep1(q.hints.step1);
    setEditStep2(q.hints.step2);
    setEditStep3(q.hints.step3);
    setConfirmDeleteId(null);
  };

  // Sync if navigated here from Quality Audit or Moderation
  React.useEffect(() => {
    if (focusedQuestionId) {
      const target = data.questions.find((q) => q.id === focusedQuestionId);
      if (target) {
        openEditor(target);
      }
      onClearFocusedQuestion();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusedQuestionId]);

  const query = (search || globalSearch).trim().toLowerCase();
  const filtered = useMemo(() => {
    return data.questions.filter((q) => {
      if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) return false;
      if (typeFilter !== 'all' && q.type !== typeFilter) return false;
      if (
        query &&
        !q.prompt.toLowerCase().includes(query) &&
        !q.id.toLowerCase().includes(query)
      ) {
        return false;
      }
      return true;
    });
  }, [data.questions, query, subjectFilter, typeFilter]);

  const pageSize = 15;
  const totalPages = Math.max(1, Math.ceil(filtered.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleSaveEdit = () => {
    if (!activeEditingQ) return;
    const pts = Math.max(0.25, Number(editPoints) || activeEditingQ.points);
    onUpdateCms(
      (prev) => ({
        ...prev,
        questionOverrides: {
          ...prev.questionOverrides,
          [activeEditingQ.id]: {
            ...prev.questionOverrides[activeEditingQ.id],
            prompt: editPrompt.trim() || activeEditingQ.prompt,
            points: pts,
            hints: {
              step1: editStep1.trim() || activeEditingQ.hints.step1,
              step2: editStep2.trim() || activeEditingQ.hints.step2,
              step3: editStep3.trim() || activeEditingQ.hints.step3,
            },
          },
        },
      }),
      'Ngân hàng câu hỏi',
      'Chỉnh sửa câu hỏi',
      `Đã cập nhật câu ${activeEditingQ.id} (${pts} điểm)`,
    );
    setEditingId(null);
  };

  const handleCreateQuestion = () => {
    if (!addPrompt.trim() || !addOptA.trim() || !addOptB.trim()) return;
    const defaultTopic = data.topics.find((t) => t.subjectId === addSubj)?.id ?? `${addSubj}_topic_1`;
    const defaultLesson = data.lessons.find((l) => l.subjectId === addSubj)?.id ?? `${addSubj}_lesson_1`;
    const defaultExam = data.exams.find((e) => e.subjectId === addSubj)?.id;
    const qId = `custom_${addSubj}_${Date.now()}`;
    const options = [
      { id: 'a', text: addOptA.trim() },
      { id: 'b', text: addOptB.trim() },
      ...(addOptC.trim() ? [{ id: 'c', text: addOptC.trim() }] : []),
      ...(addOptD.trim() ? [{ id: 'd', text: addOptD.trim() }] : []),
    ];
    const newQ: MultipleChoiceQuestion = {
      id: qId,
      subjectId: addSubj,
      topicId: defaultTopic,
      lessonId: defaultLesson,
      examIds: defaultExam ? [defaultExam] : [],
      type: 'multiple_choice',
      difficulty: 'co_ban',
      points: Math.max(0.25, Number(addPoints) || 1),
      prompt: addPrompt.trim(),
      options,
      correctOptionId: options.some((o) => o.id === addCorrect) ? addCorrect : 'a',
      explanation:
        addStep3.trim() || 'Đối chiếu với kiến thức bài học để chọn phương án đúng.',
      rubricGuide: `Chọn đúng đáp án được ${Math.max(0.25, Number(addPoints) || 1)} điểm.`,
      hints: {
        step1: addStep1.trim() || 'Đọc kỹ yêu cầu câu hỏi và xác định từ khóa chính.',
        step2: addStep2.trim() || 'So sánh từng phương án với kiến thức đã học trong bài.',
        step3: addStep3.trim() || 'Đáp án đúng đã được đánh dấu chuẩn xác trong ngân hàng.',
      },
    };
    onUpdateCms(
      (prev) => ({
        ...prev,
        customQuestions: [newQ, ...prev.customQuestions],
        moderationMap: {
          ...prev.moderationMap,
          [qId]: {
            status: 'pending',
            note: 'Câu hỏi mới tạo bởi giáo viên',
            updatedAtIso: new Date().toISOString(),
          },
        },
      }),
      'Ngân hàng câu hỏi',
      'Thêm câu hỏi mới',
      newQ.prompt.slice(0, 70),
    );
    setAddPrompt('');
    setAddOptA('');
    setAddOptB('');
    setAddOptC('');
    setAddOptD('');
    setAddStep1('');
    setAddStep2('');
    setAddStep3('');
    setShowAdd(false);
  };

  return (
    <div className="space-y-4">
      {/* Toolbar */}
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5 flex-1">
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Tìm nội dung hoặc mã câu hỏi..."
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-300 text-sm focus:border-sky-600 focus:outline-none"
            />
          </div>
          <select
            value={subjectFilter}
            onChange={(e) => {
              setSubjectFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
          >
            <option value="all">Tất cả môn</option>
            {data.subjects.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </select>
          <select
            value={typeFilter}
            onChange={(e) => {
              setTypeFilter(e.target.value);
              setPage(1);
            }}
            className="px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm text-slate-700"
          >
            <option value="all">Tất cả dạng bài</option>
            <option value="multiple_choice">Trắc nghiệm</option>
            <option value="multi_part_choice">Đúng / Sai từng ý</option>
            <option value="vertical_math">Đặt tính rồi tính</option>
            <option value="convenient_calc">Tự luận toán</option>
            <option value="drag_drop">Kéo thả phân loại</option>
            <option value="word_problem">Toán có lời văn</option>
            <option value="essay">Tự luận</option>
          </select>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold whitespace-nowrap cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Thêm câu hỏi mới</span>
        </button>
      </div>

      {/* Inline Quick Add Question Form */}
      {showAdd && (
        <div className="bg-white border border-sky-300 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Thêm nhanh câu hỏi trắc nghiệm mới
            </h3>
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Môn học</span>
              <select
                value={addSubj}
                onChange={(e) => setAddSubj(e.target.value as SubjectId)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Điểm số</span>
              <input
                type="number"
                step="0.25"
                min="0.25"
                value={addPoints}
                onChange={(e) => setAddPoints(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 md:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Đáp án đúng</span>
              <select
                value={addCorrect}
                onChange={(e) => setAddCorrect(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm"
              >
                <option value="a">Phương án A</option>
                <option value="b">Phương án B</option>
                <option value="c">Phương án C</option>
                <option value="d">Phương án D</option>
              </select>
            </label>
            <label className="block space-y-1 md:col-span-4">
              <span className="text-xs font-semibold text-slate-700">Nội dung câu hỏi</span>
              <textarea
                rows={2}
                value={addPrompt}
                onChange={(e) => setAddPrompt(e.target.value)}
                placeholder="Nhập đề bài rõ ràng, không cần ghi chữ Câu 1: ở đầu..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <input
              type="text"
              value={addOptA}
              onChange={(e) => setAddOptA(e.target.value)}
              placeholder="Phương án A (bắt buộc)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
            <input
              type="text"
              value={addOptB}
              onChange={(e) => setAddOptB(e.target.value)}
              placeholder="Phương án B (bắt buộc)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
            <input
              type="text"
              value={addOptC}
              onChange={(e) => setAddOptC(e.target.value)}
              placeholder="Phương án C"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
            <input
              type="text"
              value={addOptD}
              onChange={(e) => setAddOptD(e.target.value)}
              placeholder="Phương án D"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-2"
            />
            <input
              type="text"
              value={addStep1}
              onChange={(e) => setAddStep1(e.target.value)}
              placeholder="Gợi ý bước 1 (Định hướng)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-4"
            />
            <input
              type="text"
              value={addStep2}
              onChange={(e) => setAddStep2(e.target.value)}
              placeholder="Gợi ý bước 2 (Phương pháp)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-4"
            />
            <input
              type="text"
              value={addStep3}
              onChange={(e) => setAddStep3(e.target.value)}
              placeholder="Lời giải bước 3 (Chi tiết)"
              className="px-3 py-2 rounded-lg border border-slate-300 text-sm md:col-span-4"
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
              onClick={handleCreateQuestion}
              className="px-4 py-2 rounded-lg bg-slate-900 text-white text-xs font-semibold cursor-pointer"
            >
              Lưu vào ngân hàng
            </button>
          </div>
        </div>
      )}

      {/* Inline Editor Panel for Selected Question */}
      {activeEditingQ && (
        <div className="bg-white border border-sky-400 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-bold text-slate-900">
                Chỉnh sửa nhanh câu hỏi · <span className="font-mono text-sky-700">{activeEditingQ.id}</span>
              </h3>
              <p className="text-xs text-slate-500">
                {getQuestionTypeLabel(activeEditingQ.type)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingId(null)}
              className="text-slate-500 hover:text-slate-900 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-6 gap-4">
            <label className="block space-y-1 md:col-span-5">
              <span className="text-xs font-semibold text-slate-700">Nội dung câu hỏi</span>
              <textarea
                rows={3}
                value={editPrompt}
                onChange={(e) => setEditPrompt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <label className="block space-y-1 md:col-span-1">
              <span className="text-xs font-semibold text-slate-700">Điểm</span>
              <input
                type="number"
                step="0.25"
                min="0.25"
                value={editPoints}
                onChange={(e) => setEditPoints(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </label>
            <label className="block space-y-1 md:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Bước 1: Định hướng</span>
              <textarea
                rows={2}
                value={editStep1}
                onChange={(e) => setEditStep1(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <label className="block space-y-1 md:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Bước 2: Phương pháp</span>
              <textarea
                rows={2}
                value={editStep2}
                onChange={(e) => setEditStep2(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
            <label className="block space-y-1 md:col-span-2">
              <span className="text-xs font-semibold text-slate-700">Bước 3: Lời giải chi tiết</span>
              <textarea
                rows={2}
                value={editStep3}
                onChange={(e) => setEditStep3(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-slate-100">
            {confirmDeleteId === activeEditingQ.id ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-rose-700">Xác nhận ẩn/xóa câu hỏi này?</span>
                <button
                  type="button"
                  onClick={() => {
                    onUpdateCms(
                      (prev) => ({
                        ...prev,
                        deletedQuestionIds: [...prev.deletedQuestionIds, activeEditingQ.id],
                      }),
                      'Ngân hàng câu hỏi',
                      'Xóa câu hỏi',
                      activeEditingQ.id,
                    );
                    setEditingId(null);
                    setConfirmDeleteId(null);
                  }}
                  className="px-3 py-1.5 rounded-lg bg-rose-600 text-white font-semibold cursor-pointer"
                >
                  Xóa ngay
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDeleteId(null)}
                  className="px-3 py-1.5 rounded-lg border border-slate-300 font-semibold text-slate-700 cursor-pointer"
                >
                  Hủy
                </button>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmDeleteId(activeEditingQ.id)}
                className="inline-flex items-center gap-1.5 text-xs font-semibold text-rose-700 hover:text-rose-900 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" />
                <span>Xóa câu hỏi</span>
              </button>
            )}

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setEditingId(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={handleSaveEdit}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>Lưu thay đổi</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Question Bank Data Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between text-xs text-slate-600">
          <span className="tabular-nums">
            Hiển thị {pageItems.length} / {filtered.length} câu hỏi
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 font-semibold cursor-pointer"
            >
              Trước
            </button>
            <span className="font-mono tabular-nums">
              Trang {safePage}/{totalPages}
            </span>
            <button
              type="button"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="px-2.5 py-1 rounded border border-slate-300 bg-white disabled:opacity-40 font-semibold cursor-pointer"
            >
              Sau
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Nội dung câu hỏi</th>
                <th className="py-3 px-4">Môn học</th>
                <th className="py-3 px-4">Dạng bài</th>
                <th className="py-3 px-4 text-right">Điểm</th>
                <th className="py-3 px-4">Kiểm duyệt</th>
                <th className="py-3 px-4 text-right">Thao tác</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {pageItems.map((q) => {
                const subj = data.subjects.find((s) => s.id === q.subjectId);
                const mod = getModerationLabel(data.moderationMap[q.id]?.status);
                return (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 max-w-md">
                      <p className="font-medium text-slate-900 line-clamp-2">{q.prompt}</p>
                      <p className="font-mono text-[11px] text-slate-400 mt-0.5">{q.id}</p>
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {subj?.name ?? q.subjectId}
                    </td>
                    <td className="py-3 px-4 text-slate-600 whitespace-nowrap">
                      {getQuestionTypeLabel(q.type)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono font-semibold text-slate-900 tabular-nums">
                      {q.points}
                    </td>
                    <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${mod.textClass}`}>
                      {mod.label}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditor(q)}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        <span>Chỉnh sửa</span>
                      </button>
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
 * 5. NHẬP TÀI LIỆU & XUẤT BẢN BỘ ĐỀ LÊN CLOUD FIRESTORE (Document Import)
 * ============================================================================ */
export const AdminImportDocsSection: React.FC<AdminSectionCommonProps> = ({
  data,
  adminCloud,
}) => {
  const [targetSubject, setTargetSubject] = useState<SubjectId>('toan');
  const [newExamTitle, setNewExamTitle] = useState('');
  const [newExamDuration, setNewExamDuration] = useState('40');
  const [publishImmediately, setPublishImmediately] = useState(true);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [rawText, setRawText] = useState('');
  const [isPublishing, setIsPublishing] = useState(false);
  const [importNotice, setImportNotice] = useState<string | null>(null);
  const [importError, setImportError] = useState<string | null>(null);

  const sampleTemplate = `Hỏi: Số liền sau của số 99 999 là số nào?
A. 99 998
B. 100 000*
C. 100 001
D. 99 990
Giải: Muốn tìm số liền sau của một số tự nhiên, ta lấy số đó cộng thêm 1: 99 999 + 1 = 100 000.

Hỏi: Một thế kỉ có bao nhiêu năm?
A. 10 năm
B. 50 năm
C. 100 năm*
D. 1000 năm
Giải: Theo quy ước đo thời gian, 1 thế kỉ bằng 100 năm.`;

  const parsedPreview = useMemo(() => {
    const blocks = rawText
      .split(/\n\s*\n/)
      .map((b) => b.trim())
      .filter(Boolean);
    const items: MultipleChoiceQuestion[] = [];
    const defaultTopic =
      data.topics.find((t) => t.subjectId === targetSubject)?.id ?? `${targetSubject}_topic_1`;
    const defaultLesson =
      data.lessons.find((l) => l.subjectId === targetSubject)?.id ?? `${targetSubject}_lesson_1`;

    blocks.forEach((block, idx) => {
      const lines = block.split('\n').map((l) => l.trim()).filter(Boolean);
      const qLine = lines.find((l) => /^Hỏi\s*:/i.test(l)) ?? lines[0];
      const prompt = qLine.replace(/^Hỏi\s*:\s*/i, '').trim();
      const optLines = lines.filter((l) => /^[A-D][.)]\s*/i.test(l));
      const solLine = lines.find((l) => /^Giải\s*:/i.test(l));

      if (!prompt || optLines.length < 2) return;
      let correctId = 'a';
      const options = optLines.map((line, oIdx) => {
        const id = ['a', 'b', 'c', 'd'][oIdx] ?? `opt_${oIdx}`;
        const cleaned = line.replace(/^[A-D][.)]\s*/i, '').trim();
        const isCorrect = cleaned.endsWith('*');
        if (isCorrect) correctId = id;
        return { id, text: cleaned.replace(/\*$/, '').trim() };
      });
      const solText = solLine ? solLine.replace(/^Giải\s*:\s*/i, '').trim() : '';
      items.push({
        id: `imp_${targetSubject}_${Date.now()}_${idx}`,
        subjectId: targetSubject,
        topicId: defaultTopic,
        lessonId: defaultLesson,
        examIds: [],
        type: 'multiple_choice',
        difficulty: 'co_ban',
        points: 1,
        prompt,
        options,
        correctOptionId: correctId,
        explanation:
          solText || 'Phương án có dấu (*) trong tài liệu nguồn là đáp án đúng.',
        rubricGuide: 'Chọn đúng đáp án được 1 điểm.',
        hints: {
          step1: 'Đọc kỹ câu hỏi và xác định dữ kiện trọng tâm.',
          step2: 'Đối chiếu từng phương án A, B, C, D với kiến thức đã học.',
          step3: solText || 'Phương án có dấu (*) trong tài liệu nguồn là đáp án đúng.',
        },
      });
    });

    return items;
  }, [data.lessons, data.topics, rawText, targetSubject]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploadedFile(file);
    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      setRawText(text);
      setImportNotice(null);
      setImportError(null);
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleCommitImport = async () => {
    if (parsedPreview.length === 0) return;
    setIsPublishing(true);
    setImportNotice(null);
    setImportError(null);
    try {
      const nowStamp = Date.now();
      let examSet: ExamMeta | undefined;
      let questionsToSave: Question[] = parsedPreview;

      if (newExamTitle.trim()) {
        const examId = `exam_cloud_${targetSubject}_${nowStamp}`;
        const mins = Math.max(5, Math.min(180, Number(newExamDuration) || 40));
        examSet = {
          id: examId,
          subjectId: targetSubject,
          code: `DE-${String(nowStamp).slice(-4)}`,
          title: newExamTitle.trim(),
          durationMinutes: mins,
          description: '',
          difficulty: 'co_ban',
        };
        questionsToSave = parsedPreview.map((q, idx) => ({
          ...q,
          id: `q_${targetSubject}_${nowStamp}_${idx + 1}`,
          examIds: [examId],
        }));
      } else {
        questionsToSave = parsedPreview.map((q, idx) => ({
          ...q,
          id: `q_${targetSubject}_${nowStamp}_${idx + 1}`,
        }));
      }

      const res = await publishImportedExamAndQuestionsToCloud({
        subjectId: targetSubject,
        examSet,
        questions: questionsToSave,
        publishImmediately,
        sourceFileName: uploadedFile?.name ?? (examSet ? `${examSet.title}.txt` : 'nhap-truc-tiep.txt'),
        sourceFile: uploadedFile,
      });

      await writeAdminLogDoc({
        section: 'Nhập tài liệu',
        action: publishImmediately ? 'Nhập & xuất bản lên Cloud Firestore' : 'Nhập bản nháp lên Cloud Firestore',
        targetCollection: examSet ? 'examSets' : 'questions',
        targetId: res.examSetId ?? res.importJobId,
        detail: `${examSet ? `${examSet.title} · ` : ''}${res.importedCount} câu hỏi (${targetSubject})`,
      });

      setImportNotice(
        publishImmediately
          ? `Đã xuất bản thành công ${res.importedCount} câu hỏi${examSet ? ` vào "${examSet.title}"` : ''} lên Cloud Firestore. Học sinh trên mọi thiết bị đã có thể thấy ngay!`
          : `Đã lưu bản nháp ${res.importedCount} câu hỏi lên Cloud Firestore (chưa hiển thị cho học sinh cho đến khi xuất bản).`,
      );
      setRawText('');
      setNewExamTitle('');
      setUploadedFile(null);
    } catch (err) {
      console.error('Cloud import failed:', err);
      setImportError(
        'Không thể lưu bộ đề lên Cloud Firestore. Vui lòng kiểm tra kết nối mạng và phiên đăng nhập Chủ sở hữu.',
      );
    } finally {
      setIsPublishing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-bold text-slate-900">
                Nhập tài liệu & xuất bản bộ đề dùng chung trên Cloud Firestore
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Đánh dấu <span className="font-mono font-bold">*</span> vào cuối phương án đúng. Khi xuất bản, học sinh truy cập trên mọi thiết bị sẽ nhìn thấy ngay bộ đề mới.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setRawText(sampleTemplate);
                setImportNotice(null);
                setImportError(null);
              }}
              className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Dán mẫu ví dụ
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Môn học</span>
              <select
                value={targetSubject}
                onChange={(e) => setTargetSubject(e.target.value as SubjectId)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 bg-white text-sm font-medium text-slate-700"
              >
                {data.subjects.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">
                Tên bộ đề mới (tùy chọn)
              </span>
              <input
                type="text"
                value={newExamTitle}
                onChange={(e) => setNewExamTitle(e.target.value)}
                placeholder="VD: Đề ôn tập số 16"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm"
              />
            </label>

            <label className="block space-y-1">
              <span className="text-xs font-semibold text-slate-700">Thời gian (phút)</span>
              <input
                type="number"
                min={5}
                max={180}
                value={newExamDuration}
                onChange={(e) => setNewExamDuration(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 text-sm font-mono"
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-300 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer">
              <Upload className="w-4 h-4" />
              <span>{uploadedFile ? uploadedFile.name : 'Tải tệp văn bản (.txt)'}</span>
              <input
                type="file"
                accept=".txt,.md"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>

            <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={publishImmediately}
                onChange={(e) => setPublishImmediately(e.target.checked)}
                className="w-4 h-4 accent-emerald-600"
              />
              <span>Xuất bản ngay cho học sinh mọi thiết bị</span>
            </label>
          </div>

          <textarea
            rows={11}
            value={rawText}
            onChange={(e) => {
              setRawText(e.target.value);
              setImportNotice(null);
              setImportError(null);
            }}
            placeholder="Dán nội dung câu hỏi theo định dạng mẫu tại đây..."
            className="w-full p-3.5 rounded-xl border border-slate-300 font-mono text-xs leading-relaxed focus:border-sky-600 focus:outline-none"
          />

          {importNotice && (
            <div className="rounded-lg bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-800 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{importNotice}</span>
            </div>
          )}

          {importError && (
            <div className="rounded-lg bg-rose-50 border border-rose-200 px-4 py-3 text-sm font-semibold text-rose-800 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{importError}</span>
            </div>
          )}

          <div className="flex justify-end">
            <button
              type="button"
              disabled={parsedPreview.length === 0 || isPublishing}
              onClick={() => void handleCommitImport()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold disabled:opacity-40 cursor-pointer"
            >
              <FileText className="w-4 h-4" />
              <span>
                {isPublishing
                  ? 'Đang xuất bản lên Cloud Firestore...'
                  : publishImmediately
                    ? `Xuất bản ${parsedPreview.length} câu lên Cloud Firestore`
                    : `Lưu nháp ${parsedPreview.length} câu lên Cloud Firestore`}
              </span>
            </button>
          </div>
        </div>

        <div className="xl:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <h3 className="font-display text-base font-bold text-slate-900">
            Xem trước kết quả tách câu hỏi ({parsedPreview.length})
          </h3>
          {parsedPreview.length === 0 ? (
            <p className="text-sm text-slate-500 py-8 text-center">
              Chưa nhận diện được câu hỏi hợp lệ. Nhấn &ldquo;Dán mẫu ví dụ&rdquo; để xem định dạng chuẩn.
            </p>
          ) : (
            <div className="space-y-3 max-h-[460px] overflow-y-auto pr-1">
              {parsedPreview.map((q, idx) => (
                <div key={q.id} className="border border-slate-200 rounded-lg p-3.5 space-y-2 text-sm">
                  <p className="font-semibold text-slate-900">
                    {idx + 1}. {q.prompt}
                  </p>
                  <ul className="space-y-1 text-xs text-slate-600">
                    {q.options.map((o) => (
                      <li
                        key={o.id}
                        className={
                          o.id === q.correctOptionId
                            ? 'font-bold text-emerald-700'
                            : ''
                        }
                      >
                        {o.id.toUpperCase()}. {o.text}
                        {o.id === q.correctOptionId ? ' (Đáp án đúng)' : ''}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Recent Cloud Import Jobs */}
      {adminCloud.importJobs.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Lịch sử phiên nhập tài liệu trên Cloud Firestore ({adminCloud.importJobs.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-200">
            {adminCloud.importJobs.slice(0, 10).map((job) => (
              <div
                key={job.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900">{job.summary ?? job.id}</span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="font-mono text-slate-500">Môn: {job.subjectId}</span>
                </div>
                <span className="font-mono text-slate-500 tabular-nums">
                  {new Date(job.createdAtIso).toLocaleString('vi-VN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 6. KIỂM DUYỆT NỘI DUNG (Content Moderation)
 * ============================================================================ */
export const AdminModerationSection: React.FC<AdminSectionCommonProps> = ({
  data,
  actorEmail,
  onSelectSection,
  onUpdateCms,
}) => {
  const [statusFilter, setStatusFilter] = useState<'all' | ModerationStatus>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [noteDrafts, setNoteDrafts] = useState<Record<string, string>>({});

  const rows = useMemo(() => {
    return data.questions.filter((q) => {
      const status: ModerationStatus = data.moderationMap[q.id]?.status ?? 'approved';
      if (statusFilter !== 'all' && status !== statusFilter) return false;
      if (subjectFilter !== 'all' && q.subjectId !== subjectFilter) return false;
      return true;
    });
  }, [data.moderationMap, data.questions, statusFilter, subjectFilter]);

  const setStatus = (q: Question, status: ModerationStatus) => {
    const note = noteDrafts[q.id] ?? data.moderationMap[q.id]?.note ?? '';
    onUpdateCms(
      (prev) => ({
        ...prev,
        moderationMap: {
          ...prev.moderationMap,
          [q.id]: {
            status,
            note,
            updatedAtIso: new Date().toISOString(),
            reviewerEmail: actorEmail,
          },
        },
      }),
      'Kiểm duyệt nội dung',
      status === 'approved' ? 'Duyệt câu hỏi' : 'Đánh dấu cần sửa',
      `${q.id}${note ? ` — ${note}` : ''}`,
    );
  };

  return (
    <div className="space-y-4">
      <div className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
          {(
            [
              { id: 'all', label: 'Tất cả' },
              { id: 'pending', label: 'Chờ duyệt' },
              { id: 'needs_revision', label: 'Cần sửa' },
              { id: 'approved', label: 'Đã duyệt' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          ))}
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

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Câu hỏi</th>
                <th className="py-3 px-4">Trạng thái</th>
                <th className="py-3 px-4">Ghi chú kiểm duyệt</th>
                <th className="py-3 px-4 text-right">Thao tác nhanh</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {rows.slice(0, 30).map((q) => {
                const rec = data.moderationMap[q.id];
                const meta = getModerationLabel(rec?.status);
                return (
                  <tr key={q.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 max-w-md">
                      <p className="font-medium text-slate-900 line-clamp-2">{q.prompt}</p>
                      <p className="font-mono text-[11px] text-slate-400 mt-0.5">{q.id}</p>
                    </td>
                    <td className={`py-3 px-4 text-xs font-semibold whitespace-nowrap ${meta.textClass}`}>
                      {meta.label}
                    </td>
                    <td className="py-3 px-4">
                      <input
                        type="text"
                        value={noteDrafts[q.id] ?? rec?.note ?? ''}
                        onChange={(e) =>
                          setNoteDrafts((prev) => ({ ...prev, [q.id]: e.target.value }))
                        }
                        placeholder="Thêm ghi chú..."
                        className="w-full min-w-[160px] px-2.5 py-1.5 rounded border border-slate-300 text-xs"
                      />
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                      <button
                        type="button"
                        onClick={() => setStatus(q, 'approved')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                      >
                        <Check className="w-3.5 h-3.5" />
                        <span>Duyệt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setStatus(q, 'needs_revision')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-amber-300 bg-amber-50 hover:bg-amber-100 text-amber-900 text-xs font-semibold cursor-pointer"
                      >
                        <AlertTriangle className="w-3.5 h-3.5" />
                        <span>Cần sửa</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onSelectSection('questions', q.id)}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Mở sửa
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={4} className="py-10 text-center text-sm text-slate-500">
                    Không có câu hỏi nào thuộc trạng thái đang chọn.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
