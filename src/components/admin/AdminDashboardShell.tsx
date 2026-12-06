import React, { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard,
  BookOpen,
  FileStack,
  Database,
  Upload,
  ShieldCheck,
  GraduationCap,
  FolderTree,
  Network,
  CheckSquare,
  Scale,
  Image as ImageIcon,
  PenTool,
  ClipboardCheck,
  HardDrive,
  History,
  Settings,
  Search,
  Menu,
  X,
  ArrowLeft,
  LogOut,
  Cloud,
  AlertCircle,
} from 'lucide-react';
import { useAuth } from '../../firebase/authContext';
import { useSharedCurriculum } from '../../firebase/sharedCurriculumContext';
import { MockExamTimerConfig } from '../../firebase/progressService';
import {
  AdminCloudCollections,
  gradeStudentEssayAnswerInCloud,
  saveAppSettingsToCloud,
  subscribeAdminCollections,
  syncHiddenBaselineIdsInCloud,
  upsertExamSetDoc,
  upsertLessonDoc,
  upsertQuestionDoc,
  upsertReviewQueueDoc,
  upsertSubjectDoc,
  upsertTopicDoc,
  writeAdminLogDoc,
} from '../../firebase/sharedDbService';
import { HiddenBaselineIds } from '../../firebase/sharedDbTypes';
import { Question, SavedSession, SubjectId } from '../../types/curriculum';
import { buildEffectiveAdminDataFromCloud } from '../../admin/adminStore';
import { AdminCmsState, AdminSectionId } from '../../admin/adminTypes';
import {
  AdminExamsSection,
  AdminImportDocsSection,
  AdminModerationSection,
  AdminOverviewSection,
  AdminQuestionsSection,
  AdminSubjectsSection,
} from './AdminCoreSections';
import {
  AdminAnswersSolutionsSection,
  AdminEssayGradingSection,
  AdminKnowledgeMapSection,
  AdminLessonsSection,
  AdminMediaSection,
  AdminScoringSection,
  AdminTopicsSection,
} from './AdminCurriculumSections';
import {
  AdminActivityLogsSection,
  AdminBackupRestoreSection,
  AdminQualityAuditSection,
  AdminSettingsSection,
} from './AdminSystemSections';

interface AdminDashboardShellProps {
  sessions: SavedSession[];
  mockTimerConfig: MockExamTimerConfig;
  onUpdateMockTimerConfig: (next: MockExamTimerConfig) => void;
  onExitToStudentApp: () => void;
}

interface NavGroup {
  groupTitle: string;
  items: {
    id: AdminSectionId;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
  }[];
}

const ADMIN_NAV_GROUPS: NavGroup[] = [
  {
    groupTitle: 'Điều hành & Ngân hàng',
    items: [
      { id: 'overview', label: 'Tổng quan', icon: LayoutDashboard },
      { id: 'subjects', label: 'Quản lý môn học', icon: BookOpen },
      { id: 'exams', label: 'Quản lý bộ đề', icon: FileStack },
      { id: 'questions', label: 'Ngân hàng câu hỏi', icon: Database },
      { id: 'import_docs', label: 'Nhập tài liệu', icon: Upload },
      { id: 'moderation', label: 'Kiểm duyệt nội dung', icon: ShieldCheck },
    ],
  },
  {
    groupTitle: 'Chương trình & Tri thức',
    items: [
      { id: 'lessons', label: 'Quản lý bài học', icon: GraduationCap },
      { id: 'topics', label: 'Quản lý chuyên đề', icon: FolderTree },
      { id: 'knowledge_map', label: 'Bản đồ kiến thức', icon: Network },
    ],
  },
  {
    groupTitle: 'Học thuật & Chấm bài',
    items: [
      { id: 'answers_solutions', label: 'Quản lý đáp án và lời giải', icon: CheckSquare },
      { id: 'scoring', label: 'Quản lý thang điểm', icon: Scale },
      { id: 'media', label: 'Quản lý hình ảnh', icon: ImageIcon },
      { id: 'essay_grading', label: 'Chấm bài tự luận', icon: PenTool },
    ],
  },
  {
    groupTitle: 'Chất lượng & Hệ thống',
    items: [
      { id: 'quality_audit', label: 'Kiểm định ngân hàng câu hỏi', icon: ClipboardCheck },
      { id: 'backup_restore', label: 'Sao lưu và khôi phục', icon: HardDrive },
      { id: 'activity_logs', label: 'Nhật ký hoạt động', icon: History },
      { id: 'settings', label: 'Cài đặt hệ thống', icon: Settings },
    ],
  },
];

