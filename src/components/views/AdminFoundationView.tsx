import React, { useState } from 'react';
import {
  ShieldCheck,
  Database,
  Lock,
  UploadCloud,
  CheckCircle2,
  LogIn,
  Layers,
  Timer,
  RotateCcw,
  Save,
} from 'lucide-react';
import { useAuth } from '../../firebase/authContext';
import { getFirebaseProjectInfo, OWNER_EMAIL } from '../../firebase/config';
import {
  MockExamTimerConfig,
  publishBankMetaToCloud,
} from '../../firebase/progressService';
import { SUBJECTS } from '../../data/subjects';
import { EXAMS, LESSONS, TOPICS } from '../../data/curriculumMeta';
import {
  ALL_QUESTIONS,
  getExamsBySubject,
  getLessonsBySubject,
  getQuestionsBySubject,
  getTopicsBySubject,
} from '../../data/questionBank';
import { SubjectId } from '../../types/curriculum';

interface AdminFoundationViewProps {
  mockTimerConfig: MockExamTimerConfig;
  onUpdateMockTimerConfig: (nextConfig: MockExamTimerConfig) => void;
  onBackToMap?: () => void;
}

export const AdminFoundationView: React.FC<AdminFoundationViewProps> = ({
  mockTimerConfig,
  onUpdateMockTimerConfig,
  onBackToMap,
}) => {
  const { user, profile, isOwner, connectionState, signInWithGoogle } = useAuth();
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [timerDraft, setTimerDraft] = useState<Record<SubjectId, string>>(() => {
    const initial = {} as Record<SubjectId, string>;
    for (const s of SUBJECTS) {
      const val = mockTimerConfig[s.id];
      initial[s.id] = typeof val === 'number' ? String(val) : '';
    }
    return initial;
  });
  const [timerNotice, setTimerNotice] = useState<string | null>(null);
  const projectInfo = getFirebaseProjectInfo();

  const handleSaveTimers = () => {
    if (!user || !isOwner) return;
    const next: MockExamTimerConfig = {};
    for (const s of SUBJECTS) {
      const raw = timerDraft[s.id]?.trim();
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 180) {
          next[s.id] = Math.round(parsed);
        }
      }
    }
    onUpdateMockTimerConfig(next);
    setTimerNotice(
      'Đã lưu cấu hình thời gian Đấu trường thi thử. Các bài thi thử mới sẽ áp dụng ngay thời gian này.',
    );
  };

  const handleResetTimers = () => {
    if (!user || !isOwner) return;
    const cleared = {} as Record<SubjectId, string>;
    for (const s of SUBJECTS) {
      cleared[s.id] = '';
    }
    setTimerDraft(cleared);
    onUpdateMockTimerConfig({});
    setTimerNotice(
      'Đã khôi phục toàn bộ thời gian Đấu trường thi thử về mặc định theo đề nguồn.',
    );
  };

  const handleSyncBanks = async () => {
    if (!isOwner) return;
    setIsSyncing(true);
    setSyncStatus(null);
    try {
      for (const subj of SUBJECTS) {
        const count = getQuestionsBySubject(subj.id).length;
        await publishBankMetaToCloud(
          `bank_${subj.id}_v1`,
          subj.id,
          `Ngân hàng câu hỏi chuẩn — ${subj.name}`,
          count,
        );
      }
      setSyncStatus(
        `Đã đồng bộ thành công danh mục ${SUBJECTS.length} ngân hàng câu hỏi lên Firestore (/questionBanks).`,
      );
    } catch {
      setSyncStatus(
        'Không thể đồng bộ ngân hàng câu hỏi. Vui lòng kiểm tra quyền chủ sở hữu đã xác thực email.',
      );
    } finally {
      setIsSyncing(false);
    }
  };

  if (!user || !isOwner) {
    return (
      <section className="game-surface rounded-3xl p-8 max-w-xl mx-auto text-center space-y-4">
        <div className="w-14 h-14 rounded-2xl bg-rose-50 border-2 border-rose-200 text-rose-600 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7" />
        </div>
        <h1 className="font-display text-2xl font-extrabold text-slate-950">
          Không có quyền truy cập khu vực quản trị
        </h1>
        <p className="text-base text-slate-700 leading-relaxed">
          Chế độ khách và tài khoản học sinh không được phép truy cập khu vực quản trị. Chỉ tài khoản Chủ sở hữu đã đăng nhập mới có quyền mở trang này.
        </p>
        {onBackToMap && (
          <button
            type="button"
            onClick={onBackToMap}
            className="inline-flex items-center justify-center px-6 py-3 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-base font-bold game-btn-primary cursor-pointer"
          >
            Quay về Bản đồ
          </button>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-8">
      <section className="game-surface rounded-3xl p-6 sm:p-8 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <p className="text-sm font-bold text-sky-800">
              Cấu hình Đấu trường thi thử · Phân quyền chủ sở hữu · Hạ tầng dữ liệu
            </p>
            <h1 className="font-display text-2xl sm:text-3xl font-extrabold text-slate-950">
              Trung tâm Quản trị & Cấu hình Học tập
            </h1>
            <p className="text-base text-slate-700 leading-relaxed">
              Quản trị viên có thể tùy chỉnh thời gian làm bài cho Đấu trường thi thử theo từng môn học, hoặc giữ mặc định theo thời lượng đề nguồn, đồng thời theo dõi trạng thái đồng bộ dữ liệu.
            </p>
          </div>

          <div className="rounded-2xl border-2 border-slate-200 bg-slate-50 p-4 min-w-[270px] space-y-2">
            <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <ShieldCheck
                className={`w-5 h-5 ${isOwner ? 'text-emerald-600' : 'text-slate-500'}`}
              />
              <span>
                Vai trò hiện tại:{' '}
                {user ? (isOwner ? 'Chủ sở hữu (Owner)' : 'Học sinh (Student)') : 'Khách (Chưa đăng nhập)'}
              </span>
            </div>
            {user ? (
              <p className="text-xs text-slate-600 break-all">
                Tài khoản: {user.email} · {user.emailVerified ? 'Email đã xác thực' : 'Chưa xác thực email'}
              </p>
            ) : (
              <button
                type="button"
                onClick={() => void signInWithGoogle()}
                className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-sm font-bold game-btn-primary cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Đăng nhập tài khoản Chủ sở hữu</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Mock Exam Timer Configuration Card */}
      <section className="game-surface rounded-2xl p-6 space-y-5 border-amber-300">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-xl font-extrabold text-slate-950 flex items-center gap-2">
              <Timer className="w-5 h-5 text-amber-600" />
              <span>Cấu hình thời gian Đấu trường thi thử</span>
            </h2>
            <p className="text-sm text-slate-700">
              Nhập số phút (từ 5 đến 180 phút) để áp dụng riêng cho từng môn, hoặc để trống để dùng đúng thời lượng mặc định theo đề nguồn.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={handleResetTimers}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border-2 border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-bold cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>Về mặc định</span>
            </button>
            <button
              type="button"
              onClick={handleSaveTimers}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-sm font-bold game-btn-amber cursor-pointer"
            >
              <Save className="w-4 h-4" />
              <span>Lưu thời gian thi thử</span>
            </button>
          </div>
        </div>

        {timerNotice && (
          <div className="rounded-xl bg-emerald-50 border-2 border-emerald-300 p-3.5 text-sm font-bold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-5 h-5 text-emerald-700 shrink-0" />
            <span>{timerNotice}</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {SUBJECTS.map((subj) => {
            const defaultMins = getExamsBySubject(subj.id)[0]?.durationMinutes ?? 40;
            const activeOverride = mockTimerConfig[subj.id];

            return (
              <div
                key={subj.id}
                className="rounded-2xl border-2 border-slate-200 bg-slate-50/70 p-4 space-y-2.5"
              >
                <div>
                  <p className={`text-sm font-extrabold ${subj.accentTextClass}`}>
                    {subj.name}
                  </p>
                  <p className="text-xs font-semibold text-slate-600 mt-0.5 tabular-nums">
                    Đề nguồn: {defaultMins} phút
                  </p>
                </div>

                <label className="block space-y-1">
                  <span className="text-xs font-bold text-slate-700">
                    Thời gian tùy chỉnh (phút)
                  </span>
                  <input
                    type="number"
                    min={5}
                    max={180}
                    inputMode="numeric"
                    value={timerDraft[subj.id] ?? ''}
                    onChange={(e) => {
                      setTimerNotice(null);
                      setTimerDraft((prev) => ({ ...prev, [subj.id]: e.target.value }));
                    }}
                    placeholder={`Mặc định (${defaultMins})`}
                    className="w-full px-3 py-2 rounded-xl border-2 border-slate-300 bg-white focus:border-amber-500 focus:outline-none text-sm font-mono font-bold text-slate-950"
                  />
                </label>

                <p className="text-xs font-semibold text-slate-600 tabular-nums">
                  Đang áp dụng:{' '}
                  <strong className={activeOverride ? 'text-amber-800' : 'text-slate-900'}>
                    {activeOverride ? `${activeOverride} phút (tùy chỉnh)` : `${defaultMins} phút (mặc định)`}
                  </strong>
                </p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Infrastructure & RBAC Grid */}
      <section className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="game-surface rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Database className="w-4 h-4 text-sky-600" />
            <span>Kết nối Firestore</span>
          </div>
          <p className="text-sm text-slate-700">
            Trạng thái:{' '}
            <strong className="text-slate-950">
              {connectionState === 'connected'
                ? 'Đã kết nối máy chủ'
                : connectionState === 'offline'
                  ? 'Ngoại tuyến'
                  : 'Đang kiểm tra'}
            </strong>
          </p>
          <p className="text-xs font-mono text-slate-600 break-all">
            Project: {projectInfo.projectId}
          </p>
          <p className="text-xs font-mono text-slate-600 break-all">
            DB: {projectInfo.databaseId}
          </p>
        </div>

        <div className="game-surface rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Lock className="w-4 h-4 text-emerald-600" />
            <span>Bảo mật & RBAC</span>
          </div>
          <p className="text-sm text-slate-700 leading-relaxed">
            Chủ sở hữu mặc định:{' '}
            <span className="font-mono font-semibold text-slate-900">{OWNER_EMAIL}</span>
          </p>
          <p className="text-xs text-slate-600 leading-relaxed">
            Phân tách quyền rõ ràng trên 5 collection: <span className="font-mono">/users</span>,{' '}
            <span className="font-mono">/admins</span>,{' '}
            <span className="font-mono">/progress</span>,{' '}
            <span className="font-mono">/mastery</span>,{' '}
            <span className="font-mono">/questionBanks</span>.
          </p>
        </div>

        <div className="game-surface rounded-2xl p-5 space-y-2">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Layers className="w-4 h-4 text-amber-600" />
            <span>Quy mô ngân hàng hiện có</span>
          </div>
          <p className="font-mono text-2xl font-extrabold text-slate-950 tabular-nums">
            {ALL_QUESTIONS.length} câu hỏi
          </p>
          <p className="text-sm text-slate-700">
            Phủ đều {SUBJECTS.length} môn học, {EXAMS.length} bộ đề, {TOPICS.length} chuyên đề, {LESSONS.length} bài học.
          </p>
        </div>
      </section>

      {/* Owner Action & Question Bank Audit Table */}
      <section className="game-surface rounded-2xl p-6 space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-lg sm:text-xl font-extrabold text-slate-950">
              Cấu trúc ngân hàng câu hỏi {SUBJECTS.length} môn học
            </h2>
            <p className="text-sm text-slate-600 mt-0.5">
              Chủ sở hữu đã xác thực có thể đồng bộ danh mục ngân hàng lên Firestore.
            </p>
          </div>

          {isOwner ? (
            <button
              type="button"
              disabled={isSyncing}
              onClick={() => void handleSyncBanks()}
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold game-btn-emerald whitespace-nowrap cursor-pointer disabled:opacity-50"
            >
              <UploadCloud className="w-4 h-4" />
              <span>
                {isSyncing ? 'Đang đồng bộ...' : 'Đồng bộ danh mục lên Firestore'}
              </span>
            </button>
          ) : (
            <span className="text-xs font-semibold text-slate-600">
              Yêu cầu đăng nhập tài khoản Chủ sở hữu để đồng bộ Firestore.
            </span>
          )}
        </div>

        {syncStatus && (
          <div className="rounded-xl bg-emerald-50 border border-emerald-200 p-3.5 text-sm font-semibold text-emerald-900 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{syncStatus}</span>
          </div>
        )}

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm sm:text-base">
            <thead>
              <tr className="border-b-2 border-slate-200 bg-slate-50 text-sm font-bold text-slate-700">
                <th className="py-3.5 px-4">Môn học</th>
                <th className="py-3.5 px-4">Hòn đảo tri thức</th>
                <th className="py-3.5 px-4">Bộ đề</th>
                <th className="py-3.5 px-4">Chuyên đề</th>
                <th className="py-3.5 px-4">Bài học</th>
                <th className="py-3.5 px-4">Số câu hỏi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {SUBJECTS.map((s) => (
                <tr key={s.id}>
                  <td className="py-3.5 px-4 font-bold text-slate-950">{s.name}</td>
                  <td className="py-3.5 px-4 text-slate-700">{s.islandName}</td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    {getExamsBySubject(s.id).length}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    {getTopicsBySubject(s.id).length}
                  </td>
                  <td className="py-3.5 px-4 font-mono tabular-nums">
                    {getLessonsBySubject(s.id).length}
                  </td>
                  <td className="py-3.5 px-4 font-mono font-bold text-sky-800 tabular-nums">
                    {getQuestionsBySubject(s.id).length}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {profile && (
          <p className="text-sm text-slate-600 pt-2 border-t border-slate-200 tabular-nums">
            Hồ sơ hiện tại: {profile.displayName} · Điểm kinh nghiệm tích lũy: {profile.totalXp} XP · Hoàn thành: {profile.completedSessions} lượt
          </p>
        )}
      </section>
    </div>
  );
};
