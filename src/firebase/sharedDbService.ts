import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  Unsubscribe,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from './config';
import {
  AchievementRecord,
  AdminLogRecord,
  AnswerKeyRecord,
  AppSettingsRecord,
  BackupRecord,
  ChapterRecord,
  ContentStatus,
  ExamSetRecord,
  HiddenBaselineIds,
  ImportJobRecord,
  KnowledgeUnitRecord,
  LessonRecord,
  MediaAssetRecord,
  QuestionRecord,
  ReviewQueueRecord,
  ScoringRubricRecord,
  SHARED_COLLECTIONS,
  SourceDocumentRecord,
  StudentAnswerRecord,
  StudentAttemptRecord,
  StudentProgressRecord,
  SubjectRecord,
  TopicRecord,
} from './sharedDbTypes';
import {
  ExamMeta,
  LessonMeta,
  Question,
  QuestionGradeResult,
  SavedSession,
  SubjectId,
  SubjectMeta,
  TopicMeta,
  UserAnswer,
} from '../types/curriculum';
import { EXAMS, LESSONS, TOPICS } from '../data/curriculumMeta';
import { ALL_QUESTIONS } from '../data/questionBank';
import { SUBJECTS } from '../data/subjects';

export function sanitizeDocId(raw: string, maxLen = 120): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, maxLen);
  return cleaned.length > 0 ? cleaned : `id_${Date.now()}`;
}

export function timestampToIso(val: unknown): string {
  if (val instanceof Timestamp) {
    return val.toDate().toISOString();
  }
  if (val && typeof val === 'object' && 'toDate' in val && typeof (val as { toDate: () => Date }).toDate === 'function') {
    return (val as { toDate: () => Date }).toDate().toISOString();
  }
  if (typeof val === 'string' && val.length > 0) return val;
  return new Date().toISOString();
}

/**
 * Strip undefined values recursively so Firestore native Maps never fail serialization.
 */
function stripUndefined<T>(input: T): T {
  if (Array.isArray(input)) {
    return input.map((item) => stripUndefined(item)) as unknown as T;
  }
  if (input && typeof input === 'object' && !(input instanceof Date)) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(input as Record<string, unknown>)) {
      if (v !== undefined) {
        out[k] = stripUndefined(v);
      }
    }
    return out as T;
  }
  return input;
}

/**
 * Convert an app Question into a Firestore QuestionRecord's native payload map
 * (strictly native Firestore Maps/Lists — zero JSON.stringify).
 */
export function extractQuestionPayload(q: Question): Record<string, unknown> {
  const baseKeys = new Set([
    'id',
    'subjectId',
    'topicId',
    'lessonId',
    'examIds',
    'type',
    'difficulty',
    'points',
    'prompt',
    'hints',
  ]);
  const payload: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(q)) {
    if (!baseKeys.has(key) && value !== undefined) {
      payload[key] = stripUndefined(value);
    }
  }
  return payload;
}

/**
 * Hydrate a Firestore QuestionRecord back into a strongly-typed Question.
 */
export function questionRecordToQuestion(rec: QuestionRecord): Question {
  const base = {
    id: rec.id,
    subjectId: rec.subjectId,
    topicId: rec.topicId,
    lessonId: rec.lessonId,
    examIds: Array.isArray(rec.examSetIds) ? rec.examSetIds : [],
    type: rec.type,
    difficulty: rec.difficulty,
    points: rec.points,
    prompt: rec.prompt,
    hints: {
      step1: String(rec.hints?.step1 ?? ''),
      step2: String(rec.hints?.step2 ?? ''),
      step3: String(rec.hints?.step3 ?? ''),
    },
  };
  return {
    ...rec.payload,
    ...base,
  } as Question;
}

export function buildAnswerSummaryFromQuestion(q: Question): string {
  switch (q.type) {
    case 'multiple_choice': {
      const opt = q.options.find((o) => o.id === q.correctOptionId);
      return opt ? `${opt.id.toUpperCase()}. ${opt.text}` : q.correctOptionId;
    }
    case 'multi_part_choice':
      return q.statements.map((s) => `${s.label}: ${s.isTrue ? 'Đ' : 'S'}`).join(' | ');
    case 'vertical_math':
      return `${q.operandA} ${q.operator} ${q.operandB} = ${q.finalResult.displayAnswer}`;
    case 'convenient_calc':
      return q.steps.map((s) => s.displayAnswer).join(' -> ');
    case 'drag_drop':
      return q.zones.map((z) => `${z.label}: ${z.acceptedItemIds.join(', ')}`).join(' | ');
    case 'word_problem':
      return `${q.displayFinalAnswer} ${q.finalAnswerUnit}`.trim();
    case 'essay':
      return q.modelAnswer.slice(0, 1500);
  }
}

export function buildRubricGuideFromQuestion(q: Question): string {
  if ('rubricGuide' in q && typeof q.rubricGuide === 'string' && q.rubricGuide.trim()) {
    return q.rubricGuide.slice(0, 2000);
  }
  return `Hoàn thành chính xác yêu cầu câu hỏi đạt tối đa ${q.points} điểm.`;
}

// ============================================================================
// LIVE SUBSCRIPTIONS FOR PUBLISHED SHARED CONTENT (Works on ANY device / guest)
// ============================================================================
export interface PublishedCloudSnapshot {
  subjects: SubjectRecord[];
  chapters: ChapterRecord[];
  topics: TopicRecord[];
  lessons: LessonRecord[];
  knowledgeUnits: KnowledgeUnitRecord[];
  examSets: ExamSetRecord[];
  questions: QuestionRecord[];
  answerKeys: AnswerKeyRecord[];
  scoringRubrics: ScoringRubricRecord[];
  mediaAssets: MediaAssetRecord[];
  appSettings: AppSettingsRecord | null;
}

