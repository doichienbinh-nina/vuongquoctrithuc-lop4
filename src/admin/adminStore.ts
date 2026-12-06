import { EXAMS, LESSONS, TOPICS } from '../data/curriculumMeta';
import { ALL_QUESTIONS } from '../data/questionBank';
import { SUBJECTS } from '../data/subjects';
import {
  AdminCloudCollections,
  questionRecordToQuestion,
} from '../firebase/sharedDbService';
import { AppSettingsRecord } from '../firebase/sharedDbTypes';
import { ExamMeta, LessonMeta, Question, SubjectMeta, TopicMeta } from '../types/curriculum';
import {
  AdminActivityLog,
  AdminCmsState,
  AdminEffectiveData,
  AdminSystemSettings,
  AuditIssue,
  EssayManualGrade,
  ModerationRecord,
} from './adminTypes';

export const DEFAULT_SYSTEM_SETTINGS: AdminSystemSettings = {
  appDisplayName: 'Vương Quốc Tri Thức',
  defaultShuffleOptions: true,
  defaultSoundEnabled: true,
  allowGuestPractice: true,
  mockExamLowTimePercent: 20,
  announcementBanner: '',
};

export function createDefaultAdminCmsState(): AdminCmsState {
  return {
    version: 2,
    subjectOverrides: {},
    examOverrides: {},
    customExams: [],
    topicOverrides: {},
    customTopics: [],
    lessonOverrides: {},
    customLessons: [],
    questionOverrides: {},
    customQuestions: [],
    deletedQuestionIds: [],
    moderationMap: {},
    essayGrades: {},
    activityLogs: [],
    systemSettings: { ...DEFAULT_SYSTEM_SETTINGS },
  };
}

/**
 * Build AdminEffectiveData directly from Cloud Firestore shared collections
 * (merged by unique ID with the built-in 537-question baseline — NO LocalStorage primary DB).
 */
