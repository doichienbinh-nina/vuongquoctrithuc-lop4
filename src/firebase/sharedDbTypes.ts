import {
  BaseQuestion,
  HintSteps,
  PracticeMode,
  QuestionType,
  StudyMode,
  SubjectId,
} from '../types/curriculum';

export type DifficultyLevel = BaseQuestion['difficulty'];
export type QuestionHints = HintSteps;

export const SHARED_COLLECTIONS = {
  users: 'users',
  subjects: 'subjects',
  chapters: 'chapters',
  lessons: 'lessons',
  topics: 'topics',
  knowledgeUnits: 'knowledgeUnits',
  examSets: 'examSets',
  questions: 'questions',
  questionVersions: 'questionVersions',
  answerKeys: 'answerKeys',
  scoringRubrics: 'scoringRubrics',
  sourceDocuments: 'sourceDocuments',
  mediaAssets: 'mediaAssets',
  importJobs: 'importJobs',
  reviewQueue: 'reviewQueue',
  studentAttempts: 'studentAttempts',
  studentAnswers: 'studentAnswers',
  studentProgress: 'studentProgress',
  achievements: 'achievements',
  adminLogs: 'adminLogs',
  backups: 'backups',
  appSettings: 'appSettings',
} as const;

export type SharedCollectionName =
  (typeof SHARED_COLLECTIONS)[keyof typeof SHARED_COLLECTIONS];

export type ContentStatus = 'draft' | 'published' | 'archived';

export interface BaseSharedRecord {
  id: string;
  status: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface SubjectRecord extends BaseSharedRecord {
  id: SubjectId;
  name: string;
  islandName: string;
  tagline?: string;
  description?: string;
  imageUrl?: string;
  order: number;
  status: ContentStatus;
}

export interface ChapterRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  title: string;
  description?: string;
  order: number;
  status: ContentStatus;
}

export interface TopicRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  chapterId?: string;
  title: string;
  description?: string;
  order: number;
  status: ContentStatus;
}

export interface LessonRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  topicId: string;
  chapterId?: string;
  title: string;
  summary?: string;
  estimatedMinutes: number;
  order: number;
  status: ContentStatus;
}

export interface KnowledgeUnitRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  topicId: string;
  lessonId: string;
  title: string;
  description?: string;
  order: number;
  status: ContentStatus;
}

export interface ExamSetRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  code: string;
  title: string;
  description?: string;
  durationMinutes: number;
  difficulty: 'co_ban' | 'nang_cao';
  questionIds?: string[];
  order?: number;
  status: ContentStatus;
}

export interface QuestionRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  topicId: string;
  lessonId: string;
  knowledgeUnitId?: string;
  examSetIds: string[];
  mediaAssetId?: string;
  activeVersionId?: string;
  type: QuestionType;
  difficulty: DifficultyLevel;
  points: number;
  prompt: string;
  hints: QuestionHints;
  payload: Record<string, unknown>;
  status: ContentStatus;
}

export interface QuestionVersionRecord extends BaseSharedRecord {
  questionId: string;
  versionNumber: number;
  prompt: string;
  points: number;
  hints: QuestionHints;
  payload: Record<string, unknown>;
  editedBy: string;
  changeNote?: string;
  status: 'active' | 'superseded' | 'archived';
}

export interface AnswerKeyRecord extends BaseSharedRecord {
  questionId: string;
  subjectId: SubjectId;
  answerSummary: string;
  explanation?: string;
  hints?: QuestionHints;
  status: ContentStatus;
}

export interface ScoringRubricRecord extends BaseSharedRecord {
  questionId: string;
  subjectId: SubjectId;
  maxPoints: number;
  rubricGuide: string;
  criteria?: string[];
  status: ContentStatus;
}

export interface SourceDocumentRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  fileName: string;
  mimeType?: string;
  fileSizeBytes?: number;
  storagePath?: string;
  downloadUrl?: string;
  uploadedBy: string;
  status: 'uploaded' | 'processed' | 'archived';
}

export interface MediaAssetRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  questionId?: string;
  title: string;
  altText?: string;
  url: string;
  storagePath?: string;
  mimeType?: string;
  status: ContentStatus;
}

export interface ImportJobRecord extends BaseSharedRecord {
  subjectId: SubjectId;
  sourceDocumentId?: string;
  targetExamSetId?: string;
  createdBy: string;
  importedCount: number;
  createdQuestionIds: string[];
  summary?: string;
  status: 'pending' | 'completed' | 'failed';
}

export interface ReviewQueueRecord extends BaseSharedRecord {
  questionId: string;
  subjectId: SubjectId;
  status: 'pending' | 'approved' | 'needs_revision';
  note?: string;
  reviewerEmail?: string;
}

export interface StudentAttemptRecord extends BaseSharedRecord {
  userId: string;
  studentName?: string;
  mode: PracticeMode;
  studyMode: StudyMode;
  subjectId: SubjectId;
  targetId: string;
  targetTitle: string;
  questionIds: string[];
  wrongQuestionIds: string[];
  score: number;
  maxScore: number;
  accuracyPercent: number;
  elapsedSeconds: number;
  status: 'in_progress' | 'completed';
}

export interface StudentAnswerRecord extends BaseSharedRecord {
  attemptId: string;
  userId: string;
  questionId: string;
  subjectId: SubjectId;
  answerPayload: Record<string, unknown>;
  autoScore: number;
  maxPoints: number;
  teacherEarnedPoints?: number;
  teacherFeedback?: string;
  gradedBy?: string;
  status: 'submitted' | 'auto_graded' | 'teacher_graded';
}

export interface StudentProgressRecord extends BaseSharedRecord {
  userId: string;
  subjectId: SubjectId;
  completedTargetIds: string[];
  bestPercent: number;
  totalAttempts: number;
  status: 'active' | 'archived';
}

export interface AchievementRecord extends BaseSharedRecord {
  userId: string;
  subjectId?: SubjectId;
  code: string;
  title: string;
  description?: string;
  status: 'unlocked' | 'revoked';
}

export interface AdminLogRecord extends BaseSharedRecord {
  actorUid: string;
  actorEmail: string;
  section: string;
  action: string;
  targetCollection?: string;
  targetId?: string;
  detail: string;
  status: 'recorded' | 'archived';
}

export interface BackupRecord extends BaseSharedRecord {
  createdBy: string;
  label: string;
  totalQuestions: number;
  totalExamSets: number;
  totalTopics: number;
  totalLessons: number;
  status: 'completed' | 'restored' | 'archived';
}

export interface HiddenBaselineIds {
  subjects?: string[];
  exams?: string[];
  topics?: string[];
  lessons?: string[];
  questions?: string[];
}

export interface AppSettingsRecord extends BaseSharedRecord {
  appDisplayName: string;
  defaultShuffleOptions: boolean;
  defaultSoundEnabled: boolean;
  allowGuestPractice: boolean;
  mockExamLowTimePercent: number;
  mockExamTimers: Partial<Record<SubjectId, number>>;
  announcementBanner?: string;
  hiddenBaselineIds?: HiddenBaselineIds;
  status: 'published' | 'draft';
}
