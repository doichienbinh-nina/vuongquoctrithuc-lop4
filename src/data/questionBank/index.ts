import { ExamMeta, LessonMeta, Question, SubjectId, TopicMeta } from '../../types/curriculum';
import { EXAMS, LESSONS, TOPICS } from '../curriculumMeta';
import { TOAN_PDF_QUESTIONS } from './imported/toanPdfBank';
import { TIENG_VIET_PDF_QUESTIONS } from './imported/tiengVietPdfBank';
import { KHOA_HOC_PDF_QUESTIONS } from './imported/khoaHocPdfBank';
import { LICH_SU_PDF_QUESTIONS } from './imported/lichSuPdfBank';
import { CONG_NGHE_PDF_QUESTIONS } from './imported/congNghePdfBank';

export const ALL_QUESTIONS: Question[] = [
  ...TOAN_PDF_QUESTIONS,
  ...TIENG_VIET_PDF_QUESTIONS,
  ...KHOA_HOC_PDF_QUESTIONS,
  ...LICH_SU_PDF_QUESTIONS,
  ...CONG_NGHE_PDF_QUESTIONS,
];

export const QUESTION_MAP: Record<string, Question> = ALL_QUESTIONS.reduce(
  (acc, q) => {
    acc[q.id] = q;
    return acc;
  },
  {} as Record<string, Question>,
);

export function getQuestionsBySubject(subjectId: SubjectId): Question[] {
  return ALL_QUESTIONS.filter((q) => q.subjectId === subjectId);
}

export function getQuestionsByExam(examId: string): Question[] {
  return ALL_QUESTIONS.filter((q) => q.examIds.includes(examId));
}

export function getQuestionsByTopic(topicId: string): Question[] {
  return ALL_QUESTIONS.filter((q) => q.topicId === topicId);
}

export function getQuestionsByLesson(lessonId: string): Question[] {
  return ALL_QUESTIONS.filter((q) => q.lessonId === lessonId);
}

export function getTopicsBySubject(subjectId: SubjectId): TopicMeta[] {
  return TOPICS.filter((t) => t.subjectId === subjectId).sort((a, b) => a.order - b.order);
}

export function getLessonsByTopic(topicId: string): LessonMeta[] {
  return LESSONS.filter((l) => l.topicId === topicId).sort((a, b) => a.order - b.order);
}

export function getLessonsBySubject(subjectId: SubjectId): LessonMeta[] {
  return LESSONS.filter((l) => l.subjectId === subjectId).sort((a, b) => a.order - b.order);
}

export function getExamsBySubject(subjectId: SubjectId): ExamMeta[] {
  return EXAMS.filter((e) => e.subjectId === subjectId);
}

export function getQuestionTypeLabel(type: Question['type']): string {
  switch (type) {
    case 'multiple_choice':
      return 'Trắc nghiệm';
    case 'multi_part_choice':
      return 'Đúng / Sai từng ý';
    case 'vertical_math':
      return 'Đặt tính rồi tính';
    case 'convenient_calc':
      return 'Tự luận toán';
    case 'drag_drop':
      return 'Kéo thả phân loại';
    case 'word_problem':
      return 'Toán có lời văn';
    case 'essay':
      return 'Tự luận';
  }
}

export function getDifficultyLabel(diff: Question['difficulty']): string {
  switch (diff) {
    case 'co_ban':
      return 'Cơ bản';
    case 'van_dung':
      return 'Vận dụng';
    case 'nang_cao':
      return 'Nâng cao';
  }
}
