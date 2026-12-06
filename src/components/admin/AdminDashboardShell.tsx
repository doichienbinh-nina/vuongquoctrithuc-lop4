import React, { useMemo, useState } from 'react';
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
} from 'lucide-react';
import { useAuth } from '../../firebase/authContext';
import { MockExamTimerConfig } from '../../firebase/progressService';
import { SavedSession } from '../../types/curriculum';
import {
  appendActivityLog,
  buildEffectiveAdminData,
  loadAdminCmsState,
  saveAdminCmsState,
} from '../../admin/adminStore';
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

export const AdminDashboardShell: React.FC<AdminDashboardShellProps> = ({
  sessions,
  mockTimerConfig,
  onUpdateMockTimerConfig,
  onExitToStudentApp,
}) => {
  const { user, signOut } = useAuth();
  const [activeSection, setActiveSection] = useState<AdminSectionId>('overview');
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [focusedQuestionId, setFocusedQuestionId] = useState<string | null>(null);
  const [cms, setCms] = useState<AdminCmsState>(() => loadAdminCmsState());

  const actorEmail = user?.email ?? 'suongdinh1502@gmail.com';

  const effectiveData = useMemo(() => buildEffectiveAdminData(cms), [cms]);

  const handleUpdateCms = (
    updater: (prev: AdminCmsState) => AdminCmsState,
    logSection: string,
    logAction: string,
    logDetail: string,
  ) => {
    setCms((prev) => {
      const updated = updater(prev);
      const withLog: AdminCmsState = {
        ...updated,
        activityLogs: appendActivityLog(updated, actorEmail, logSection, logAction, logDetail),
      };
      saveAdminCmsState(withLog);
      return withLog;
    });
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
          <p className="text-[11px] text-slate-400 truncate">Vương Quốc Tri Thức</p>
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
        <main className="flex-1 p-4 sm:p-6 lg:p-8 max-w-[1400px] w-full mx-auto">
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
