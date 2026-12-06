import {
  ExamMeta,
  LessonMeta,
  Question,
  SubjectId,
  SubjectMeta,
  TopicMeta,
} from '../types/curriculum';

export type AdminSectionId =
  | 'overview'
  | 'subjects'
  | 'exams'
  | 'questions'
  | 'import_docs'
  | 'moderation'
  | 'lessons'
  | 'topics'
  | 'knowledge_map'
  | 'answers_solutions'
  | 'scoring'
  | 'media'
  | 'essay_grading'
  | 'quality_audit'
  | 'backup_restore'
  | 'activity_logs'
  | 'settings';

export type ModerationStatus = 'approved' | 'pending' | 'needs_revision';

export interface ModerationRecord {
  status: ModerationStatus;
  note?: string;
  updatedAtIso: string;
  reviewerEmail?: string;
}

export interface SubjectOverride {
  name?: string;
  islandName?: string;
  tagline?: string;
  description?: string;
  enabled?: boolean;
}

export interface ExamOverride {
  title?: string;
  durationMinutes?: number;
  published?: boolean;
}

export interface TopicOverride {
  title?: string;
  description?: string;
  order?: number;
  published?: boolean;
}

export interface LessonOverride {
  title?: string;
  summary?: string;
  topicId?: string;
  order?: number;
  published?: boolean;
}

export interface EssayManualGrade {
  sessionId: string;
  questionId: string;
  earnedPoints: number;
  maxPoints: number;
  teacherFeedback: string;
  gradedAtIso: string;
  graderEmail?: string;
}

export interface AdminActivityLog {
  id: string;
  timestampIso: string;
  actorEmail: string;
  section: string;
  action: string;
  detail: string;
}

export interface AdminSystemSettings {
  appDisplayName: string;
  defaultShuffleOptions: boolean;
  defaultSoundEnabled: boolean;
  allowGuestPractice: boolean;
  mockExamLowTimePercent: number;
  announcementBanner: string;
}

export interface AdminCmsState {
  version: number;
  subjectOverrides: Partial<Record<SubjectId, SubjectOverride>>;
  customSubjects?: SubjectMeta[];
  deletedSubjectIds?: string[];
  examOverrides: Record<string, ExamOverride>;
  customExams: ExamMeta[];
  deletedExamIds?: string[];
  topicOverrides: Record<string, TopicOverride>;
  customTopics: TopicMeta[];
  deletedTopicIds?: string[];
  lessonOverrides: Record<string, LessonOverride>;
  customLessons: LessonMeta[];
  deletedLessonIds?: string[];
  questionOverrides: Record<string, Partial<Question> & { published?: boolean }>;
  customQuestions: Question[];
  deletedQuestionIds: string[];
  moderationMap: Record<string, ModerationRecord>;
  essayGrades: Record<string, EssayManualGrade>;
  activityLogs: AdminActivityLog[];
  systemSettings: AdminSystemSettings;
}

export type AdminQuestionItem = Question & { published: boolean };

export interface AdminEffectiveData {
  subjects: (SubjectMeta & { enabled: boolean })[];
  exams: (ExamMeta & { published: boolean })[];
  topics: (TopicMeta & { published: boolean })[];
  lessons: (LessonMeta & { published: boolean })[];
  questions: AdminQuestionItem[];
  moderationMap: Record<string, ModerationRecord>;
}

export interface AuditIssue {
  id: string;
  severity: 'error' | 'warning';
  category: string;
  targetId: string;
  subjectId?: SubjectId;
  message: string;
  questionId?: string;
}
