import { EXAMS, LESSONS, TOPICS } from '../data/curriculumMeta';
import { ALL_QUESTIONS } from '../data/questionBank';
import { SUBJECTS } from '../data/subjects';
import { Question } from '../types/curriculum';
import {
  AdminActivityLog,
  AdminCmsState,
  AdminEffectiveData,
  AdminSystemSettings,
  AuditIssue,
} from './adminTypes';

const ADMIN_CMS_KEY = 'vqtt_admin_cms_v1';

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
    version: 1,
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

export function loadAdminCmsState(): AdminCmsState {
  try {
    const raw = localStorage.getItem(ADMIN_CMS_KEY);
    if (!raw) return createDefaultAdminCmsState();
    const parsed = JSON.parse(raw) as Partial<AdminCmsState>;
    return {
      ...createDefaultAdminCmsState(),
      ...parsed,
      systemSettings: {
        ...DEFAULT_SYSTEM_SETTINGS,
        ...(parsed.systemSettings ?? {}),
      },
    };
  } catch {
    return createDefaultAdminCmsState();
  }
}

export function saveAdminCmsState(state: AdminCmsState): void {
  try {
    localStorage.setItem(ADMIN_CMS_KEY, JSON.stringify(state));
  } catch (err) {
    console.warn('Unable to persist admin CMS state locally:', err);
  }
}

export function appendActivityLog(
  state: AdminCmsState,
  actorEmail: string,
  section: string,
  action: string,
  detail: string,
): AdminActivityLog[] {
  const entry: AdminActivityLog = {
    id: `log_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    timestampIso: new Date().toISOString(),
    actorEmail,
    section,
    action,
    detail,
  };
  return [entry, ...state.activityLogs].slice(0, 200);
}

export function buildEffectiveAdminData(cms: AdminCmsState): AdminEffectiveData {
  const subjects = SUBJECTS.map((s) => {
    const ov = cms.subjectOverrides[s.id];
    return {
      ...s,
      name: ov?.name ?? s.name,
      islandName: ov?.islandName ?? s.islandName,
      tagline: ov?.tagline ?? s.tagline,
      description: ov?.description ?? s.description,
      enabled: ov?.enabled ?? true,
    };
  });

  const exams = [...EXAMS, ...cms.customExams].map((ex) => {
    const ov = cms.examOverrides[ex.id];
    return {
      ...ex,
      title: ov?.title ?? ex.title,
      durationMinutes: ov?.durationMinutes ?? ex.durationMinutes,
      published: ov?.published ?? true,
    };
  });

  const topics = [...TOPICS, ...cms.customTopics]
    .map((t) => {
      const ov = cms.topicOverrides[t.id];
      return {
        ...t,
        title: ov?.title ?? t.title,
        description: ov?.description ?? t.description,
        order: ov?.order ?? t.order,
      };
    })
    .sort((a, b) => a.order - b.order);

  const lessons = [...LESSONS, ...cms.customLessons]
    .map((l) => {
      const ov = cms.lessonOverrides[l.id];
      return {
        ...l,
        title: ov?.title ?? l.title,
        summary: ov?.summary ?? l.summary,
        order: ov?.order ?? l.order,
      };
    })
    .sort((a, b) => a.order - b.order);

  const deletedSet = new Set(cms.deletedQuestionIds);
  const questions: Question[] = [...ALL_QUESTIONS, ...cms.customQuestions]
    .filter((q) => !deletedSet.has(q.id))
    .map((q) => {
      const ov = cms.questionOverrides[q.id];
      if (!ov) return q;
      return {
        ...q,
        ...ov,
        hints: {
          ...q.hints,
          ...(ov.hints ?? {}),
        },
      } as Question;
    });

  return {
    subjects,
    exams,
    topics,
    lessons,
    questions,
    moderationMap: cms.moderationMap,
  };
}

const FORBIDDEN_PATTERN =
  /TH Võ Văn Tần|GDPT 2018|Ma trận 10 điểm|Đề chính thức HKI|Đề thi chính thức|\(Mã đề/i;

export function runQuestionBankAudit(data: AdminEffectiveData): AuditIssue[] {
  const issues: AuditIssue[] = [];

  // 1. Per-question validation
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

  // 2. Exam score sum check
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

  // 3. Lessons with 0 questions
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