export function subscribePublishedCurriculum(
  onUpdate: (partial: Partial<PublishedCloudSnapshot>) => void,
  onLoaded?: () => void,
): Unsubscribe {
  const unsubs: Unsubscribe[] = [];
  let pendingInitial = 7;
  const markInitial = () => {
    pendingInitial -= 1;
    if (pendingInitial <= 0 && onLoaded) {
      onLoaded();
    }
  };

  const listenPublished = <T extends { id: string }>(
    colName: string,
    maxDocs: number,
    mapper: (id: string, data: Record<string, unknown>) => T,
    apply: (items: T[]) => void,
    countTowardsReady = false,
  ) => {
    let seenFirst = false;
    const q = query(
      collection(db, colName),
      where('status', '==', 'published'),
      limit(maxDocs),
    );
    const unsub = onSnapshot(
      q,
      (snap) => {
        const list = snap.docs.map((d) => mapper(d.id, d.data() as Record<string, unknown>));
        apply(list);
        if (countTowardsReady && !seenFirst) {
          seenFirst = true;
          markInitial();
        }
      },
      (err) => {
        console.warn(`Published subscription warning (${colName}):`, err.message);
        if (countTowardsReady && !seenFirst) {
          seenFirst = true;
          markInitial();
        }
      },
    );
    unsubs.push(unsub);
  };

  listenPublished<SubjectRecord>(
    SHARED_COLLECTIONS.subjects,
    20,
    (id, d) => ({
      id: (d.id || id) as SubjectId,
      name: String(d.name || ''),
      islandName: String(d.islandName || ''),
      tagline: typeof d.tagline === 'string' ? d.tagline : undefined,
      description: typeof d.description === 'string' ? d.description : undefined,
      imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : undefined,
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (subjects) => onUpdate({ subjects }),
    true,
  );

  listenPublished<ChapterRecord>(
    SHARED_COLLECTIONS.chapters,
    100,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      title: String(d.title || ''),
      description: typeof d.description === 'string' ? d.description : undefined,
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (chapters) => onUpdate({ chapters }),
  );

  listenPublished<TopicRecord>(
    SHARED_COLLECTIONS.topics,
    150,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      chapterId: typeof d.chapterId === 'string' ? d.chapterId : undefined,
      title: String(d.title || ''),
      description: typeof d.description === 'string' ? d.description : '',
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (topics) => onUpdate({ topics }),
    true,
  );

  listenPublished<LessonRecord>(
    SHARED_COLLECTIONS.lessons,
    300,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      topicId: String(d.topicId || ''),
      chapterId: typeof d.chapterId === 'string' ? d.chapterId : undefined,
      title: String(d.title || ''),
      summary: typeof d.summary === 'string' ? d.summary : '',
      estimatedMinutes: Number(d.estimatedMinutes ?? 15),
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (lessons) => onUpdate({ lessons }),
    true,
  );

  listenPublished<KnowledgeUnitRecord>(
    SHARED_COLLECTIONS.knowledgeUnits,
    300,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      topicId: String(d.topicId || ''),
      lessonId: String(d.lessonId || ''),
      title: String(d.title || ''),
      description: typeof d.description === 'string' ? d.description : undefined,
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (knowledgeUnits) => onUpdate({ knowledgeUnits }),
  );

  listenPublished<ExamSetRecord>(
    SHARED_COLLECTIONS.examSets,
    250,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      code: String(d.code || id),
      title: String(d.title || ''),
      description: typeof d.description === 'string' ? d.description : '',
      durationMinutes: Number(d.durationMinutes ?? 40),
      difficulty: (d.difficulty as 'co_ban' | 'nang_cao') || 'co_ban',
      questionIds: Array.isArray(d.questionIds) ? (d.questionIds as string[]) : undefined,
      order: typeof d.order === 'number' ? d.order : undefined,
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (examSets) => onUpdate({ examSets }),
    true,
  );

  listenPublished<QuestionRecord>(
    SHARED_COLLECTIONS.questions,
    1200,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      topicId: String(d.topicId || ''),
      lessonId: String(d.lessonId || ''),
      knowledgeUnitId: typeof d.knowledgeUnitId === 'string' ? d.knowledgeUnitId : undefined,
      examSetIds: Array.isArray(d.examSetIds) ? (d.examSetIds as string[]) : [],
      mediaAssetId: typeof d.mediaAssetId === 'string' ? d.mediaAssetId : undefined,
      activeVersionId: typeof d.activeVersionId === 'string' ? d.activeVersionId : undefined,
      type: d.type as QuestionRecord['type'],
      difficulty: (d.difficulty as QuestionRecord['difficulty']) || 'co_ban',
      points: Number(d.points ?? 1),
      prompt: String(d.prompt || ''),
      hints: (d.hints as QuestionRecord['hints']) || { step1: '', step2: '', step3: '' },
      payload: (d.payload as Record<string, unknown>) || {},
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (questions) => onUpdate({ questions }),
    true,
  );

  listenPublished<AnswerKeyRecord>(
    SHARED_COLLECTIONS.answerKeys,
    1200,
    (id, d) => ({
      id: String(d.id || id),
      questionId: String(d.questionId || ''),
      subjectId: d.subjectId as SubjectId,
      answerSummary: String(d.answerSummary || ''),
      explanation: typeof d.explanation === 'string' ? d.explanation : undefined,
      hints: d.hints as AnswerKeyRecord['hints'],
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (answerKeys) => onUpdate({ answerKeys }),
  );

  listenPublished<ScoringRubricRecord>(
    SHARED_COLLECTIONS.scoringRubrics,
    1200,
    (id, d) => ({
      id: String(d.id || id),
      questionId: String(d.questionId || ''),
      subjectId: d.subjectId as SubjectId,
      maxPoints: Number(d.maxPoints ?? 1),
      rubricGuide: String(d.rubricGuide || ''),
      criteria: Array.isArray(d.criteria) ? (d.criteria as string[]) : undefined,
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (scoringRubrics) => onUpdate({ scoringRubrics }),
  );

  listenPublished<MediaAssetRecord>(
    SHARED_COLLECTIONS.mediaAssets,
    300,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      questionId: typeof d.questionId === 'string' ? d.questionId : undefined,
      title: String(d.title || ''),
      altText: typeof d.altText === 'string' ? d.altText : undefined,
      url: String(d.url || ''),
      storagePath: typeof d.storagePath === 'string' ? d.storagePath : undefined,
      mimeType: typeof d.mimeType === 'string' ? d.mimeType : undefined,
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (mediaAssets) => onUpdate({ mediaAssets }),
    true,
  );

  listenPublished<AppSettingsRecord>(
    SHARED_COLLECTIONS.appSettings,
    5,
    (id, d) => ({
      id: String(d.id || id),
      appDisplayName: String(d.appDisplayName || 'Vương Quốc Tri Thức'),
      defaultShuffleOptions: Boolean(d.defaultShuffleOptions ?? true),
      defaultSoundEnabled: Boolean(d.defaultSoundEnabled ?? true),
      allowGuestPractice: Boolean(d.allowGuestPractice ?? true),
      mockExamLowTimePercent: Number(d.mockExamLowTimePercent ?? 20),
      mockExamTimers: (d.mockExamTimers as Partial<Record<SubjectId, number>>) || {},
      announcementBanner: typeof d.announcementBanner === 'string' ? d.announcementBanner : '',
      hiddenBaselineIds:
        d.hiddenBaselineIds && typeof d.hiddenBaselineIds === 'object'
          ? (d.hiddenBaselineIds as HiddenBaselineIds)
          : undefined,
      status: (d.status as 'published' | 'draft') || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (settingsList) => {
      const globalDoc = settingsList.find((s) => s.id === 'global') ?? settingsList[0] ?? null;
      onUpdate({ appSettings: globalDoc });
    },
    true,
  );

  return () => {
    for (const u of unsubs) u();
  };
}

// ============================================================================
// ADMIN-ONLY LIVE SUBSCRIPTIONS (Includes drafts, archives, reviewQueue, logs, studentAnswers)
// ============================================================================
export interface AdminCloudCollections {
  allExamSets: ExamSetRecord[];
  allQuestions: QuestionRecord[];
  allTopics: TopicRecord[];
  allLessons: LessonRecord[];
  allSubjects: SubjectRecord[];
  allChapters: ChapterRecord[];
  allKnowledgeUnits: KnowledgeUnitRecord[];
  allMediaAssets: MediaAssetRecord[];
  reviewQueue: ReviewQueueRecord[];
  importJobs: ImportJobRecord[];
  sourceDocuments: SourceDocumentRecord[];
  adminLogs: AdminLogRecord[];
  backups: BackupRecord[];
  studentAttempts: StudentAttemptRecord[];
  studentAnswers: StudentAnswerRecord[];
}

export function subscribeAdminCollections(
  onUpdate: (partial: Partial<AdminCloudCollections>) => void,
): Unsubscribe {
  const currentUser = auth.currentUser;
  if (!currentUser || !currentUser.emailVerified) {
    return () => {};
  }

  const unsubs: Unsubscribe[] = [];

  const listenAll = <T>(
    colName: string,
    maxDocs: number,
    mapper: (id: string, data: Record<string, unknown>) => T,
    apply: (items: T[]) => void,
  ) => {
    const q = query(collection(db, colName), limit(maxDocs));
    const unsub = onSnapshot(
      q,
      (snap) => {
        apply(snap.docs.map((d) => mapper(d.id, d.data() as Record<string, unknown>)));
      },
      (err) => {
        console.warn(`Admin subscription warning (${colName}):`, err.message);
      },
    );
    unsubs.push(unsub);
  };

  listenAll<SubjectRecord>(
    SHARED_COLLECTIONS.subjects,
    30,
    (id, d) => ({
      id: (d.id || id) as SubjectId,
      name: String(d.name || ''),
      islandName: String(d.islandName || ''),
      tagline: typeof d.tagline === 'string' ? d.tagline : undefined,
      description: typeof d.description === 'string' ? d.description : undefined,
      imageUrl: typeof d.imageUrl === 'string' ? d.imageUrl : undefined,
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (allSubjects) => onUpdate({ allSubjects }),
  );

  listenAll<ChapterRecord>(
    SHARED_COLLECTIONS.chapters,
    100,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      title: String(d.title || ''),
      description: typeof d.description === 'string' ? d.description : undefined,
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (allChapters) => onUpdate({ allChapters }),
  );

  listenAll<TopicRecord>(
    SHARED_COLLECTIONS.topics,
    200,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      chapterId: typeof d.chapterId === 'string' ? d.chapterId : undefined,
      title: String(d.title || ''),
      description: typeof d.description === 'string' ? d.description : '',
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (allTopics) => onUpdate({ allTopics }),
  );

  listenAll<LessonRecord>(
    SHARED_COLLECTIONS.lessons,
    400,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      topicId: String(d.topicId || ''),
      chapterId: typeof d.chapterId === 'string' ? d.chapterId : undefined,
      title: String(d.title || ''),
      summary: typeof d.summary === 'string' ? d.summary : '',
      estimatedMinutes: Number(d.estimatedMinutes ?? 15),
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (allLessons) => onUpdate({ allLessons }),
  );

  listenAll<KnowledgeUnitRecord>(
    SHARED_COLLECTIONS.knowledgeUnits,
    300,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      topicId: String(d.topicId || ''),
      lessonId: String(d.lessonId || ''),
      title: String(d.title || ''),
      description: typeof d.description === 'string' ? d.description : undefined,
      order: Number(d.order ?? 0),
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (allKnowledgeUnits) => onUpdate({ allKnowledgeUnits }),
  );

  listenAll<ExamSetRecord>(
    SHARED_COLLECTIONS.examSets,
    300,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      code: String(d.code || id),
      title: String(d.title || ''),
      description: typeof d.description === 'string' ? d.description : '',
      durationMinutes: Number(d.durationMinutes ?? 40),
      difficulty: (d.difficulty as 'co_ban' | 'nang_cao') || 'co_ban',
      questionIds: Array.isArray(d.questionIds) ? (d.questionIds as string[]) : undefined,
      order: typeof d.order === 'number' ? d.order : undefined,
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (allExamSets) => onUpdate({ allExamSets }),
  );

  listenAll<QuestionRecord>(
    SHARED_COLLECTIONS.questions,
    1200,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      topicId: String(d.topicId || ''),
      lessonId: String(d.lessonId || ''),
      knowledgeUnitId: typeof d.knowledgeUnitId === 'string' ? d.knowledgeUnitId : undefined,
      examSetIds: Array.isArray(d.examSetIds) ? (d.examSetIds as string[]) : [],
      mediaAssetId: typeof d.mediaAssetId === 'string' ? d.mediaAssetId : undefined,
      activeVersionId: typeof d.activeVersionId === 'string' ? d.activeVersionId : undefined,
      type: d.type as QuestionRecord['type'],
      difficulty: (d.difficulty as QuestionRecord['difficulty']) || 'co_ban',
      points: Number(d.points ?? 1),
      prompt: String(d.prompt || ''),
      hints: (d.hints as QuestionRecord['hints']) || { step1: '', step2: '', step3: '' },
      payload: (d.payload as Record<string, unknown>) || {},
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (allQuestions) => onUpdate({ allQuestions }),
  );

  listenAll<MediaAssetRecord>(
    SHARED_COLLECTIONS.mediaAssets,
    300,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      questionId: typeof d.questionId === 'string' ? d.questionId : undefined,
      title: String(d.title || ''),
      altText: typeof d.altText === 'string' ? d.altText : undefined,
      url: String(d.url || ''),
      storagePath: typeof d.storagePath === 'string' ? d.storagePath : undefined,
      mimeType: typeof d.mimeType === 'string' ? d.mimeType : undefined,
      status: (d.status as ContentStatus) || 'published',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (allMediaAssets) => onUpdate({ allMediaAssets }),
  );

  listenAll<ReviewQueueRecord>(
    SHARED_COLLECTIONS.reviewQueue,
    500,
    (id, d) => ({
      id: String(d.id || id),
      questionId: String(d.questionId || id),
      subjectId: d.subjectId as SubjectId,
      status: (d.status as ReviewQueueRecord['status']) || 'pending',
      note: typeof d.note === 'string' ? d.note : undefined,
      reviewerEmail: typeof d.reviewerEmail === 'string' ? d.reviewerEmail : undefined,
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (reviewQueue) => onUpdate({ reviewQueue }),
  );

  listenAll<ImportJobRecord>(
    SHARED_COLLECTIONS.importJobs,
    100,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      sourceDocumentId: typeof d.sourceDocumentId === 'string' ? d.sourceDocumentId : undefined,
      targetExamSetId: typeof d.targetExamSetId === 'string' ? d.targetExamSetId : undefined,
      createdBy: String(d.createdBy || ''),
      importedCount: Number(d.importedCount ?? 0),
      createdQuestionIds: Array.isArray(d.createdQuestionIds)
        ? (d.createdQuestionIds as string[])
        : [],
      summary: typeof d.summary === 'string' ? d.summary : undefined,
      status: (d.status as ImportJobRecord['status']) || 'completed',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (importJobs) =>
      onUpdate({
        importJobs: importJobs.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
      }),
  );

  listenAll<SourceDocumentRecord>(
    SHARED_COLLECTIONS.sourceDocuments,
    100,
    (id, d) => ({
      id: String(d.id || id),
      subjectId: d.subjectId as SubjectId,
      fileName: String(d.fileName || ''),
      mimeType: typeof d.mimeType === 'string' ? d.mimeType : undefined,
      fileSizeBytes: typeof d.fileSizeBytes === 'number' ? d.fileSizeBytes : undefined,
      storagePath: typeof d.storagePath === 'string' ? d.storagePath : undefined,
      downloadUrl: typeof d.downloadUrl === 'string' ? d.downloadUrl : undefined,
      uploadedBy: String(d.uploadedBy || ''),
      status: (d.status as SourceDocumentRecord['status']) || 'processed',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (sourceDocuments) =>
      onUpdate({
        sourceDocuments: sourceDocuments.sort((a, b) =>
          b.createdAtIso.localeCompare(a.createdAtIso),
        ),
      }),
  );

  listenAll<AdminLogRecord>(
    SHARED_COLLECTIONS.adminLogs,
    200,
    (id, d) => ({
      id: String(d.id || id),
      actorUid: String(d.actorUid || ''),
      actorEmail: String(d.actorEmail || ''),
      section: String(d.section || ''),
      action: String(d.action || ''),
      targetCollection: typeof d.targetCollection === 'string' ? d.targetCollection : undefined,
      targetId: typeof d.targetId === 'string' ? d.targetId : undefined,
      detail: String(d.detail || ''),
      status: (d.status as AdminLogRecord['status']) || 'recorded',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (adminLogs) =>
      onUpdate({
        adminLogs: adminLogs.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
      }),
  );

  listenAll<BackupRecord>(
    SHARED_COLLECTIONS.backups,
    50,
    (id, d) => ({
      id: String(d.id || id),
      createdBy: String(d.createdBy || ''),
      label: String(d.label || ''),
      totalQuestions: Number(d.totalQuestions ?? 0),
      totalExamSets: Number(d.totalExamSets ?? 0),
      totalTopics: Number(d.totalTopics ?? 0),
      totalLessons: Number(d.totalLessons ?? 0),
      status: (d.status as BackupRecord['status']) || 'completed',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (backups) =>
      onUpdate({
        backups: backups.sort((a, b) => b.createdAtIso.localeCompare(a.createdAtIso)),
      }),
  );

  listenAll<StudentAttemptRecord>(
    SHARED_COLLECTIONS.studentAttempts,
    200,
    (id, d) => ({
      id: String(d.id || id),
      userId: String(d.userId || ''),
      studentName: typeof d.studentName === 'string' ? d.studentName : undefined,
      mode: (d.mode as StudentAttemptRecord['mode']) || 'exam',
      studyMode: (d.studyMode as StudentAttemptRecord['studyMode']) || 'practice',
      subjectId: d.subjectId as SubjectId,
      targetId: String(d.targetId || ''),
      targetTitle: String(d.targetTitle || ''),
      questionIds: Array.isArray(d.questionIds) ? (d.questionIds as string[]) : [],
      wrongQuestionIds: Array.isArray(d.wrongQuestionIds) ? (d.wrongQuestionIds as string[]) : [],
      score: Number(d.score ?? 0),
      maxScore: Number(d.maxScore ?? 0),
      accuracyPercent: Number(d.accuracyPercent ?? 0),
      elapsedSeconds: Number(d.elapsedSeconds ?? 0),
      status: (d.status as StudentAttemptRecord['status']) || 'completed',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (studentAttempts) =>
      onUpdate({
        studentAttempts: studentAttempts.sort((a, b) =>
          b.updatedAtIso.localeCompare(a.updatedAtIso),
        ),
      }),
  );

  listenAll<StudentAnswerRecord>(
    SHARED_COLLECTIONS.studentAnswers,
    300,
    (id, d) => ({
      id: String(d.id || id),
      attemptId: String(d.attemptId || ''),
      userId: String(d.userId || ''),
      questionId: String(d.questionId || ''),
      subjectId: d.subjectId as SubjectId,
      answerPayload: (d.answerPayload as Record<string, unknown>) || {},
      autoScore: Number(d.autoScore ?? 0),
      maxPoints: Number(d.maxPoints ?? 0),
      teacherEarnedPoints:
        typeof d.teacherEarnedPoints === 'number' ? d.teacherEarnedPoints : undefined,
      teacherFeedback: typeof d.teacherFeedback === 'string' ? d.teacherFeedback : undefined,
      gradedBy: typeof d.gradedBy === 'string' ? d.gradedBy : undefined,
      status: (d.status as StudentAnswerRecord['status']) || 'submitted',
      createdAtIso: timestampToIso(d.createdAt),
      updatedAtIso: timestampToIso(d.updatedAt),
    }),
    (studentAnswers) =>
      onUpdate({
        studentAnswers: studentAnswers.sort((a, b) =>
          b.updatedAtIso.localeCompare(a.updatedAtIso),
        ),
      }),
  );

  return () => {
    for (const u of unsubs) u();
  };
}

// ============================================================================
// GENERIC SAFE UPSERT HELPER (Respects createdAt == request.time on create, immutable on update)
// ============================================================================
async function upsertWithServerTimestamps(
  colName: string,
  docId: string,
  fields: Record<string, unknown>,
  updateKeys: string[],
): Promise<void> {
  const safeId = sanitizeDocId(docId);
  const path = `${colName}/${safeId}`;
  const refDoc = doc(db, colName, safeId);
  const cleanFields = stripUndefined(fields);

  try {
    const existingSnap = await getDoc(refDoc);
    if (existingSnap.exists()) {
      const patch: Record<string, unknown> = { updatedAt: serverTimestamp() };
      for (const k of updateKeys) {
        if (k in cleanFields) {
          patch[k] = cleanFields[k];
        }
      }
      await updateDoc(refDoc, patch);
    } else {
      await setDoc(refDoc, {
        ...cleanFields,
        id: safeId,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
  }
}

// ============================================================================
// OWNER / ADMIN CLOUD WRITE OPERATIONS (All 22 Collections)
// ============================================================================
export async function writeAdminLogDoc(params: {
  section: string;
  action: string;
  detail: string;
  targetCollection?: string;
  targetId?: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const id = sanitizeDocId(`log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`);
  const path = `${SHARED_COLLECTIONS.adminLogs}/${id}`;
  try {
    await setDoc(
      doc(db, SHARED_COLLECTIONS.adminLogs, id),
      stripUndefined({
        id,
        actorUid: user.uid,
        actorEmail: (user.email || 'owner@local').slice(0, 160),
        section: params.section.slice(0, 120) || 'Quản trị',
        action: params.action.slice(0, 160) || 'Cập nhật',
        targetCollection: params.targetCollection?.slice(0, 64),
        targetId: params.targetId ? sanitizeDocId(params.targetId) : undefined,
        detail: params.detail.slice(0, 600) || 'Cập nhật dữ liệu',
        status: 'recorded',
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      }),
    );
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function upsertSubjectDoc(
  subject: SubjectMeta,
  status: ContentStatus = 'published',
  order = 1,
): Promise<void> {
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.subjects,
    subject.id,
    {
      id: sanitizeDocId(subject.id, 64),
      name: subject.name.slice(0, 120),
      islandName: subject.islandName.slice(0, 120),
      tagline: subject.tagline.slice(0, 240),
      description: subject.description.slice(0, 600),
      imageUrl: subject.imageUrl.slice(0, 500),
      order: Math.max(0, Math.min(100, order)),
      status,
    },
    ['name', 'islandName', 'tagline', 'description', 'imageUrl', 'order', 'status'],
  );
}

export async function upsertChapterDoc(params: {
  id: string;
  subjectId: SubjectId;
  title: string;
  description?: string;
  order: number;
  status?: ContentStatus;
}): Promise<void> {
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.chapters,
    params.id,
    {
      id: sanitizeDocId(params.id),
      subjectId: sanitizeDocId(params.subjectId, 64),
      title: params.title.slice(0, 200),
      description: (params.description ?? '').slice(0, 600),
      order: Math.max(0, Math.min(1000, params.order)),
      status: params.status ?? 'published',
    },
    ['subjectId', 'title', 'description', 'order', 'status'],
  );
}

export async function upsertTopicDoc(
  topic: TopicMeta,
  status: ContentStatus = 'published',
  chapterId?: string,
): Promise<void> {
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.topics,
    topic.id,
    {
      id: sanitizeDocId(topic.id),
      subjectId: sanitizeDocId(topic.subjectId, 64),
      chapterId: chapterId ? sanitizeDocId(chapterId) : undefined,
      title: topic.title.slice(0, 220),
      description: topic.description.slice(0, 800),
      order: Math.max(0, Math.min(1000, topic.order)),
      status,
    },
    ['subjectId', 'chapterId', 'title', 'description', 'order', 'status'],
  );
}

export async function upsertLessonDoc(
  lesson: LessonMeta,
  status: ContentStatus = 'published',
  chapterId?: string,
): Promise<void> {
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.lessons,
    lesson.id,
    {
      id: sanitizeDocId(lesson.id),
      subjectId: sanitizeDocId(lesson.subjectId, 64),
      topicId: sanitizeDocId(lesson.topicId),
      chapterId: chapterId ? sanitizeDocId(chapterId) : undefined,
      title: lesson.title.slice(0, 220),
      summary: lesson.summary.slice(0, 800),
      estimatedMinutes: Math.max(1, Math.min(300, lesson.estimatedMinutes || 15)),
      order: Math.max(0, Math.min(1000, lesson.order)),
      status,
    },
    ['subjectId', 'topicId', 'chapterId', 'title', 'summary', 'estimatedMinutes', 'order', 'status'],
  );
}

export async function upsertKnowledgeUnitDoc(params: {
  id: string;
  subjectId: SubjectId;
  topicId: string;
  lessonId: string;
  title: string;
  description?: string;
  order: number;
  status?: ContentStatus;
}): Promise<void> {
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.knowledgeUnits,
    params.id,
    {
      id: sanitizeDocId(params.id),
      subjectId: sanitizeDocId(params.subjectId, 64),
      topicId: sanitizeDocId(params.topicId),
      lessonId: sanitizeDocId(params.lessonId),
      title: params.title.slice(0, 220),
      description: (params.description ?? '').slice(0, 1000),
      order: Math.max(0, Math.min(1000, params.order)),
      status: params.status ?? 'published',
    },
    ['subjectId', 'topicId', 'lessonId', 'title', 'description', 'order', 'status'],
  );
}

export async function upsertExamSetDoc(
  exam: ExamMeta,
  status: ContentStatus = 'published',
  questionIds?: string[],
  order?: number,
): Promise<void> {
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.examSets,
    exam.id,
    {
      id: sanitizeDocId(exam.id),
      subjectId: sanitizeDocId(exam.subjectId, 64),
      code: (exam.code || exam.id).slice(0, 64),
      title: exam.title.slice(0, 180),
      description: (exam.description ?? '').slice(0, 500),
      durationMinutes: Math.max(5, Math.min(180, exam.durationMinutes || 40)),
      difficulty: exam.difficulty === 'nang_cao' ? 'nang_cao' : 'co_ban',
      questionIds: questionIds ? questionIds.map((id) => sanitizeDocId(id)).slice(0, 100) : undefined,
      order: typeof order === 'number' ? Math.max(0, Math.min(5000, order)) : undefined,
      status,
    },
    ['subjectId', 'code', 'title', 'description', 'durationMinutes', 'difficulty', 'questionIds', 'order', 'status'],
  );
}

/**
 * Save/publish a Question directly to Cloud Firestore, along with:
 * - /questions/{id}
 * - /questionVersions/{versionId}
 * - /answerKeys/ak_{id}
 * - /scoringRubrics/rub_{id}
 */
export async function upsertQuestionDoc(
  question: Question,
  options?: {
    status?: ContentStatus;
    changeNote?: string;
    recordVersion?: boolean;
  },
): Promise<void> {
  const status: ContentStatus = options?.status ?? 'published';
  const safeId = sanitizeDocId(question.id);
  const payload = extractQuestionPayload(question);
  const versionId = sanitizeDocId(`ver_${safeId}_${Date.now()}`);

  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.questions,
    safeId,
    {
      id: safeId,
      subjectId: sanitizeDocId(question.subjectId, 64),
      topicId: sanitizeDocId(question.topicId),
      lessonId: sanitizeDocId(question.lessonId),
      examSetIds: question.examIds.map((id) => sanitizeDocId(id)).slice(0, 50),
      activeVersionId: options?.recordVersion ? versionId : undefined,
      type: question.type,
      difficulty: question.difficulty,
      points: Math.max(0.25, Math.min(100, Number(question.points) || 1)),
      prompt: question.prompt.slice(0, 4000) || 'Câu hỏi',
      hints: {
        step1: (question.hints?.step1 ?? '').slice(0, 1000),
        step2: (question.hints?.step2 ?? '').slice(0, 1000),
        step3: (question.hints?.step3 ?? '').slice(0, 1500),
      },
      payload,
      status,
    },
    [
      'subjectId',
      'topicId',
      'lessonId',
      'knowledgeUnitId',
      'examSetIds',
      'mediaAssetId',
      'activeVersionId',
      'type',
      'difficulty',
      'points',
      'prompt',
      'hints',
      'payload',
      'status',
    ],
  );

  // Sync canonical AnswerKey & ScoringRubric linked by questionId
  const akId = sanitizeDocId(`ak_${safeId}`);
  const rubId = sanitizeDocId(`rub_${safeId}`);
  const answerSummary = buildAnswerSummaryFromQuestion(question).slice(0, 2000);
  const explanation =
    'explanation' in question && typeof question.explanation === 'string'
      ? question.explanation.slice(0, 4000)
      : question.hints.step3.slice(0, 4000);
  const rubricGuide = buildRubricGuideFromQuestion(question);

  await Promise.all([
    upsertWithServerTimestamps(
      SHARED_COLLECTIONS.answerKeys,
      akId,
      {
        id: akId,
        questionId: safeId,
        subjectId: sanitizeDocId(question.subjectId, 64),
        answerSummary,
        explanation,
        hints: {
          step1: (question.hints?.step1 ?? '').slice(0, 1000),
          step2: (question.hints?.step2 ?? '').slice(0, 1000),
          step3: (question.hints?.step3 ?? '').slice(0, 1500),
        },
        status,
      },
      ['subjectId', 'answerSummary', 'explanation', 'hints', 'status'],
    ),
    upsertWithServerTimestamps(
      SHARED_COLLECTIONS.scoringRubrics,
      rubId,
      {
        id: rubId,
        questionId: safeId,
        subjectId: sanitizeDocId(question.subjectId, 64),
        maxPoints: Math.max(0.25, Math.min(100, Number(question.points) || 1)),
        rubricGuide,
        status,
      },
      ['subjectId', 'maxPoints', 'rubricGuide', 'criteria', 'status'],
    ),
  ]);

  // Append immutable version record if requested
  if (options?.recordVersion && auth.currentUser?.emailVerified) {
    const vPath = `${SHARED_COLLECTIONS.questionVersions}/${versionId}`;
    try {
      await setDoc(
        doc(db, SHARED_COLLECTIONS.questionVersions, versionId),
        stripUndefined({
          id: versionId,
          questionId: safeId,
          versionNumber: 1,
          prompt: question.prompt.slice(0, 4000) || 'Câu hỏi',
          points: Math.max(0.25, Math.min(100, Number(question.points) || 1)),
          hints: {
            step1: (question.hints?.step1 ?? '').slice(0, 1000),
            step2: (question.hints?.step2 ?? '').slice(0, 1000),
            step3: (question.hints?.step3 ?? '').slice(0, 1500),
          },
          payload,
          editedBy: (auth.currentUser.email || auth.currentUser.uid).slice(0, 128),
          changeNote: (options.changeNote ?? 'Cập nhật nội dung câu hỏi').slice(0, 400),
          status: 'active',
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        }),
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, vPath);
    }
  }
}

export async function upsertReviewQueueDoc(params: {
  questionId: string;
  subjectId: SubjectId;
  status: 'pending' | 'approved' | 'needs_revision';
  note?: string;
  reviewerEmail?: string;
}): Promise<void> {
  const safeQId = sanitizeDocId(params.questionId);
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.reviewQueue,
    safeQId,
    {
      id: safeQId,
      questionId: safeQId,
      subjectId: sanitizeDocId(params.subjectId, 64),
      status: params.status,
      note: (params.note ?? '').slice(0, 600),
      reviewerEmail: (params.reviewerEmail ?? auth.currentUser?.email ?? '').slice(0, 160),
    },
    ['status', 'note', 'reviewerEmail'],
  );
}

/**
 * Optional Cloud Storage upload helper for source documents & media images.
 * Gracefully falls back if bucket CORS/Storage rules are not configured.
 */
export async function tryUploadToCloudStorage(
  file: File,
  folder: 'source_documents' | 'media_assets',
): Promise<{ storagePath: string; downloadUrl: string } | null> {
  try {
    const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 80);
    const storagePath = `${folder}/${Date.now()}_${safeName}`;
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, file);
    const downloadUrl = await getDownloadURL(storageRef);
    return { storagePath, downloadUrl };
  } catch (err) {
    console.warn('Cloud Storage upload skipped (metadata still saved to Firestore):', err);
    return null;
  }
}

export async function upsertMediaAssetDoc(params: {
  id: string;
  subjectId: SubjectId;
  questionId?: string;
  title: string;
  altText?: string;
  url: string;
  storagePath?: string;
  mimeType?: string;
  status?: ContentStatus;
}): Promise<void> {
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.mediaAssets,
    params.id,
    {
      id: sanitizeDocId(params.id),
      subjectId: sanitizeDocId(params.subjectId, 64),
      questionId: params.questionId ? sanitizeDocId(params.questionId) : undefined,
      title: params.title.slice(0, 200),
      altText: (params.altText ?? params.title).slice(0, 400),
      url: params.url.slice(0, 1000),
      storagePath: params.storagePath?.slice(0, 500),
      mimeType: params.mimeType?.slice(0, 120),
      status: params.status ?? 'published',
    },
    ['subjectId', 'questionId', 'title', 'altText', 'url', 'storagePath', 'mimeType', 'status'],
  );
}

export async function publishImportedExamAndQuestionsToCloud(params: {
  subjectId: SubjectId;
  examSet?: ExamMeta;
  questions: Question[];
  publishImmediately: boolean;
  sourceFileName?: string;
  sourceFile?: File | null;
}): Promise<{ examSetId?: string; importJobId: string; importedCount: number }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Cần đăng nhập tài khoản Chủ sở hữu đã xác minh để xuất bản lên đám mây.');
  }

  const contentStatus: ContentStatus = params.publishImmediately ? 'published' : 'draft';
  let sourceDocId: string | undefined;

  // 1. Optional sourceDocument metadata (+ Cloud Storage upload if file attached)
  if (params.sourceFileName || params.sourceFile) {
    sourceDocId = sanitizeDocId(`src_${params.subjectId}_${Date.now()}`);
    const uploaded = params.sourceFile
      ? await tryUploadToCloudStorage(params.sourceFile, 'source_documents')
      : null;

    await upsertWithServerTimestamps(
      SHARED_COLLECTIONS.sourceDocuments,
      sourceDocId,
      {
        id: sourceDocId,
        subjectId: sanitizeDocId(params.subjectId, 64),
        fileName: (params.sourceFile?.name ?? params.sourceFileName ?? 'tai-lieu-nhap.txt').slice(0, 240),
        mimeType: (params.sourceFile?.type || 'text/plain').slice(0, 120),
        fileSizeBytes: params.sourceFile?.size ?? 0,
        storagePath: uploaded?.storagePath,
        downloadUrl: uploaded?.downloadUrl,
        uploadedBy: user.uid,
        status: 'processed',
      },
      ['subjectId', 'fileName', 'mimeType', 'fileSizeBytes', 'storagePath', 'downloadUrl', 'status'],
    );
  }

  // 2. ExamSet document (published immediately if requested so all devices see it!)
  let examSetId: string | undefined;
  if (params.examSet) {
    examSetId = sanitizeDocId(params.examSet.id);
    await upsertExamSetDoc(
      params.examSet,
      contentStatus,
      params.questions.map((q) => sanitizeDocId(q.id)),
    );
  }

  // 3. Questions + AnswerKeys + ScoringRubrics + ReviewQueue
  for (const q of params.questions) {
    await upsertQuestionDoc(q, {
      status: contentStatus,
      recordVersion: true,
      changeNote: params.publishImmediately
        ? 'Nhập tài liệu và xuất bản trực tiếp'
        : 'Nhập tài liệu ở trạng thái bản nháp',
    });
    await upsertReviewQueueDoc({
      questionId: q.id,
      subjectId: q.subjectId,
      status: params.publishImmediately ? 'approved' : 'pending',
      note: params.publishImmediately
        ? 'Đã xuất bản trực tiếp từ công cụ nhập tài liệu'
        : 'Chờ kiểm duyệt trước khi xuất bản',
      reviewerEmail: user.email ?? undefined,
    });
  }

  // 4. ImportJob record
  const importJobId = sanitizeDocId(`imp_${params.subjectId}_${Date.now()}`);
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.importJobs,
    importJobId,
    {
      id: importJobId,
      subjectId: sanitizeDocId(params.subjectId, 64),
      sourceDocumentId: sourceDocId,
      targetExamSetId: examSetId,
      createdBy: user.uid,
      importedCount: params.questions.length,
      createdQuestionIds: params.questions.map((q) => sanitizeDocId(q.id)).slice(0, 200),
      summary: `Nhập ${params.questions.length} câu hỏi (${contentStatus === 'published' ? 'Đã xuất bản' : 'Bản nháp'})`,
      status: 'completed',
    },
    ['sourceDocumentId', 'targetExamSetId', 'importedCount', 'createdQuestionIds', 'summary', 'status'],
  );

  return {
    examSetId,
    importJobId,
    importedCount: params.questions.length,
  };
}

export async function gradeStudentEssayAnswerInCloud(params: {
  answerId: string;
  attemptId: string;
  userId: string;
  questionId: string;
  subjectId: SubjectId;
  answerText: string;
  earnedPoints: number;
  maxPoints: number;
  teacherFeedback: string;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeDocId(params.answerId);

  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.studentAnswers,
    safeId,
    {
      id: safeId,
      attemptId: sanitizeDocId(params.attemptId),
      userId: sanitizeDocId(params.userId),
      questionId: sanitizeDocId(params.questionId),
      subjectId: sanitizeDocId(params.subjectId, 64),
      answerPayload: { type: 'essay', text: params.answerText.slice(0, 3000) },
      autoScore: 0,
      maxPoints: Math.max(0, Math.min(100, params.maxPoints)),
      teacherEarnedPoints: Math.max(0, Math.min(100, params.earnedPoints)),
      teacherFeedback: params.teacherFeedback.slice(0, 1200),
      gradedBy: (user.email || user.uid).slice(0, 160),
      status: 'teacher_graded',
    },
    ['teacherEarnedPoints', 'teacherFeedback', 'gradedBy', 'status'],
  );
}

export async function deleteEssayGradeInCloud(answerId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeDocId(answerId);
  const path = `${SHARED_COLLECTIONS.studentAnswers}/${safeId}`;
  try {
    await deleteDoc(doc(db, SHARED_COLLECTIONS.studentAnswers, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteMediaAssetDoc(assetId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeDocId(assetId);
  const path = `${SHARED_COLLECTIONS.mediaAssets}/${safeId}`;
  try {
    await deleteDoc(doc(db, SHARED_COLLECTIONS.mediaAssets, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteKnowledgeUnitDoc(unitId: string): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const safeId = sanitizeDocId(unitId);
  const path = `${SHARED_COLLECTIONS.knowledgeUnits}/${safeId}`;
  try {
    await deleteDoc(doc(db, SHARED_COLLECTIONS.knowledgeUnits, safeId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

function sanitizeHiddenBaselineIds(input?: HiddenBaselineIds): HiddenBaselineIds | undefined {
  if (!input) return undefined;
  const cleanList = (arr?: string[]) =>
    Array.from(new Set((arr ?? []).map((id) => sanitizeDocId(id)))).slice(0, 500);
  return {
    subjects: cleanList(input.subjects),
    exams: cleanList(input.exams),
    topics: cleanList(input.topics),
    lessons: cleanList(input.lessons),
    questions: cleanList(input.questions),
  };
}

export async function saveAppSettingsToCloud(params: {
  appDisplayName: string;
  defaultShuffleOptions: boolean;
  defaultSoundEnabled: boolean;
  allowGuestPractice: boolean;
  mockExamLowTimePercent: number;
  mockExamTimers: Partial<Record<SubjectId, number>>;
  announcementBanner: string;
  hiddenBaselineIds?: HiddenBaselineIds;
}): Promise<void> {
  const cleanTimers: Record<string, number> = {};
  for (const [k, v] of Object.entries(params.mockExamTimers)) {
    if (typeof v === 'number' && Number.isFinite(v) && v >= 5 && v <= 180) {
      cleanTimers[sanitizeDocId(k, 32)] = Math.round(v);
    }
  }

  let resolvedHidden = sanitizeHiddenBaselineIds(params.hiddenBaselineIds);
  if (!resolvedHidden) {
    try {
      const existingSnap = await getDoc(doc(db, SHARED_COLLECTIONS.appSettings, 'global'));
      const existingHidden = existingSnap.exists()
        ? (existingSnap.data().hiddenBaselineIds as HiddenBaselineIds | undefined)
        : undefined;
      if (existingHidden) {
        resolvedHidden = sanitizeHiddenBaselineIds(existingHidden);
      }
    } catch {
      // ignore read miss
    }
  }

  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.appSettings,
    'global',
    {
      id: 'global',
      appDisplayName: (params.appDisplayName.trim() || 'Vương Quốc Tri Thức').slice(0, 120),
      defaultShuffleOptions: Boolean(params.defaultShuffleOptions),
      defaultSoundEnabled: Boolean(params.defaultSoundEnabled),
      allowGuestPractice: Boolean(params.allowGuestPractice),
      mockExamLowTimePercent: Math.max(5, Math.min(50, Math.round(params.mockExamLowTimePercent || 20))),
      mockExamTimers: cleanTimers,
      announcementBanner: params.announcementBanner.slice(0, 400),
      hiddenBaselineIds: resolvedHidden,
      status: 'published',
    },
    [
      'appDisplayName',
      'defaultShuffleOptions',
      'defaultSoundEnabled',
      'allowGuestPractice',
      'mockExamLowTimePercent',
      'mockExamTimers',
      'announcementBanner',
      'hiddenBaselineIds',
      'status',
    ],
  );
}

/**
 * Syncs hidden/deleted IDs into /appSettings/global so hiding or deleting
 * any baseline or cloud item takes effect immediately on every student device.
 */
export async function syncHiddenBaselineIdsInCloud(
  updates: { kind: keyof HiddenBaselineIds; id: string; hidden: boolean }[],
): Promise<void> {
  if (updates.length === 0) return;
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const refDoc = doc(db, SHARED_COLLECTIONS.appSettings, 'global');
  let existingData: Record<string, unknown> | null = null;
  try {
    const snap = await getDoc(refDoc);
    if (snap.exists()) existingData = snap.data() as Record<string, unknown>;
  } catch {
    existingData = null;
  }

  const prevHidden: HiddenBaselineIds =
    (existingData?.hiddenBaselineIds as HiddenBaselineIds | undefined) ?? {};
  const sets: Record<keyof HiddenBaselineIds, Set<string>> = {
    subjects: new Set(prevHidden.subjects ?? []),
    exams: new Set(prevHidden.exams ?? []),
    topics: new Set(prevHidden.topics ?? []),
    lessons: new Set(prevHidden.lessons ?? []),
    questions: new Set(prevHidden.questions ?? []),
  };

  for (const u of updates) {
    const safe = sanitizeDocId(u.id);
    if (u.hidden) {
      sets[u.kind].add(safe);
    } else {
      sets[u.kind].delete(safe);
    }
  }

  const nextHidden: HiddenBaselineIds = {
    subjects: Array.from(sets.subjects).slice(0, 500),
    exams: Array.from(sets.exams).slice(0, 500),
    topics: Array.from(sets.topics).slice(0, 500),
    lessons: Array.from(sets.lessons).slice(0, 500),
    questions: Array.from(sets.questions).slice(0, 500),
  };

  await saveAppSettingsToCloud({
    appDisplayName:
      typeof existingData?.appDisplayName === 'string'
        ? existingData.appDisplayName
        : 'Vương Quốc Tri Thức',
    defaultShuffleOptions:
      typeof existingData?.defaultShuffleOptions === 'boolean'
        ? existingData.defaultShuffleOptions
        : true,
    defaultSoundEnabled:
      typeof existingData?.defaultSoundEnabled === 'boolean'
        ? existingData.defaultSoundEnabled
        : true,
    allowGuestPractice:
      typeof existingData?.allowGuestPractice === 'boolean'
        ? existingData.allowGuestPractice
        : true,
    mockExamLowTimePercent:
      typeof existingData?.mockExamLowTimePercent === 'number'
        ? existingData.mockExamLowTimePercent
        : 20,
    mockExamTimers:
      (existingData?.mockExamTimers as Partial<Record<SubjectId, number>> | undefined) ?? {},
    announcementBanner:
      typeof existingData?.announcementBanner === 'string'
        ? existingData.announcementBanner
        : '',
    hiddenBaselineIds: nextHidden,
  });
}

export async function createCloudBackupRecord(params: {
  label: string;
  totalQuestions: number;
  totalExamSets: number;
  totalTopics: number;
  totalLessons: number;
}): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;
  const id = sanitizeDocId(`bak_${Date.now()}`);
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.backups,
    id,
    {
      id,
      createdBy: user.uid,
      label: params.label.slice(0, 200),
      totalQuestions: Math.max(0, params.totalQuestions),
      totalExamSets: Math.max(0, params.totalExamSets),
      totalTopics: Math.max(0, params.totalTopics),
      totalLessons: Math.max(0, params.totalLessons),
      status: 'completed',
    },
    ['label', 'status'],
  );
}

/**
 * One-click owner tool: Materializes the entire built-in baseline
 * (5 subjects, 17 topics, 51 lessons, 51 examSets, 537 questions + answerKeys + scoringRubrics)
 * into Cloud Firestore in safe 350-op batches.
 */
export async function seedBaselineCurriculumToCloud(
  onProgress?: (percent: number, stageLabel: string) => void,
): Promise<{ totalWritten: number }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    throw new Error('Cần đăng nhập tài khoản Chủ sở hữu để đồng bộ dữ liệu gốc lên Cloud Firestore.');
  }

  type BatchOp = {
    col: string;
    id: string;
    data: Record<string, unknown>;
  };

  const ops: BatchOp[] = [];

  // 1. Subjects
  SUBJECTS.forEach((s, idx) => {
    ops.push({
      col: SHARED_COLLECTIONS.subjects,
      id: sanitizeDocId(s.id, 64),
      data: {
        id: sanitizeDocId(s.id, 64),
        name: s.name.slice(0, 120),
        islandName: s.islandName.slice(0, 120),
        tagline: s.tagline.slice(0, 240),
        description: s.description.slice(0, 600),
        imageUrl: s.imageUrl.slice(0, 500),
        order: idx + 1,
        status: 'published',
      },
    });
  });

  // 2. Topics + default Chapters
  TOPICS.forEach((t) => {
    const chapterId = sanitizeDocId(`ch_${t.id}`);
    ops.push({
      col: SHARED_COLLECTIONS.chapters,
      id: chapterId,
      data: {
        id: chapterId,
        subjectId: sanitizeDocId(t.subjectId, 64),
        title: t.title.slice(0, 200),
        description: t.description.slice(0, 600),
        order: t.order,
        status: 'published',
      },
    });
    ops.push({
      col: SHARED_COLLECTIONS.topics,
      id: sanitizeDocId(t.id),
      data: {
        id: sanitizeDocId(t.id),
        subjectId: sanitizeDocId(t.subjectId, 64),
        chapterId,
        title: t.title.slice(0, 220),
        description: t.description.slice(0, 800),
        order: t.order,
        status: 'published',
      },
    });
  });

  // 3. Lessons + KnowledgeUnits
  LESSONS.forEach((l) => {
    const safeLessonId = sanitizeDocId(l.id);
    const safeTopicId = sanitizeDocId(l.topicId);
    ops.push({
      col: SHARED_COLLECTIONS.lessons,
      id: safeLessonId,
      data: {
        id: safeLessonId,
        subjectId: sanitizeDocId(l.subjectId, 64),
        topicId: safeTopicId,
        chapterId: sanitizeDocId(`ch_${l.topicId}`),
        title: l.title.slice(0, 220),
        summary: l.summary.slice(0, 800),
        estimatedMinutes: Math.max(1, Math.min(300, l.estimatedMinutes || 15)),
        order: l.order,
        status: 'published',
      },
    });

    const kuId = sanitizeDocId(`ku_${l.id}`);
    ops.push({
      col: SHARED_COLLECTIONS.knowledgeUnits,
      id: kuId,
      data: {
        id: kuId,
        subjectId: sanitizeDocId(l.subjectId, 64),
        topicId: safeTopicId,
        lessonId: safeLessonId,
        title: l.title.slice(0, 220),
        description: l.summary.slice(0, 1000),
        order: l.order,
        status: 'published',
      },
    });
  });

  // 4. ExamSets
  EXAMS.forEach((ex, idx) => {
    const qIds = ALL_QUESTIONS.filter((q) => q.examIds.includes(ex.id))
      .map((q) => sanitizeDocId(q.id))
      .slice(0, 100);
    ops.push({
      col: SHARED_COLLECTIONS.examSets,
      id: sanitizeDocId(ex.id),
      data: {
        id: sanitizeDocId(ex.id),
        subjectId: sanitizeDocId(ex.subjectId, 64),
        code: (ex.code || ex.id).slice(0, 64),
        title: ex.title.slice(0, 180),
        description: (ex.description || '').slice(0, 500),
        durationMinutes: Math.max(5, Math.min(180, ex.durationMinutes || 40)),
        difficulty: ex.difficulty === 'nang_cao' ? 'nang_cao' : 'co_ban',
        questionIds: qIds,
        order: idx + 1,
        status: 'published',
      },
    });
  });

  // 5. Questions + AnswerKeys + ScoringRubrics
  ALL_QUESTIONS.forEach((q) => {
    const safeId = sanitizeDocId(q.id);
    ops.push({
      col: SHARED_COLLECTIONS.questions,
      id: safeId,
      data: {
        id: safeId,
        subjectId: sanitizeDocId(q.subjectId, 64),
        topicId: sanitizeDocId(q.topicId),
        lessonId: sanitizeDocId(q.lessonId),
        knowledgeUnitId: sanitizeDocId(`ku_${q.lessonId}`),
        examSetIds: q.examIds.map((eId) => sanitizeDocId(eId)).slice(0, 50),
        type: q.type,
        difficulty: q.difficulty,
        points: Math.max(0.25, Math.min(100, q.points)),
        prompt: q.prompt.slice(0, 4000),
        hints: {
          step1: (q.hints.step1 || '').slice(0, 1000),
          step2: (q.hints.step2 || '').slice(0, 1000),
          step3: (q.hints.step3 || '').slice(0, 1500),
        },
        payload: extractQuestionPayload(q),
        status: 'published',
      },
    });
  });

  const chunkSize = 350;
  let written = 0;
  for (let i = 0; i < ops.length; i += chunkSize) {
    const slice = ops.slice(i, i + chunkSize);
    const batch = writeBatch(db);
    for (const op of slice) {
      const refDoc = doc(db, op.col, op.id);
      batch.set(refDoc, {
        ...stripUndefined(op.data),
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }
    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, slice[0]?.col ?? 'questions');
    }
    written += slice.length;
    if (onProgress) {
      onProgress(
        Math.min(100, Math.round((written / ops.length) * 100)),
        `Đã đồng bộ ${written}/${ops.length} bản ghi lên Cloud Firestore...`,
      );
    }
  }

  return { totalWritten: written };
}

// ============================================================================
// STUDENT CLOUD SYNC (studentAttempts, studentAnswers, studentProgress, achievements)
// ============================================================================
function serializeUserAnswerToMap(ans: UserAnswer): Record<string, unknown> {
  return stripUndefined({ ...ans } as unknown as Record<string, unknown>);
}

export async function syncStudentAttemptAndAnswersToCloud(
  session: SavedSession,
  grades: Record<string, QuestionGradeResult>,
  allCompletedInSubject: SavedSession[],
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) return;

  const attemptId = sanitizeDocId(session.sessionId);

  // 1. /studentAttempts/{attemptId}
  await upsertWithServerTimestamps(
    SHARED_COLLECTIONS.studentAttempts,
    attemptId,
    {
      id: attemptId,
      userId: user.uid,
      studentName: (user.displayName || 'Học sinh').slice(0, 100),
      mode: session.mode,
      studyMode: session.studyMode ?? 'practice',
      subjectId: sanitizeDocId(session.subjectId, 64),
      targetId: sanitizeDocId(session.targetId),
      targetTitle: session.targetTitle.slice(0, 180) || 'Bài luyện tập',
      questionIds: session.questionIds.map((id) => sanitizeDocId(id)).slice(0, 200),
      wrongQuestionIds: session.wrongQuestionIds.map((id) => sanitizeDocId(id)).slice(0, 200),
      score: Math.max(0, Math.min(1000, Number(session.score.toFixed(2)))),
      maxScore: Math.max(0, Math.min(1000, Number(session.maxScore.toFixed(2)))),
      accuracyPercent: Math.max(0, Math.min(100, Math.round(session.accuracyPercent))),
      elapsedSeconds: Math.max(0, Math.min(86400, Math.round(session.elapsedSeconds))),
      status: session.status,
    },
    ['wrongQuestionIds', 'score', 'maxScore', 'accuracyPercent', 'elapsedSeconds', 'status'],
  );

  // 2. /studentAnswers/{attemptId}_{questionId} (prioritize essays & graded answers so teachers can review across devices)
  const answerEntries = Object.entries(session.answers).slice(0, 60);
  for (const [qId, ans] of answerEntries) {
    const safeQId = sanitizeDocId(qId);
    const answerDocId = sanitizeDocId(`${attemptId}_${safeQId}`);
    const g = grades[qId];
    await upsertWithServerTimestamps(
      SHARED_COLLECTIONS.studentAnswers,
      answerDocId,
      {
        id: answerDocId,
        attemptId,
        userId: user.uid,
        questionId: safeQId,
        subjectId: sanitizeDocId(session.subjectId, 64),
        answerPayload: serializeUserAnswerToMap(ans),
        autoScore: Math.max(0, Math.min(100, Number((g?.earnedPoints ?? 0).toFixed(2)))),
        maxPoints: Math.max(0, Math.min(100, Number((g?.maxPoints ?? 1).toFixed(2)))),
        status: ans.kind === 'essay' ? 'submitted' : 'auto_graded',
      },
      ['answerPayload', 'autoScore', 'status'],
    );
  }

  // 3. /studentProgress/{uid}_{subjectId}
  if (session.status === 'completed') {
    const progressId = sanitizeDocId(`${user.uid}_${session.subjectId}`);
    const completedTargetIds = Array.from(
      new Set(allCompletedInSubject.map((s) => sanitizeDocId(s.targetId))),
    ).slice(0, 200);
    const bestPercent = Math.max(
      ...allCompletedInSubject.map((s) => s.accuracyPercent),
      session.accuracyPercent,
    );

    await upsertWithServerTimestamps(
      SHARED_COLLECTIONS.studentProgress,
      progressId,
      {
        id: progressId,
        userId: user.uid,
        subjectId: sanitizeDocId(session.subjectId, 64),
        completedTargetIds,
        bestPercent: Math.max(0, Math.min(100, Math.round(bestPercent))),
        totalAttempts: Math.max(1, allCompletedInSubject.length),
        status: 'active',
      },
      ['completedTargetIds', 'bestPercent', 'totalAttempts'],
    );

    // 4. /achievements/{uid}_{code} (Unlock milestones)
    const milestones: { code: string; title: string; description: string }[] = [];
    if (allCompletedInSubject.length >= 1) {
      milestones.push({
        code: `first_${session.subjectId}`,
        title: 'Khởi hành chinh phục đảo tri thức',
        description: `Hoàn thành bài đầu tiên ở môn ${session.subjectId}.`,
      });
    }
    if (session.accuracyPercent === 100 && session.maxScore > 0) {
      milestones.push({
        code: `perfect_${session.subjectId}`,
        title: 'Điểm tuyệt đối 100%',
        description: `Đạt 100% chính xác ở bài "${session.targetTitle}".`,
      });
    }
    if (session.studyMode === 'mock_exam') {
      milestones.push({
        code: `mock_arena_${session.subjectId}`,
        title: 'Chiến binh Đấu trường thi thử',
        description: `Hoàn thành lượt thi thử tính giờ "${session.targetTitle}".`,
      });
    }

    for (const m of milestones) {
      const achId = sanitizeDocId(`${user.uid}_${m.code}`);
      const achRef = doc(db, SHARED_COLLECTIONS.achievements, achId);
      try {
        const snap = await getDoc(achRef);
        if (!snap.exists()) {
          await setDoc(achRef, {
            id: achId,
            userId: user.uid,
            subjectId: sanitizeDocId(session.subjectId, 64),
            code: m.code.slice(0, 64),
            title: m.title.slice(0, 160),
            description: m.description.slice(0, 400),
            status: 'unlocked',
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error) {
        handleFirestoreError(
          error,
          OperationType.CREATE,
          `${SHARED_COLLECTIONS.achievements}/${achId}`,
        );
      }
    }
  }
}

export async function fetchStudentAchievements(): Promise<AchievementRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = SHARED_COLLECTIONS.achievements;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', user.uid),
      limit(50),
    );
    const { getDocs } = await import('firebase/firestore');
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        userId: String(data.userId || user.uid),
        subjectId: typeof data.subjectId === 'string' ? (data.subjectId as SubjectId) : undefined,
        code: String(data.code || ''),
        title: String(data.title || ''),
        description: typeof data.description === 'string' ? data.description : undefined,
        status: (data.status as AchievementRecord['status']) || 'unlocked',
        createdAtIso: timestampToIso(data.createdAt),
        updatedAtIso: timestampToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function fetchStudentProgressDocs(): Promise<StudentProgressRecord[]> {
  const user = auth.currentUser;
  if (!user) return [];
  const path = SHARED_COLLECTIONS.studentProgress;
  try {
    const q = query(
      collection(db, path),
      where('userId', '==', user.uid),
      limit(20),
    );
    const { getDocs } = await import('firebase/firestore');
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: String(data.id || d.id),
        userId: String(data.userId || user.uid),
        subjectId: data.subjectId as SubjectId,
        completedTargetIds: Array.isArray(data.completedTargetIds)
          ? (data.completedTargetIds as string[])
          : [],
        bestPercent: Number(data.bestPercent ?? 0),
        totalAttempts: Number(data.totalAttempts ?? 0),
        status: (data.status as StudentProgressRecord['status']) || 'active',
        createdAtIso: timestampToIso(data.createdAt),
        updatedAtIso: timestampToIso(data.updatedAt),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}
