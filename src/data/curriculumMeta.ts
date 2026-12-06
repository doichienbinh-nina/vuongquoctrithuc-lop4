import { ExamMeta, LessonMeta, TopicMeta } from '../types/curriculum';
import { IMPORTED_EXAMS, IMPORTED_LESSONS, IMPORTED_TOPICS } from './importedCurriculumMeta';

export const TOPICS: TopicMeta[] = [...IMPORTED_TOPICS];

export const LESSONS: LessonMeta[] = [...IMPORTED_LESSONS];

export const EXAMS: ExamMeta[] = [...IMPORTED_EXAMS];