const ALL_NAV_ITEMS = ADMIN_NAV_GROUPS.flatMap((g) => g.items);

const EMPTY_ADMIN_CLOUD: AdminCloudCollections = {
  allExamSets: [],
  allQuestions: [],
  allTopics: [],
  allLessons: [],
  allSubjects: [],
  allChapters: [],
  allKnowledgeUnits: [],
  allMediaAssets: [],
  reviewQueue: [],
  importJobs: [],
  sourceDocuments: [],
  adminLogs: [],
  backups: [],
  studentAttempts: [],
  studentAnswers: [],
};

export const AdminDashboardShell: React.FC<AdminDashboardShellProps> = ({
  sessions,
  mockTimerConfig,
  onUpdateMockTimerConfig,
  onExitToStudentApp,
}) => {
  const { user, isOwner, signOut } = useAuth();
  const { appSettings } = useSharedCurriculum();
  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(null);
  const [adminCloud, setAdminCloud] = useState<AdminCloudCollections>(EMPTY_ADMIN_CLOUD);
  const [cloudWriteState, setCloudWriteState] = useState<'idle' | 'saving' | 'error'>('idle');
  const [cloudWriteMessage, setCloudWriteMessage] = useState<string | null>(null);

  const actorEmail = user?.email ?? 'suongdinh1502@gmail.com';

  // Live subscribe to ALL shared Cloud Firestore admin collections (no LocalStorage primary DB)
  useEffect(() => {
    if (!user || !user.emailVerified || !isOwner) return;
    const unsub = subscribeAdminCollections((partial) => {
      setAdminCloud((prev) => ({ ...prev, ...partial }));
    });
    return unsub;
  }, [isOwner, user]);

  const { cms, data: effectiveData } = useMemo(
    () => buildEffectiveAdminDataFromCloud(adminCloud, appSettings),
    [adminCloud, appSettings],
  );

  /**
   * Persists every CMS edit (Add / Edit / Hide-Show / Delete) directly to Cloud Firestore
   * across the 22 shared collections, syncs hiddenBaselineIds for cross-device consistency,
   * and writes an audit entry to /adminLogs.
   */
  const handleUpdateCms = (
    updater: (prev: AdminCmsState) => AdminCmsState,
    logSection: string,
    logAction: string,
    logDetail: string,
  ) => {
    const nextCms = updater(cms);

    void (async () => {
      setCloudWriteState('saving');
      setCloudWriteMessage(null);
      try {
        const tasks: Promise<unknown>[] = [];
        const hiddenSyncOps: { kind: keyof HiddenBaselineIds; id: string; hidden: boolean }[] = [];

        // 1. Subjects: Add, Edit, Hide/Show, Delete
        const prevCustomSubjIds = new Set((cms.customSubjects ?? []).map((s) => s.id));
        for (const s of nextCms.customSubjects ?? []) {
          if (!prevCustomSubjIds.has(s.id)) {
            tasks.push(upsertSubjectDoc(s, 'published', effectiveData.subjects.length + 1));
            hiddenSyncOps.push({ kind: 'subjects', id: s.id, hidden: false });
          }
        }
        for (const [sId, ov] of Object.entries(nextCms.subjectOverrides)) {
          if (!ov) continue;
          const base = effectiveData.subjects.find((s) => s.id === sId);
          if (base) {
            const nextEnabled = ov.enabled ?? base.enabled;
            tasks.push(
              upsertSubjectDoc(
                {
                  ...base,
                  name: ov.name ?? base.name,
                  islandName: ov.islandName ?? base.islandName,
                  tagline: ov.tagline ?? base.tagline,
                  description: ov.description ?? base.description,
                },
                nextEnabled ? 'published' : 'draft',
              ),
            );
            hiddenSyncOps.push({ kind: 'subjects', id: sId, hidden: !nextEnabled });
          }
        }
        const prevDelSubj = new Set(cms.deletedSubjectIds ?? []);
        for (const delId of nextCms.deletedSubjectIds ?? []) {
          if (!prevDelSubj.has(delId)) {
            const base = effectiveData.subjects.find((s) => s.id === delId);
            if (base) {
              tasks.push(upsertSubjectDoc(base, 'archived'));
              hiddenSyncOps.push({ kind: 'subjects', id: delId, hidden: true });
            }
          }
        }

        // 2. ExamSets: Add, Edit, Hide/Show, Delete
        const prevExamIds = new Set(cms.customExams.map((e) => e.id));
        for (const ex of nextCms.customExams) {
          if (!prevExamIds.has(ex.id)) {
            tasks.push(upsertExamSetDoc(ex, 'published'));
            hiddenSyncOps.push({ kind: 'exams', id: ex.id, hidden: false });
          }
        }
        for (const [exId, ov] of Object.entries(nextCms.examOverrides)) {
          const base = effectiveData.exams.find((e) => e.id === exId);
          if (base) {
            const nextPublished = ov.published ?? base.published;
            const qIds = effectiveData.questions
              .filter((q) => q.examIds.includes(exId))
              .map((q) => q.id);
            tasks.push(
              upsertExamSetDoc(
                {
                  ...base,
                  title: ov.title ?? base.title,
                  durationMinutes: ov.durationMinutes ?? base.durationMinutes,
                },
                nextPublished ? 'published' : 'draft',
                qIds,
              ),
            );
            hiddenSyncOps.push({ kind: 'exams', id: exId, hidden: !nextPublished });
          }
        }
        const prevDelExam = new Set(cms.deletedExamIds ?? []);
        for (const delId of nextCms.deletedExamIds ?? []) {
          if (!prevDelExam.has(delId)) {
            const base = effectiveData.exams.find((e) => e.id === delId);
            if (base) {
              tasks.push(upsertExamSetDoc(base, 'archived'));
              hiddenSyncOps.push({ kind: 'exams', id: delId, hidden: true });
            }
          }
        }

        // 3. Topics: Add, Edit, Hide/Show, Delete
        const prevTopicIds = new Set(cms.customTopics.map((t) => t.id));
        for (const t of nextCms.customTopics) {
          if (!prevTopicIds.has(t.id)) {
            tasks.push(upsertTopicDoc(t, 'published'));
            hiddenSyncOps.push({ kind: 'topics', id: t.id, hidden: false });
          }
        }
        for (const [tId, ov] of Object.entries(nextCms.topicOverrides)) {
          const base = effectiveData.topics.find((t) => t.id === tId);
          if (base) {
            const nextPublished = ov.published ?? base.published;
            tasks.push(
              upsertTopicDoc(
                {
                  ...base,
                  title: ov.title ?? base.title,
                  description: ov.description ?? base.description,
                  order: ov.order ?? base.order,
                },
                nextPublished ? 'published' : 'draft',
              ),
            );
            hiddenSyncOps.push({ kind: 'topics', id: tId, hidden: !nextPublished });
          }
        }
        const prevDelTopic = new Set(cms.deletedTopicIds ?? []);
        for (const delId of nextCms.deletedTopicIds ?? []) {
          if (!prevDelTopic.has(delId)) {
            const base = effectiveData.topics.find((t) => t.id === delId);
            if (base) {
              tasks.push(upsertTopicDoc(base, 'archived'));
              hiddenSyncOps.push({ kind: 'topics', id: delId, hidden: true });
            }
          }
        }

        // 4. Lessons: Add, Edit, Hide/Show, Delete
        const prevLessonIds = new Set(cms.customLessons.map((l) => l.id));
        for (const l of nextCms.customLessons) {
          if (!prevLessonIds.has(l.id)) {
            tasks.push(upsertLessonDoc(l, 'published'));
            hiddenSyncOps.push({ kind: 'lessons', id: l.id, hidden: false });
          }
        }
        for (const [lId, ov] of Object.entries(nextCms.lessonOverrides)) {
          const base = effectiveData.lessons.find((l) => l.id === lId);
          if (base) {
            const nextPublished = ov.published ?? base.published;
            tasks.push(
              upsertLessonDoc(
                {
                  ...base,
                  title: ov.title ?? base.title,
                  summary: ov.summary ?? base.summary,
                  topicId: ov.topicId ?? base.topicId,
                  order: ov.order ?? base.order,
                },
                nextPublished ? 'published' : 'draft',
              ),
            );
            hiddenSyncOps.push({ kind: 'lessons', id: lId, hidden: !nextPublished });
          }
        }
        const prevDelLesson = new Set(cms.deletedLessonIds ?? []);
        for (const delId of nextCms.deletedLessonIds ?? []) {
          if (!prevDelLesson.has(delId)) {
            const base = effectiveData.lessons.find((l) => l.id === delId);
            if (base) {
              tasks.push(upsertLessonDoc(base, 'archived'));
              hiddenSyncOps.push({ kind: 'lessons', id: delId, hidden: true });
            }
          }
        }

        // 5. Questions: Add, Edit (including links & options), Hide/Show, Delete
        const prevQIds = new Set(cms.customQuestions.map((q) => q.id));
        for (const q of nextCms.customQuestions) {
          if (!prevQIds.has(q.id)) {
            tasks.push(
              upsertQuestionDoc(q, {
                status: 'published',
                recordVersion: true,
                changeNote: logDetail,
              }),
            );
            hiddenSyncOps.push({ kind: 'questions', id: q.id, hidden: false });
          }
        }
        for (const [qId, ov] of Object.entries(nextCms.questionOverrides)) {
          const base = effectiveData.questions.find((q) => q.id === qId);
          if (base) {
            const nextPublished = ov.published ?? base.published;
            const { published: _unusedPub, ...restOv } = ov;
            const { published: _basePub, ...baseQuestion } = base;
            const merged = {
              ...baseQuestion,
              ...restOv,
              hints: {
                ...baseQuestion.hints,
                ...(restOv.hints ?? {}),
              },
            } as Question;
            tasks.push(
              upsertQuestionDoc(merged, {
                status: nextPublished ? 'published' : 'draft',
                recordVersion: true,
                changeNote: `${logAction}: ${logDetail}`,
              }),
            );
            hiddenSyncOps.push({ kind: 'questions', id: qId, hidden: !nextPublished });
          }
        }
        const prevDeleted = new Set(cms.deletedQuestionIds);
        for (const delId of nextCms.deletedQuestionIds) {
          if (!prevDeleted.has(delId)) {
            const base = effectiveData.questions.find((q) => q.id === delId);
            if (base) {
              const { published: _basePub, ...baseQuestion } = base;
              tasks.push(
                upsertQuestionDoc(baseQuestion as Question, {
                  status: 'archived',
                  recordVersion: false,
                }),
              );
              hiddenSyncOps.push({ kind: 'questions', id: delId, hidden: true });
            }
          }
        }

        // 6. Moderation queue updates -> /reviewQueue/{questionId}
        for (const [qId, rec] of Object.entries(nextCms.moderationMap)) {
          const prevRec = cms.moderationMap[qId];
          if (
            !prevRec ||
            prevRec.status !== rec.status ||
            prevRec.note !== rec.note
          ) {
            const q =
              effectiveData.questions.find((item) => item.id === qId) ??
              nextCms.customQuestions.find((item) => item.id === qId);
            tasks.push(
              upsertReviewQueueDoc({
                questionId: qId,
                subjectId: (q?.subjectId ?? 'toan') as SubjectId,
                status: rec.status,
                note: rec.note,
                reviewerEmail: rec.reviewerEmail ?? actorEmail,
              }),
            );
          }
        }

        // 7. Manual essay grading -> /studentAnswers/{id}
        for (const [key, grade] of Object.entries(nextCms.essayGrades)) {
          const prevGrade = cms.essayGrades[key];
          if (
            !prevGrade ||
            prevGrade.earnedPoints !== grade.earnedPoints ||
            prevGrade.teacherFeedback !== grade.teacherFeedback
          ) {
            const q = effectiveData.questions.find((item) => item.id === grade.questionId);
            const cloudAns = adminCloud.studentAnswers.find(
              (a) => a.attemptId === grade.sessionId && a.questionId === grade.questionId,
            );
            const localSess = sessions.find((s) => s.sessionId === grade.sessionId);
            const localAns = localSess?.answers[grade.questionId];
            const ansText =
              (typeof cloudAns?.answerPayload?.text === 'string' && cloudAns.answerPayload.text) ||
              (localAns && 'text' in localAns ? String(localAns.text) : '') ||
              'Bài làm tự luận';
            tasks.push(
              gradeStudentEssayAnswerInCloud({
                answerId: cloudAns?.id ?? `${grade.sessionId}_${grade.questionId}`,
                attemptId: grade.sessionId,
                userId: cloudAns?.userId ?? user?.uid ?? 'student_local',
                questionId: grade.questionId,
                subjectId: (q?.subjectId ?? cloudAns?.subjectId ?? 'toan') as SubjectId,
                answerText: ansText,
                earnedPoints: grade.earnedPoints,
                maxPoints: grade.maxPoints,
                teacherFeedback: grade.teacherFeedback,
              }),
            );
          }
        }

        // 8. System settings -> /appSettings/global
        if (
          JSON.stringify(nextCms.systemSettings) !== JSON.stringify(cms.systemSettings)
        ) {
          tasks.push(
            saveAppSettingsToCloud({
              ...nextCms.systemSettings,
              mockExamTimers: mockTimerConfig,
            }),
          );
        }

        // 9. Sync hiddenBaselineIds so hidden/deleted baseline items disappear on all devices immediately
        if (hiddenSyncOps.length > 0) {
          tasks.push(syncHiddenBaselineIdsInCloud(hiddenSyncOps));
        }

        // 10. Always append audit record to /adminLogs
        tasks.push(
          writeAdminLogDoc({
            section: logSection,
            action: logAction,
            detail: logDetail,
          }),
        );

        await Promise.all(tasks);
        setCloudWriteState('idle');
      } catch (err) {
        console.error('Cloud Firestore admin write failed:', err);
        setCloudWriteState('error');
        setCloudWriteMessage(
          'Không thể lưu thay đổi lên Cloud Firestore. Vui lòng kiểm tra kết nối và quyền tài khoản Chủ sở hữu.',
        );
      }
    })();
  };

  const handleSelectSection = (section: AdminSectionId, questionId?: string) => {
    setActiveSection(section);
    setSidebarOpen(false);
    if (questionId) {
      setFocusedQuestionId(questionId);
    }
  };

  const activeNavMeta =
    ALL_NAV_ITEMS.find((i) => i.id === activeSection) ?? ALL_NAV_ITEMS[0];

  const commonProps = {
    cms,
    data: effectiveData,
    adminCloud,
    sessions,
    mockTimerConfig,
    globalSearch,
    actorEmail,
    focusedQuestionId,
    onClearFocusedQuestion: () => setFocusedQuestionId(null),
    onSelectSection: handleSelectSection,
    onUpdateCms: handleUpdateCms,
    onUpdateMockTimerConfig,
  };

  const renderSidebarContent = () => (
    <div className="flex flex-col h-full bg-slate-950 text-slate-200">
      {/* Sidebar Brand Header */}
      <div className="h-16 px-5 border-b border-slate-800 flex items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <p className="font-display text-base font-bold text-white truncate">
            Quản trị Nội dung
          </p>
          <p className="text-[11px] text-slate-400 truncate">
            Cloud Firestore · Vương Quốc Tri Thức
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          aria-label="Đóng thanh bên"
          className="lg:hidden p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* 17 Grouped Navigation Items */}
      <nav
        aria-label="Menu quản trị"
        className="flex-1 overflow-y-auto px-3 py-4 space-y-5"
      >
        {ADMIN_NAV_GROUPS.map((group) => (
          <div key={group.groupTitle} className="space-y-1">
            <p className="px-3 text-[11px] font-semibold text-slate-400 tracking-wide">
              {group.groupTitle}
            </p>
            {group.items.map((item) => {
              const Icon = item.icon;
              const isActive = activeSection === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleSelectSection(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm font-medium transition-colors text-left cursor-pointer ${
                    isActive
                      ? 'bg-sky-600 text-white font-semibold'
                      : 'text-slate-300 hover:bg-slate-900 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Sidebar Bottom Account Footer */}
      <div className="p-4 border-t border-slate-800 space-y-2.5 shrink-0">
        <div className="text-xs">
          <p className="font-semibold text-white truncate">
            {user?.displayName || 'Chủ sở hữu'}
          </p>
          <p className="text-slate-400 truncate font-mono text-[11px]">{actorEmail}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onExitToStudentApp}
            className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-lg bg-slate-900 hover:bg-slate-800 text-slate-200 text-xs font-semibold cursor-pointer"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Trang học sinh</span>
          </button>
          <button
            type="button"
            onClick={() => void signOut()}
            title="Đăng xuất"
            className="inline-flex items-center justify-center px-2.5 py-2 rounded-lg bg-slate-900 hover:bg-rose-950 text-slate-300 hover:text-rose-200 text-xs cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F8FAFC] text-slate-900 flex">
      {/* Desktop Fixed Left Sidebar (264px) */}
      <aside className="hidden lg:block w-[264px] shrink-0 border-r border-slate-200 sticky top-0 h-screen">
        {renderSidebarContent()}
      </aside>

      {/* Mobile / Tablet Slide-Over Sidebar Drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[272px] max-w-[85vw] h-full shadow-xl">
            {renderSidebarContent()}
          </div>
          <button
            type="button"
            aria-label="Đóng menu"
            onClick={() => setSidebarOpen(false)}
            className="flex-1 bg-slate-950/50 cursor-pointer"
          />
        </div>
      )}

      {/* Main Content Workspace */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Clean Modern Dashboard Top Bar */}
        <header className="sticky top-0 z-30 h-16 bg-white border-b border-slate-200 px-4 sm:px-6 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              aria-label="Mở menu quản trị"
              className="lg:hidden inline-flex items-center justify-center w-10 h-10 rounded-lg border border-slate-300 text-slate-700 hover:bg-slate-50 cursor-pointer shrink-0"
            >
              <Menu className="w-5 h-5" />
            </button>

            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs text-slate-500">
                <span>Quản trị</span>
                <span>/</span>
                <span className="font-semibold text-slate-900 truncate">
                  {activeNavMeta.label}
                </span>
              </div>
              <h1 className="font-display text-lg font-bold text-slate-950 truncate leading-tight">
                {activeNavMeta.label}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {cloudWriteState === 'saving' && (
              <span className="hidden md:inline-flex items-center gap-1.5 text-xs font-semibold text-sky-700">
                <Cloud className="w-4 h-4 animate-pulse" />
                <span>Đang lưu Cloud Firestore...</span>
              </span>
            )}

            {/* Global Quick Search */}
            <div className="relative hidden sm:block w-56 md:w-72">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && globalSearch.trim() && activeSection === 'overview') {
                    setActiveSection('questions');
                  }
                }}
                placeholder="Tìm nhanh câu hỏi, đề, bài học..."
                className="w-full pl-9 pr-3 py-1.5 rounded-lg border border-slate-300 bg-slate-50 focus:bg-white focus:border-sky-600 focus:outline-none text-sm"
              />
            </div>

            <button
              type="button"
              onClick={onExitToStudentApp}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 bg-white hover:bg-slate-50 text-xs sm:text-sm font-semibold text-slate-800 whitespace-nowrap cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span className="hidden md:inline">Về giao diện học sinh</span>
              <span className="md:hidden">Học sinh</span>
            </button>
          </div>
        </header>

        {/* Active Section Viewport */}
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto space-y-4">
          {cloudWriteState === 'error' && cloudWriteMessage && (
            <div
              role="alert"
              className="rounded-xl bg-rose-50 border border-rose-200 px-4 py-3 text-sm text-rose-900 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
                <span className="font-semibold">{cloudWriteMessage}</span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setCloudWriteState('idle');
                  setCloudWriteMessage(null);
                }}
                className="text-xs font-semibold text-rose-700 hover:underline cursor-pointer shrink-0"
              >
                Đóng
              </button>
            </div>
          )}

          {activeSection === 'overview' && <AdminOverviewSection {...commonProps} />}
          {activeSection === 'subjects' && <AdminSubjectsSection {...commonProps} />}
          {activeSection === 'exams' && <AdminExamsSection {...commonProps} />}
          {activeSection === 'questions' && <AdminQuestionsSection {...commonProps} />}
          {activeSection === 'import_docs' && <AdminImportDocsSection {...commonProps} />}
          {activeSection === 'moderation' && <AdminModerationSection {...commonProps} />}
          {activeSection === 'lessons' && <AdminLessonsSection {...commonProps} />}
          {activeSection === 'topics' && <AdminTopicsSection {...commonProps} />}
          {activeSection === 'knowledge_map' && <AdminKnowledgeMapSection {...commonProps} />}
          {activeSection === 'answers_solutions' && (
            <AdminAnswersSolutionsSection {...commonProps} />
          )}
          {activeSection === 'scoring' && <AdminScoringSection {...commonProps} />}
          {activeSection === 'media' && <AdminMediaSection {...commonProps} />}
          {activeSection === 'essay_grading' && <AdminEssayGradingSection {...commonProps} />}
          {activeSection === 'quality_audit' && <AdminQualityAuditSection {...commonProps} />}
          {activeSection === 'backup_restore' && <AdminBackupRestoreSection {...commonProps} />}
          {activeSection === 'activity_logs' && <AdminActivityLogsSection {...commonProps} />}
          {activeSection === 'settings' && <AdminSettingsSection {...commonProps} />}
        </main>
      </div>
    </div>
  );
};