export function buildEffectiveAdminDataFromCloud(
  cloud: AdminCloudCollections,
  appSettings: AppSettingsRecord | null,
): { cms: AdminCmsState; data: AdminEffectiveData } {
  // 1. Subjects merged by ID
  const subjectMap = new Map<string, SubjectMeta & { enabled: boolean }>();
  for (const s of SUBJECTS) {
    subjectMap.set(s.id, { ...s, enabled: true });
  }
  for (const cs of cloud.allSubjects) {
    const base = subjectMap.get(cs.id);
    if (base) {
      subjectMap.set(cs.id, {
        ...base,
        name: cs.name || base.name,
        islandName: cs.islandName || base.islandName,
        tagline: cs.tagline ?? base.tagline,
        description: cs.description ?? base.description,
        imageUrl: cs.imageUrl || base.imageUrl,
        enabled: cs.status === 'published',
      });
    }
  }
  const subjects = Array.from(subjectMap.values());

  // 2. Exams merged by ID
  const examMap = new Map<string, ExamMeta & { published: boolean }>();
  for (const ex of EXAMS) {
    examMap.set(ex.id, { ...ex, published: true });
  }
  for (const ce of cloud.allExamSets) {
    examMap.set(ce.id, {
      id: ce.id,
      subjectId: ce.subjectId,
      code: ce.code,
      title: ce.title,
      durationMinutes: ce.durationMinutes,
      description: ce.description ?? '',
      difficulty: ce.difficulty,
      published: ce.status === 'published',
    });
  }
  const exams = Array.from(examMap.values());

  // 3. Topics merged by ID
  const topicMap = new Map<string, TopicMeta>();
  for (const t of TOPICS) topicMap.set(t.id, t);
  for (const ct of cloud.allTopics) {
    if (ct.status === 'archived') {
      topicMap.delete(ct.id);
    } else {
      topicMap.set(ct.id, {
        id: ct.id,
        subjectId: ct.subjectId,
        title: ct.title,
        description: ct.description ?? '',
        order: ct.order,
      });
    }
  }
  const topics = Array.from(topicMap.values()).sort((a, b) => a.order - b.order);

  // 4. Lessons merged by ID
  const lessonMap = new Map<string, LessonMeta>();
  for (const l of LESSONS) lessonMap.set(l.id, l);
  for (const cl of cloud.allLessons) {
    if (cl.status === 'archived') {
      lessonMap.delete(cl.id);
    } else {
      lessonMap.set(cl.id, {
        id: cl.id,
        subjectId: cl.subjectId,
        topicId: cl.topicId,
        title: cl.title,
        summary: cl.summary ?? '',
        estimatedMinutes: cl.estimatedMinutes,
        order: cl.order,
      });
    }
  }
  const lessons = Array.from(lessonMap.values()).sort((a, b) => a.order - b.order);

  // 5. Questions merged by ID
  const questionMap = new Map<string, Question>();
  const builtInIds = new Set(ALL_QUESTIONS.map((q) => q.id));
  for (const q of ALL_QUESTIONS) questionMap.set(q.id, q);

  const customQuestions: Question[] = [];
  const deletedQuestionIds: string[] = [];

  for (const cq of cloud.allQuestions) {
    if (cq.status === 'archived') {
      questionMap.delete(cq.id);
      deletedQuestionIds.push(cq.id);
    } else {
      const hydrated = questionRecordToQuestion(cq);
      questionMap.set(hydrated.id, hydrated);
      if (!builtInIds.has(hydrated.id)) {
        customQuestions.push(hydrated);
      }
    }
  }
  const questions = Array.from(questionMap.values());

  // 6. Moderation map from /reviewQueue
  const moderationMap: Record<string, ModerationRecord> = {};
  for (const rq of cloud.reviewQueue) {
    moderationMap[rq.questionId] = {
      status: rq.status,
      note: rq.note,
      updatedAtIso: rq.updatedAtIso,
      reviewerEmail: rq.reviewerEmail,
    };
  }

  // 7. Essay manual grades from /studentAnswers
  const essayGrades: Record<string, EssayManualGrade> = {};
  for (const sa of cloud.studentAnswers) {
    if (sa.status === 'teacher_graded' && typeof sa.teacherEarnedPoints === 'number') {
      const key = `${sa.attemptId}__${sa.questionId}`;
      essayGrades[key] = {
        sessionId: sa.attemptId,
        questionId: sa.questionId,
        earnedPoints: sa.teacherEarnedPoints,
        maxPoints: sa.maxPoints,
        teacherFeedback: sa.teacherFeedback ?? '',
        gradedAtIso: sa.updatedAtIso,
        graderEmail: sa.gradedBy,
      };
    }
  }

  // 8. Activity logs from /adminLogs
  const activityLogs: AdminActivityLog[] = cloud.adminLogs.map((l) => ({
    id: l.id,
    timestampIso: l.createdAtIso,
    actorEmail: l.actorEmail,
    section: l.section,
    action: l.action,
    detail: l.detail,
  }));

  // 9. System settings from /appSettings/global
  const systemSettings: AdminSystemSettings = appSettings
    ? {
        appDisplayName: appSettings.appDisplayName,
        defaultShuffleOptions: appSettings.defaultShuffleOptions,
        defaultSoundEnabled: appSettings.defaultSoundEnabled,
        allowGuestPractice: appSettings.allowGuestPractice,
        mockExamLowTimePercent: appSettings.mockExamLowTimePercent,
        announcementBanner: appSettings.announcementBanner ?? '',
      }
    : { ...DEFAULT_SYSTEM_SETTINGS };

  const cms: AdminCmsState = {
    version: 2,
    subjectOverrides: {},
    examOverrides: {},
    customExams: cloud.allExamSets
      .filter((e) => !EXAMS.some((base) => base.id === e.id))
      .map((ce) => ({
        id: ce.id,
        subjectId: ce.subjectId,
        code: ce.code,
        title: ce.title,
        durationMinutes: ce.durationMinutes,
        description: ce.description ?? '',
        difficulty: ce.difficulty,
      })),
    topicOverrides: {},
    customTopics: [],
    lessonOverrides: {},
    customLessons: [],
    questionOverrides: {},
    customQuestions,
    deletedQuestionIds,
    moderationMap,
    essayGrades,
    activityLogs,
    systemSettings,
  };

  return {
    cms,
    data: {
      subjects,
      exams,
      topics,
      lessons,
      questions,
      moderationMap,
    },
  };
}

