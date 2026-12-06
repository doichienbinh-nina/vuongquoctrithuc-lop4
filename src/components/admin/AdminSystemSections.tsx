import React, { useMemo, useState } from 'react';
import {
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Download,
  Upload,
  RotateCcw,
  UploadCloud,
  Save,
  Trash2,
  Database,
  Timer,
  Sliders,
} from 'lucide-react';
import { getFirebaseProjectInfo, OWNER_EMAIL } from '../../firebase/config';
import {
  MockExamTimerConfig,
  publishBankMetaToCloud,
} from '../../firebase/progressService';
import {
  createCloudBackupRecord,
  seedBaselineCurriculumToCloud,
  writeAdminLogDoc,
} from '../../firebase/sharedDbService';
import { SHARED_COLLECTIONS } from '../../firebase/sharedDbTypes';
import { useAuth } from '../../firebase/authContext';
import { useSharedCurriculum } from '../../firebase/sharedCurriculumContext';
import { SubjectId } from '../../types/curriculum';
import {
  createDefaultAdminCmsState,
  runQuestionBankAudit,
} from '../../admin/adminStore';
import { AdminCmsState } from '../../admin/adminTypes';
import { AdminSectionCommonProps } from './AdminCoreSections';

/* ============================================================================
 * 14. KIỂM ĐỊNH NGÂN HÀNG CÂU HỎI (Quality Audit)
 * ============================================================================ */
