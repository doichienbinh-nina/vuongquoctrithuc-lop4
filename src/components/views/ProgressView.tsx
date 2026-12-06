import React, { useEffect, useState } from 'react';
import {
  Cloud,
  HardDrive,
  LogIn,
  Play,
  Trash2,
  Eye,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../firebase/authContext';
import { useSharedCurriculum } from '../../firebase/sharedCurriculumContext';
import { fetchCloudSessions } from '../../firebase/progressService';
import { SavedSession } from '../../types/curriculum';

interface ProgressViewProps {
  sessions: SavedSession[];
  onResumeSession: (session: SavedSession) => void;
  onViewCompletedSummary: (session: SavedSession) => void;
  onDeleteDraft: (sessionId: string) => Promise<void>;
  onOpenCatalog: () => void;
}

function formatDateTime(iso: string): string {
  try {
    return new Date(iso).toLocaleString('vi-VN', {
      hour: '2-digit',
      minute: '2-digit',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
    });
  } catch {
    return iso;
  }
}

export const ProgressView: React.FC<ProgressViewProps> = ({
  sessions,
  onResumeSession,
  onViewCompletedSummary,
  onDeleteDraft,
  onOpenCatalog,
}) => {
  const { user, signInWithGoogle } = useAuth();
  const { subjects: SUBJECTS, getSubjectMetaById: getSubjectMeta } = useSharedCurriculum();
  const [cloudCount, setCloudCount] = useState<number | null>(null);
  const [isRefreshingCloud, setIsRefreshingCloud] = useState(false);

  const drafts = sessions.filter((s) => s.status === 'in_progress');
  const completed = sessions.filter((s) => s.status === 'completed');

  const refreshCloud = async () => {
    if (!user) return;
    setIsRefreshingCloud(true);
    try {
      const list = await fetchCloudSessions();
      setCloudCount(list.length);
    } catch {
      setCloudCount(null);
    } finally {
      setIsRefreshingCloud(false);
    }
  };

  useEffect(() => {
    if (user) {
      void refreshCloud();
    } else {
      setCloudCount(null);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  return (
    <div className="space-y-8">
      {/* Header & Sync Banner */}
      <section className="game-surface rounded-3xl p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-2 max-w-2xl">
          <p className="text-sm font-bold text-sky-800">
            Lưu và khôi phục tiến độ học tập
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950">
            Nhật ký chinh phục tri thức
          </h1>
          <p className="text-base text-slate-700 leading-relaxed">
            Mọi bài đang làm dở và kết quả hoàn thành được lưu tự động trên thiết bị và đồng bộ bảo mật khi đăng nhập tài khoản Google.
          </p>
        </div>

        <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-5 min-w-[270px] space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            {user ? (
              <>
                <Cloud className="w-5 h-5 text-emerald-600" />
                <span>Đã đồng bộ tài khoản Google</span>
              </>
            ) : (
              <>
                <HardDrive className="w-5 h-5 text-amber-600" />
                <span>Đang lưu cục bộ trên trình duyệt</span>
              </>
            )}
          </div>

          {user ? (
            <div className="space-y-2">
              <p className="text-sm text-slate-700">
                Tài khoản: <strong className="text-slate-950">{user.displayName}</strong>
                {cloudCount !== null ? ` · ${cloudCount} bản ghi` : ''}
              </p>
              <button
                type="button"
                disabled={isRefreshingCloud}
                onClick={() => void refreshCloud()}
                className="inline-flex items-center gap-1.5 text-sm font-bold text-sky-800 hover:text-sky-950 cursor-pointer disabled:opacity-50"
              >
                <RefreshCw className={`w-4 h-4 ${isRefreshingCloud ? 'animate-spin' : ''}`} />
                <span>Kiểm tra đồng bộ đám mây</span>
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void signInWithGoogle()}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold game-btn-primary cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Đăng nhập Google để đồng bộ</span>
            </button>
          )}
        </div>
      </section>

      {/* 1. In-Progress Saved Sessions */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-extrabold text-slate-950">
          Bài đang làm dở ({drafts.length})
        </h2>

        {drafts.length === 0 ? (
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-6 text-base text-slate-700 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <span>Hiện chưa có bài luyện tập nào đang tạm dừng.</span>
            <button
              type="button"
              onClick={onOpenCatalog}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-600 text-white text-sm sm:text-base font-bold game-btn-primary w-fit cursor-pointer"
            >
              <Play className="w-4 h-4" />
              <span>Chọn bài mới để luyện</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
            {drafts.map((draft) => {
              const subj = getSubjectMeta(draft.subjectId);
              const isMock = draft.studyMode === 'mock_exam';
              const remSecs =
                isMock && draft.timeLimitSeconds
                  ? Math.max(0, draft.timeLimitSeconds - draft.elapsedSeconds)
                  : null;
              const remText =
                remSecs !== null
                  ? ` · Còn ${String(Math.floor(remSecs / 60)).padStart(2, '0')}:${String(remSecs % 60).padStart(2, '0')}`
                  : '';
              const flagCount = draft.flaggedQuestionIds?.length ?? 0;

              return (
                <div
                  key={draft.sessionId}
                  className={`game-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between gap-4 ${
                    isMock ? 'border-amber-300' : ''
                  }`}
                >
                  <div className="space-y-1.5">
                    <p className="text-sm font-bold text-slate-600">
                      <span className={isMock ? 'text-amber-800' : 'text-sky-800'}>
                        {isMock ? 'Đấu trường thi thử' : 'Chế độ luyện tập'}
                      </span>{' '}
                      · {subj.name} · Lưu lúc {formatDateTime(draft.updatedAtIso)}
                    </p>
                    <h3 className="font-display text-lg sm:text-xl font-extrabold text-slate-950">
                      {draft.targetTitle}
                    </h3>
                    <p className="text-sm font-medium text-slate-700 tabular-nums">
                      Đang ở câu {draft.currentIndex + 1}/{draft.questionIds.length} · Đã trả lời{' '}
                      {Object.keys(draft.answers).length} câu
                      {remText}
                      {isMock && flagCount > 0 ? ` · ${flagCount} câu xem lại` : ''}
                    </p>
                  </div>

                  <div className="flex items-center justify-between pt-3.5 border-t border-slate-200 gap-2">
                    <button
                      type="button"
                      onClick={() => void onDeleteDraft(draft.sessionId)}
                      className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-600 hover:text-rose-700 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                      <span>Xóa bản nháp</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onResumeSession(draft)}
                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm sm:text-base font-bold game-btn-amber cursor-pointer"
                    >
                      <Play className="w-4 h-4" />
                      <span>Tiếp tục ngay</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 2. Per-Subject Mastery Breakdown */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-extrabold text-slate-950">
          Thành tích theo {SUBJECTS.length} hòn đảo môn học
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {SUBJECTS.map((subj) => {
            const subjDone = completed.filter((c) => c.subjectId === subj.id);
            const avg =
              subjDone.length > 0
                ? Math.round(
                    subjDone.reduce((s, c) => s + c.accuracyPercent, 0) /
                      subjDone.length,
                  )
                : 0;
            return (
              <div key={subj.id} className="game-surface rounded-2xl p-5 space-y-2">
                <p className={`text-sm font-bold ${subj.accentTextClass}`}>
                  {subj.name}
                </p>
                <p className="font-mono text-3xl font-extrabold text-slate-950 tabular-nums">
                  {avg}%
                </p>
                <p className="text-sm font-medium text-slate-600 tabular-nums">
                  {subjDone.length} lượt hoàn thành
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* 3. Completed History Table */}
      <section className="space-y-4">
        <h2 className="font-display text-2xl font-extrabold text-slate-950">
          Lịch sử bài đã hoàn thành ({completed.length})
        </h2>

        {completed.length === 0 ? (
          <div className="rounded-2xl border-2 border-slate-200 bg-white p-6 text-base text-slate-700">
            Chưa có bài hoàn thành nào. Hoàn tất một bộ đề hoặc bài học để xem bảng tổng kết và lịch sử tại đây.
          </div>
        ) : (
          <div className="game-surface rounded-2xl overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-sm sm:text-base">
                <thead>
                  <tr className="border-b-2 border-slate-200 bg-slate-50 text-sm font-bold text-slate-700">
                    <th className="py-4 px-4">Bài làm</th>
                    <th className="py-4 px-4">Chế độ</th>
                    <th className="py-4 px-4">Môn học</th>
                    <th className="py-4 px-4">Điểm số</th>
                    <th className="py-4 px-4">Chính xác</th>
                    <th className="py-4 px-4">Thời điểm</th>
                    <th className="py-4 px-4 text-right">Xem lại</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {completed.map((item) => {
                    const subj = getSubjectMeta(item.subjectId);
                    const isMock = item.studyMode === 'mock_exam';
                    return (
                      <tr key={item.sessionId} className="hover:bg-slate-50/80">
                        <td className="py-4 px-4 font-bold text-slate-950">
                          {item.targetTitle}
                        </td>
                        <td className="py-4 px-4 text-sm font-bold whitespace-nowrap">
                          <span className={isMock ? 'text-amber-800' : 'text-sky-800'}>
                            {isMock ? 'Đấu trường thi thử' : 'Luyện tập'}
                          </span>
                          {item.submittedByTimeout && (
                            <span className="text-xs font-semibold text-rose-700 ml-1">
                              (Hết giờ)
                            </span>
                          )}
                        </td>
                        <td className="py-4 px-4 text-sm font-bold text-slate-700 whitespace-nowrap">
                          {subj.name}
                        </td>
                        <td className="py-4 px-4 font-mono font-bold text-slate-950 tabular-nums whitespace-nowrap">
                          {item.score}/{item.maxScore}
                        </td>
                        <td className="py-4 px-4 font-mono font-bold tabular-nums whitespace-nowrap">
                          <span
                            className={
                              item.accuracyPercent === 100
                                ? 'text-emerald-700'
                                : item.accuracyPercent >= 70
                                  ? 'text-sky-800'
                                  : 'text-rose-700'
                            }
                          >
                            {item.accuracyPercent}%
                          </span>
                        </td>
                        <td className="py-4 px-4 text-sm text-slate-600 whitespace-nowrap">
                          {formatDateTime(item.updatedAtIso)}
                        </td>
                        <td className="py-4 px-4 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => onViewCompletedSummary(item)}
                            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl border-2 border-slate-300 bg-white hover:bg-sky-50 hover:border-sky-400 text-sm font-bold text-sky-800 cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                            <span>Xem tổng kết</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </section>
    </div>
  );
};