const FORBIDDEN_PATTERN =
  /TH Võ Văn Tần|GDPT 2018|Ma trận 10 điểm|Đề chính thức HKI|Đề thi chính thức|\(Mã đề/i;

export function runQuestionBankAudit(data: AdminEffectiveData): AuditIssue[] {
  const issues: AuditIssue[] = [];

  for (const q of data.questions) {
    if (/^\s*[:;.\-–—]/.test(q.prompt)) {
      issues.push({
        id: `punct_${q.id}`,
        severity: 'error',
        category: 'Định dạng câu hỏi',
        targetId: q.id,
        subjectId: q.subjectId,
        questionId: q.id,
        message: 'Câu hỏi bị dư dấu câu ở đầu dòng.',
      });
    }

    if (FORBIDDEN_PATTERN.test(q.prompt)) {
      issues.push({
        id: `forbidden_${q.id}`,
        severity: 'error',
        category: 'Nội dung cần rà soát',
        targetId: q.id,
        subjectId: q.subjectId,
        questionId: q.id,
        message: 'Nội dung câu hỏi chứa cụm từ tiêu đề đề thi trường hoặc mã đề cần lược bỏ.',
      });
    }

    if (
      !q.hints.step1?.trim() ||
      !q.hints.step2?.trim() ||
      !q.hints.step3?.trim() ||
      q.hints.step3.trim().length < 10
    ) {
      issues.push({
        id: `hint_${q.id}`,
        severity: 'warning',
        category: 'Lời giải 3 bước',
        targetId: q.id,
        subjectId: q.subjectId,
        questionId: q.id,
        message: 'Hướng dẫn giải 3 bước còn thiếu hoặc quá ngắn.',
      });
    }

    if (q.points <= 0) {
      issues.push({
        id: `pts_${q.id}`,
        severity: 'error',
        category: 'Thang điểm',
        targetId: q.id,
        subjectId: q.subjectId,
        questionId: q.id,
        message: 'Điểm số câu hỏi phải lớn hơn 0.',
      });
    }

    if (q.type === 'multiple_choice') {
      const hasCorrect = q.options.some((o) => o.id === q.correctOptionId);
      if (!hasCorrect) {
        issues.push({
          id: `mc_correct_${q.id}`,
          severity: 'error',
          category: 'Đáp án trắc nghiệm',
          targetId: q.id,
          subjectId: q.subjectId,
          questionId: q.id,
          message: 'Không tìm thấy đáp án đúng trùng khớp trong danh sách lựa chọn.',
        });
      }
      const texts = q.options.map((o) => o.text.trim().toLowerCase());
      if (new Set(texts).size < texts.length) {
        issues.push({
          id: `mc_dup_${q.id}`,
          severity: 'warning',
          category: 'Đáp án trắc nghiệm',
          targetId: q.id,
          subjectId: q.subjectId,
          questionId: q.id,
          message: 'Có hai phương án trắc nghiệm bị trùng nội dung.',
        });
      }
    }
  }

  for (const exam of data.exams) {
    const examQs = data.questions.filter((q) => q.examIds.includes(exam.id));
    if (examQs.length === 0) {
      issues.push({
        id: `exam_empty_${exam.id}`,
        severity: 'warning',
        category: 'Cấu trúc bộ đề',
        targetId: exam.id,
        subjectId: exam.subjectId,
        message: `${exam.title} chưa có câu hỏi nào.`,
      });
    } else {
      const sumPts = Math.round(examQs.reduce((s, q) => s + q.points, 0) * 100) / 100;
      if (Math.abs(sumPts - 10) > 0.01) {
        issues.push({
          id: `exam_score_${exam.id}`,
          severity: 'warning',
          category: 'Thang điểm bộ đề',
          targetId: exam.id,
          subjectId: exam.subjectId,
          message: `${exam.title} hiện có tổng điểm ${sumPts}đ (khác mốc chuẩn 10đ).`,
        });
      }
    }
  }

  for (const lesson of data.lessons) {
    const count = data.questions.filter((q) => q.lessonId === lesson.id).length;
    if (count === 0) {
      issues.push({
        id: `lesson_empty_${lesson.id}`,
        severity: 'warning',
        category: 'Độ phủ bài học',
        targetId: lesson.id,
        subjectId: lesson.subjectId,
        message: `Bài học "${lesson.title}" chưa có câu hỏi nào.`,
      });
    }
  }

  return issues;
}