export const AdminQualityAuditSection: React.FC<AdminSectionCommonProps> = ({
  data,
  onSelectSection,
}) => {
  const [severityFilter, setSeverityFilter] = useState<'all' | 'error' | 'warning'>('all');
  const issues = useMemo(() => runQuestionBankAudit(data), [data]);
  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  const visible = issues.filter(
    (i) => severityFilter === 'all' || i.severity === severityFilter,
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Tổng câu hỏi đã quét</p>
          <p className="font-mono text-2xl font-bold text-slate-950 tabular-nums mt-1">
            {data.questions.length}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            {data.exams.length} bộ đề · {data.lessons.length} bài học
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Lỗi nghiêm trọng cần sửa</p>
          <p
            className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
              errorCount === 0 ? 'text-emerald-700' : 'text-rose-600'
            }`}
          >
            {errorCount}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Định dạng đầu câu, đáp án trắc nghiệm, nội dung chuẩn
          </p>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-5">
          <p className="text-xs font-semibold text-slate-500">Cảnh báo cần lưu ý</p>
          <p
            className={`font-mono text-2xl font-bold tabular-nums mt-1 ${
              warningCount === 0 ? 'text-emerald-700' : 'text-amber-700'
            }`}
          >
            {warningCount}
          </p>
          <p className="text-xs text-slate-500 mt-0.5">
            Thang điểm bộ đề, độ phủ bài học, lời giải 3 bước
          </p>
        </div>
      </div>

      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-base font-bold text-slate-900">
            Kết quả kiểm định tự động ({visible.length} mục)
          </h2>

          <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
            {(
              [
                { id: 'all', label: `Tất cả (${issues.length})` },
                { id: 'error', label: `Lỗi (${errorCount})` },
                { id: 'warning', label: `Cảnh báo (${warningCount})` },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSeverityFilter(tab.id)}
                className={`px-3 py-1.5 rounded-md text-xs font-semibold cursor-pointer ${
                  severityFilter === tab.id
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>
        </div>

        {visible.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <CheckCircle2 className="w-8 h-8 text-emerald-600 mx-auto" />
            <p className="text-sm font-semibold text-slate-900">
              Không phát hiện vấn đề nào trong phạm vi lọc hiện tại!
            </p>
            <p className="text-xs text-slate-500">
              Ngân hàng câu hỏi đạt chuẩn sạch lỗi dấu câu, đáp án và cấu trúc đề.
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {visible.slice(0, 60).map((issue) => (
              <div
                key={issue.id}
                className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-slate-50/70"
              >
                <div className="flex items-start gap-3">
                  {issue.severity === 'error' ? (
                    <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  ) : (
                    <ShieldCheck className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  )}
                  <div>
                    <p className="text-sm font-medium text-slate-900">{issue.message}</p>
                    <p className="text-xs text-slate-500 mt-0.5">
                      {issue.category} · Mã: <span className="font-mono">{issue.targetId}</span>
                    </p>
                  </div>
                </div>

                {issue.questionId && (
                  <button
                    type="button"
                    onClick={() => onSelectSection('questions', issue.questionId)}
                    className="px-3 py-1.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 whitespace-nowrap cursor-pointer shrink-0"
                  >
                    Mở chỉnh sửa
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 15. SAO LƯU VÀ KHÔI PHỤC (Backup & Restore)
 * ============================================================================ */
export const AdminBackupRestoreSection: React.FC<AdminSectionCommonProps> = ({
  cms,
  data,
  adminCloud,
  mockTimerConfig,
  onUpdateCms,
  onUpdateMockTimerConfig,
}) => {
  const { isOwner } = useAuth();
  const { cloudCounts, isFullCloudBankSeeded } = useSharedCurriculum();
  const [notice, setNotice] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [seedProgress, setSeedProgress] = useState<{ pct: number; label: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const handleDownloadBackup = async () => {
    const payload = {
      exportedAtIso: new Date().toISOString(),
      app: 'Vương Quốc Tri Thức',
      cms,
      mockTimerConfig,
      summary: {
        totalQuestions: data.questions.length,
        totalExams: data.exams.length,
        totalLessons: data.lessons.length,
      },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `vuong-quoc-tri-thuc-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);

    await createCloudBackupRecord({
      label: `Bản sao lưu ngày ${new Date().toLocaleDateString('vi-VN')}`,
      totalQuestions: data.questions.length,
      totalExamSets: data.exams.length,
      totalTopics: data.topics.length,
      totalLessons: data.lessons.length,
    });
    await writeAdminLogDoc({
      section: 'Sao lưu và khôi phục',
      action: 'Xuất bản sao lưu JSON & lưu hồ sơ Cloud',
      targetCollection: 'backups',
      detail: `Xuất thành công (${data.questions.length} câu hỏi, ${data.exams.length} bộ đề)`,
    });
    setNotice('Đã tải xuống tệp sao lưu JSON và ghi nhận bản sao lưu lên Cloud Firestore.');
  };

  const handleRestoreFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as {
          cms?: Partial<AdminCmsState>;
          mockTimerConfig?: MockExamTimerConfig;
        };
        if (!parsed || typeof parsed !== 'object' || !parsed.cms) {
          setNotice('Tệp JSON không đúng định dạng sao lưu của hệ thống.');
          return;
        }
        onUpdateCms(
          () => ({
            ...createDefaultAdminCmsState(),
            ...parsed.cms,
          }),
          'Sao lưu và khôi phục',
          'Khôi phục bản sao lưu lên Cloud Firestore',
          file.name,
        );
        if (parsed.mockTimerConfig) {
          onUpdateMockTimerConfig(parsed.mockTimerConfig);
        }
        setNotice(`Đã khôi phục và đồng bộ dữ liệu từ "${file.name}" lên Cloud Firestore.`);
      } catch {
        setNotice('Không thể đọc tệp sao lưu. Vui lòng chọn tệp .json hợp lệ.');
      }
    };
    reader.readAsText(file, 'utf-8');
  };

  const handleSyncFullBankToCloud = async () => {
    if (!isOwner) return;
    setIsSyncing(true);
    setNotice(null);
    setSeedProgress({ pct: 5, label: 'Đang chuẩn bị dữ liệu 22 collection dùng chung...' });
    try {
      const { totalWritten } = await seedBaselineCurriculumToCloud((pct, label) => {
        setSeedProgress({ pct, label });
      });

      for (const subj of data.subjects) {
        const count = data.questions.filter((q) => q.subjectId === subj.id).length;
        await publishBankMetaToCloud(
          `bank_${subj.id}_v1`,
          subj.id,
          `Ngân hàng câu hỏi — ${subj.name}`,
          count,
        );
      }

      await createCloudBackupRecord({
        label: `Đồng bộ toàn bộ ngân hàng gốc (${totalWritten} bản ghi)`,
        totalQuestions: data.questions.length,
        totalExamSets: data.exams.length,
        totalTopics: data.topics.length,
        totalLessons: data.lessons.length,
      });

      await writeAdminLogDoc({
        section: 'Sao lưu và khôi phục',
        action: 'Đồng bộ toàn bộ ngân hàng lên Cloud Firestore',
        targetCollection: 'questions',
        detail: `Đã ghi ${totalWritten} bản ghi dùng chung lên Cloud Firestore`,
      });

      setNotice(
        `Đã đồng bộ thành công toàn bộ ${totalWritten} bản ghi (5 môn, 17 chuyên đề, 51 bài học, 51 bộ đề, 537 câu hỏi) lên Cloud Firestore!`,
      );
    } catch (err) {
      console.error('Seed cloud bank failed:', err);
      setNotice(
        'Không thể đồng bộ lên Cloud Firestore. Vui lòng kiểm tra kết nối mạng và phiên đăng nhập Chủ sở hữu.',
      );
    } finally {
      setIsSyncing(false);
      setSeedProgress(null);
    }
  };

  const collectionStats = [
    { name: SHARED_COLLECTIONS.subjects, count: adminCloud.allSubjects.length },
    { name: SHARED_COLLECTIONS.chapters, count: adminCloud.allChapters.length },
    { name: SHARED_COLLECTIONS.topics, count: adminCloud.allTopics.length },
    { name: SHARED_COLLECTIONS.lessons, count: adminCloud.allLessons.length },
    { name: SHARED_COLLECTIONS.knowledgeUnits, count: adminCloud.allKnowledgeUnits.length },
    { name: SHARED_COLLECTIONS.examSets, count: adminCloud.allExamSets.length },
    { name: SHARED_COLLECTIONS.questions, count: adminCloud.allQuestions.length },
    { name: SHARED_COLLECTIONS.answerKeys, count: cloudCounts.answerKeys },
    { name: SHARED_COLLECTIONS.scoringRubrics, count: cloudCounts.scoringRubrics },
    { name: SHARED_COLLECTIONS.mediaAssets, count: adminCloud.allMediaAssets.length },
    { name: SHARED_COLLECTIONS.sourceDocuments, count: adminCloud.sourceDocuments.length },
    { name: SHARED_COLLECTIONS.importJobs, count: adminCloud.importJobs.length },
    { name: SHARED_COLLECTIONS.reviewQueue, count: adminCloud.reviewQueue.length },
    { name: SHARED_COLLECTIONS.studentAttempts, count: adminCloud.studentAttempts.length },
    { name: SHARED_COLLECTIONS.studentAnswers, count: adminCloud.studentAnswers.length },
    { name: SHARED_COLLECTIONS.adminLogs, count: adminCloud.adminLogs.length },
    { name: SHARED_COLLECTIONS.backups, count: adminCloud.backups.length },
  ];

  return (
    <div className="space-y-6">
      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{notice}</span>
        </div>
      )}

      {/* Live Shared Cloud Firestore Architecture Overview */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900">
              Cơ sở dữ liệu dùng chung Cloud Firestore (22 nhóm dữ liệu)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Không sử dụng LocalStorage làm kho câu hỏi chính. Mọi bộ đề và câu hỏi xuất bản đều đồng bộ trực tiếp tới học sinh trên mọi thiết bị.
            </p>
          </div>
          <span
            className={`text-xs font-semibold ${
              isFullCloudBankSeeded ? 'text-emerald-700' : 'text-sky-700'
            }`}
          >
            {isFullCloudBankSeeded
              ? 'Toàn bộ ngân hàng đã đồng bộ trên Cloud Firestore'
              : `Đang có ${adminCloud.allExamSets.length} bộ đề & ${adminCloud.allQuestions.length} câu hỏi trên Cloud`}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-2.5">
          {collectionStats.map((c) => (
            <div
              key={c.name}
              className="rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 flex items-center justify-between gap-2"
            >
              <span className="font-mono text-[11px] text-slate-700 truncate">{c.name}</span>
              <span className="font-mono text-xs font-bold text-slate-950 tabular-nums shrink-0">
                {c.count}
              </span>
            </div>
          ))}
        </div>

        {seedProgress && (
          <div className="space-y-1.5 pt-2">
            <div className="flex items-center justify-between text-xs font-semibold text-sky-800">
              <span>{seedProgress.label}</span>
              <span className="font-mono tabular-nums">{seedProgress.pct}%</span>
            </div>
            <div className="h-2 rounded-full bg-slate-200 overflow-hidden">
              <div
                className="h-full bg-sky-600 transition-all duration-200"
                style={{ width: `${seedProgress.pct}%` }}
              />
            </div>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <h3 className="font-display text-base font-bold text-slate-900">
              Đồng bộ toàn bộ ngân hàng lên Cloud Firestore
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Đẩy toàn bộ 5 môn học, 17 chuyên đề, 51 bài học, 51 bộ đề và 537 câu hỏi gốc lên Cloud Firestore theo định dạng chuẩn ID độc lập.
            </p>
          </div>
          <button
            type="button"
            disabled={isSyncing}
            onClick={() => void handleSyncFullBankToCloud()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-semibold cursor-pointer disabled:opacity-50"
          >
            <UploadCloud className="w-4 h-4" />
            <span>{isSyncing ? 'Đang đồng bộ Cloud...' : 'Đồng bộ toàn bộ lên Cloud'}</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <h3 className="font-display text-base font-bold text-slate-900">
              Xuất bản sao lưu (.json)
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Tải bản sao lưu toàn bộ ngân hàng câu hỏi, cài đặt và điểm chấm tự luận về máy tính đồng thời ghi nhận lịch sử trên Cloud Firestore.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void handleDownloadBackup()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
          >
            <Download className="w-4 h-4" />
            <span>Tải xuống bản sao lưu</span>
          </button>
        </div>

        <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col justify-between gap-4">
          <div className="space-y-1.5">
            <h3 className="font-display text-base font-bold text-slate-900">
              Khôi phục từ tệp sao lưu
            </h3>
            <p className="text-sm text-slate-600 leading-relaxed">
              Chọn tệp sao lưu <span className="font-mono">.json</span> đã xuất trước đó để khôi phục và đẩy dữ liệu lên Cloud Firestore dùng chung.
            </p>
          </div>
          <label className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-slate-800 text-sm font-semibold cursor-pointer">
            <Upload className="w-4 h-4" />
            <span>Chọn tệp sao lưu (.json)</span>
            <input
              type="file"
              accept=".json"
              onChange={handleRestoreFile}
              className="hidden"
            />
          </label>
        </div>
      </div>

      {/* Cloud Backups History */}
      {adminCloud.backups.length > 0 && (
        <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
          <div className="px-5 py-3.5 border-b border-slate-200">
            <h3 className="font-display text-sm font-bold text-slate-900">
              Lịch sử sao lưu đám mây ({adminCloud.backups.length})
            </h3>
          </div>
          <div className="divide-y divide-slate-200">
            {adminCloud.backups.slice(0, 10).map((b) => (
              <div
                key={b.id}
                className="px-5 py-3 flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div>
                  <span className="font-semibold text-slate-900">{b.label}</span>
                  <span className="text-slate-400 mx-1.5">·</span>
                  <span className="font-mono text-slate-600">
                    {b.totalQuestions} câu · {b.totalExamSets} đề · {b.totalLessons} bài học
                  </span>
                </div>
                <span className="font-mono text-slate-500 tabular-nums">
                  {new Date(b.createdAtIso).toLocaleString('vi-VN')}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Reset Timer Config */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h3 className="font-display text-sm font-bold text-slate-900">
            Đặt lại cấu hình thời gian thi thử về mặc định đề nguồn
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            Giữ nguyên toàn bộ ngân hàng câu hỏi trên Cloud Firestore, chỉ đặt lại cấu hình thời gian thi thử mặc định.
          </p>
        </div>

        {confirmReset ? (
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => {
                onUpdateMockTimerConfig({});
                setConfirmReset(false);
                setNotice('Đã đặt lại cấu hình thời gian Đấu trường thi thử về mặc định.');
              }}
              className="px-4 py-2 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold cursor-pointer"
            >
              Xác nhận đặt lại
            </button>
            <button
              type="button"
              onClick={() => setConfirmReset(false)}
              className="px-4 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
            >
              Hủy
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg border border-rose-300 bg-rose-50 hover:bg-rose-100 text-rose-800 text-xs font-semibold whitespace-nowrap cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Đặt lại cấu hình giờ thi</span>
          </button>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
 * 16. NHẬT KÝ HOẠT ĐỘNG (Activity Logs)
 * ============================================================================ */
export const AdminActivityLogsSection: React.FC<AdminSectionCommonProps> = ({
  cms,
  onUpdateCms,
}) => {
  const [confirmClear, setConfirmClear] = useState(false);

  const handleExportCsv = () => {
    const header = 'Thời gian,Người thực hiện,Phân hệ,Thao tác,Chi tiết\n';
    const body = cms.activityLogs
      .map((l) =>
        [
          new Date(l.timestampIso).toLocaleString('vi-VN'),
          l.actorEmail,
          l.section,
          l.action,
          l.detail.replace(/"/g, '""'),
        ]
          .map((cell) => `"${cell}"`)
          .join(','),
      )
      .join('\n');
    const blob = new Blob(['\uFEFF' + header + body], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `nhat-ky-quan-tri-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
      <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-base font-bold text-slate-900">
            Nhật ký hoạt động quản trị ({cms.activityLogs.length})
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Ghi nhận tự động mọi thao tác thêm, sửa, kiểm duyệt, chấm điểm và sao lưu
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={cms.activityLogs.length === 0}
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" />
            <span>Xuất CSV</span>
          </button>

          {confirmClear ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  onUpdateCms(
                    (prev) => ({ ...prev, activityLogs: [] }),
                    'Nhật ký hoạt động',
                    'Dọn dẹp nhật ký',
                    'Đã xóa lịch sử nhật ký cũ',
                  );
                  setConfirmClear(false);
                }}
                className="px-3 py-2 rounded-lg bg-rose-600 text-white text-xs font-semibold cursor-pointer"
              >
                Xác nhận xóa
              </button>
              <button
                type="button"
                onClick={() => setConfirmClear(false)}
                className="px-3 py-2 rounded-lg border border-slate-300 text-xs font-semibold text-slate-700 cursor-pointer"
              >
                Hủy
              </button>
            </div>
          ) : (
            <button
              type="button"
              disabled={cms.activityLogs.length === 0}
              onClick={() => setConfirmClear(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-rose-50 hover:text-rose-700 text-xs font-semibold text-slate-700 disabled:opacity-40 cursor-pointer"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Xóa nhật ký cũ</span>
            </button>
          )}
        </div>
      </div>

      {cms.activityLogs.length === 0 ? (
        <p className="p-10 text-center text-sm text-slate-500">
          Chưa có bản ghi hoạt động nào.
        </p>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-xs font-semibold text-slate-600">
                <th className="py-3 px-4">Thời gian</th>
                <th className="py-3 px-4">Phân hệ</th>
                <th className="py-3 px-4">Thao tác</th>
                <th className="py-3 px-4">Chi tiết</th>
                <th className="py-3 px-4">Người thực hiện</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {cms.activityLogs.map((log) => (
                <tr key={log.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap tabular-nums">
                    {new Date(log.timestampIso).toLocaleString('vi-VN')}
                  </td>
                  <td className="py-3 px-4 text-xs font-semibold text-slate-700 whitespace-nowrap">
                    {log.section}
                  </td>
                  <td className="py-3 px-4 font-semibold text-slate-900 whitespace-nowrap">
                    {log.action}
                  </td>
                  <td className="py-3 px-4 text-slate-600">{log.detail}</td>
                  <td className="py-3 px-4 font-mono text-xs text-slate-500 whitespace-nowrap">
                    {log.actorEmail}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};

/* ============================================================================
 * 17. CÀI ĐẶT HỆ THỐNG (System Settings & Mock Exam Timers)
 * ============================================================================ */
export const AdminSettingsSection: React.FC<AdminSectionCommonProps> = ({
  cms,
  data,
  mockTimerConfig,
  onUpdateCms,
  onUpdateMockTimerConfig,
}) => {
  const { connectionState } = useAuth();
  const projectInfo = getFirebaseProjectInfo();

  const [timerDraft, setTimerDraft] = useState<Record<SubjectId, string>>(() => {
    const initial = {} as Record<SubjectId, string>;
    for (const s of data.subjects) {
      const val = mockTimerConfig[s.id];
      initial[s.id] = typeof val === 'number' ? String(val) : '';
    }
    return initial;
  });
  const [settingsDraft, setSettingsDraft] = useState(cms.systemSettings);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  const handleSaveAllSettings = () => {
    const nextTimers: MockExamTimerConfig = {};
    for (const s of data.subjects) {
      const raw = timerDraft[s.id]?.trim();
      if (raw) {
        const parsed = Number(raw);
        if (Number.isFinite(parsed) && parsed >= 5 && parsed <= 180) {
          nextTimers[s.id] = Math.round(parsed);
        }
      }
    }
    onUpdateMockTimerConfig(nextTimers);
    onUpdateCms(
      (prev) => ({
        ...prev,
        systemSettings: settingsDraft,
      }),
      'Cài đặt hệ thống',
      'Cập nhật cấu hình hệ thống & thời gian thi thử',
      'Đã lưu cấu hình mới',
    );
    setSavedNotice('Đã lưu toàn bộ cài đặt hệ thống và cấu hình thời gian Đấu trường thi thử.');
  };

  return (
    <div className="space-y-6">
      {savedNotice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm font-semibold text-emerald-900 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" />
          <span>{savedNotice}</span>
        </div>
      )}

      {/* Mock Exam Timers */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
              <Timer className="w-4 h-4 text-amber-600" />
              <span>Thời gian Đấu trường thi thử theo môn học</span>
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nhập số phút (5–180) cho từng môn, hoặc để trống để sử dụng đúng thời lượng mặc định của đề nguồn.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              const cleared = {} as Record<SubjectId, string>;
              for (const s of data.subjects) cleared[s.id] = '';
              setTimerDraft(cleared);
              onUpdateMockTimerConfig({});
              setSavedNotice('Đã đặt lại thời gian thi thử về mặc định theo đề nguồn.');
            }}
            className="px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Về mặc định đề nguồn
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
          {data.subjects.map((s) => {
            const defaultMins =
              data.exams.find((e) => e.subjectId === s.id)?.durationMinutes ?? 40;
            return (
              <label
                key={s.id}
                className="block rounded-lg border border-slate-200 bg-slate-50 p-3.5 space-y-2"
              >
                <span className="block text-xs font-bold text-slate-900">{s.name}</span>
                <span className="block text-[11px] text-slate-500">
                  Mặc định: {defaultMins} phút
                </span>
                <input
                  type="number"
                  min={5}
                  max={180}
                  value={timerDraft[s.id] ?? ''}
                  onChange={(e) => {
                    setSavedNotice(null);
                    setTimerDraft((prev) => ({ ...prev, [s.id]: e.target.value }));
                  }}
                  placeholder={`${defaultMins} phút`}
                  className="w-full px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-sm font-mono font-semibold"
                />
              </label>
            );
          })}
        </div>
      </div>

      {/* General Learning Preferences */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-4">
        <h2 className="font-display text-base font-bold text-slate-900 flex items-center gap-2">
          <Sliders className="w-4 h-4 text-sky-700" />
          <span>Tùy chọn vận hành hệ thống</span>
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <label className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-slate-900">Mặc định đảo thứ tự đáp án</p>
              <p className="text-xs text-slate-500">Tự động xáo trộn A, B, C, D khi bắt đầu làm bài</p>
            </div>
            <input
              type="checkbox"
              checked={settingsDraft.defaultShuffleOptions}
              onChange={(e) =>
                setSettingsDraft((prev) => ({
                  ...prev,
                  defaultShuffleOptions: e.target.checked,
                }))
              }
              className="w-4 h-4 accent-slate-900"
            />
          </label>

          <label className="flex items-center justify-between gap-3 p-3.5 rounded-lg border border-slate-200 cursor-pointer">
            <div>
              <p className="text-sm font-semibold text-slate-900">Âm thanh phản hồi mặc định</p>
              <p className="text-xs text-slate-500">Phát âm thanh đúng/sai ở chế độ luyện tập và cảnh báo hết giờ</p>
            </div>
            <input
              type="checkbox"
              checked={settingsDraft.defaultSoundEnabled}
              onChange={(e) =>
                setSettingsDraft((prev) => ({
                  ...prev,
                  defaultSoundEnabled: e.target.checked,
                }))
              }
              className="w-4 h-4 accent-slate-900"
            />
          </label>
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="button"
            onClick={handleSaveAllSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>Lưu tất cả cài đặt</span>
          </button>
        </div>
      </div>

      {/* Infrastructure Info */}
      <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-3">
        <h3 className="font-display text-sm font-bold text-slate-900 flex items-center gap-2">
          <Database className="w-4 h-4 text-slate-600" />
          <span>Thông tin kết nối & phân quyền chủ sở hữu</span>
        </h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs text-slate-600">
          <div>
            <p className="font-semibold text-slate-900">Tài khoản Chủ sở hữu</p>
            <p className="font-mono mt-0.5">{OWNER_EMAIL}</p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Kết nối Firestore</p>
            <p className="mt-0.5">
              {connectionState === 'connected'
                ? 'Đã kết nối máy chủ'
                : connectionState === 'offline'
                  ? 'Ngoại tuyến'
                  : 'Đang kiểm tra'}
            </p>
          </div>
          <div>
            <p className="font-semibold text-slate-900">Project / Database</p>
            <p className="font-mono mt-0.5 truncate">
              {projectInfo.projectId} · {projectInfo.databaseId}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
