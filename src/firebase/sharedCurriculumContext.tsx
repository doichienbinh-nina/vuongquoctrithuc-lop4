import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import { EXAMS, LESSONS, TOPICS } from '../data/curriculumMeta';
import { ALL_QUESTIONS } from '../data/questionBank';
import { SUBJECTS } from '../data/subjects';
import {
  ExamMeta,
  LessonMeta,
  Question,
  SubjectId,
  SubjectMeta,
  TopicMeta,
} from '../types/curriculum';
import { MockExamTimerConfig } from './progressService';
import {
  PublishedCloudSnapshot,
  questionRecordToQuestion,
  subscribePublishedCurriculum,
} from './sharedDbService';
import {
  AnswerKeyRecord,
  AppSettingsRecord,
  ChapterRecord,
  KnowledgeUnitRecord,
  MediaAssetRecord,
  ScoringRubricRecord,
} from './sharedDbTypes';

interface SharedCurriculumContextValue {
  isCloudLoading: boolean;
  isFullCloudBankSeeded: boolean;
  cloudCounts: {
    subjects: number;
    chapters: number;
    topics: number;
    lessons: number;
    knowledgeUnits: number;
    examSets: number;
    questions: number;
    answerKeys: number;
    scoringRubrics: number;
    mediaAssets: number;
  };
  subjects: SubjectMeta[];
  subjectMap: Record<SubjectId, SubjectMeta>;
  chapters: ChapterRecord[];
  topics: TopicMeta[];
  lessons: LessonMeta[];
  knowledgeUnits: KnowledgeUnitRecord[];
  exams: ExamMeta[];
  questions: Question[];
  questionMap: Record<string, Question>;
  answerKeysByQuestionId: Record<string, AnswerKeyRecord>;
  rubricsByQuestionId: Record<string, ScoringRubricRecord>;
  mediaAssets: MediaAssetRecord[];
  appSettings: AppSettingsRecord | null;
  cloudMockTimerConfig: MockExamTimerConfig;
  getSubjectMetaById: (subjectId: SubjectId) => SubjectMeta;
  getExamsBySubject: (subjectId: SubjectId) => ExamMeta[];
  getTopicsBySubject: (subjectId: SubjectId) => TopicMeta[];
  getLessonsByTopic: (topicId: string) => LessonMeta[];
  getLessonsBySubject: (subjectId: SubjectId) => LessonMeta[];
  getQuestionsBySubject: (subjectId: SubjectId) => Question[];
  getQuestionsByExam: (examId: string) => Question[];
  getQuestionsByTopic: (topicId: string) => Question[];
  getQuestionsByLesson: (lessonId: string) => Question[];
}

const SharedCurriculumContext = createContext<SharedCurriculumContextValue | null>(null);

const EMPTY_SNAPSHOT: PublishedCloudSnapshot = {
  subjects: [],
  chapters: [],
  topics: [],
  lessons: [],
  knowledgeUnits: [],
  examSets: [],
  questions: [],
  answerKeys: [],
  scoringRubrics: [],
  mediaAssets: [],
  appSettings: null,
};

export const SharedCurriculumProvider: React.FC<{ children: React.ReactNode }> = ({
  children,
}) => {
  const [cloud, setCloud] = useState<PublishedCloudSnapshot>(EMPTY_SNAPSHOT);
  const [isCloudLoading, setIsCloudLoading] = useState(true);

  useEffect(() => {
    const unsub = subscribePublishedCurriculum(
      (partial) => {
        setCloud((prev) => ({ ...prev, ...partial }));
      },
      () => setIsCloudLoading(false),
    );
    return unsub;
  }, []);

  const value = useMemo<SharedCurriculumContextValue>(() => {
    // Once the baseline has been seeded into Cloud Firestore, published Firestore docs act as sole truth.
    const isFullCloudBankSeeded =
      cloud.subjects.length >= SUBJECTS.length &&
      cloud.examSets.length >= EXAMS.length &&
      cloud.questions.length >= ALL_QUESTIONS.length;

    // 1. Subjects merged by ID
    const subjectById = new Map<SubjectId, SubjectMeta>();
    for (const s of SUBJECTS) {
      subjectById.set(s.id, s);
    }
    for (const cs of cloud.subjects) {
      const existing = subjectById.get(cs.id);
      if (existing) {
        subjectById.set(cs.id, {
          ...existing,
          name: cs.name || existing.name,
          islandName: cs.islandName || existing.islandName,
          tagline: cs.tagline ?? existing.tagline,
          description: cs.description ?? existing.description,
          imageUrl: cs.imageUrl || existing.imageUrl,
        });
      }
    }
    const subjects = Array.from(subjectById.values());
    const subjectMap = subjects.reduce(
      (acc, s) => {
        acc[s.id] = s;
        return acc;
      },
      {} as Record<SubjectId, SubjectMeta>,
    );

    // 2. Topics merged by ID
    const topicById = new Map<string, TopicMeta>();
    if (!isFullCloudBankSeeded) {
      for (const t of TOPICS) topicById.set(t.id, t);
    }
    for (const ct of cloud.topics) {
      topicById.set(ct.id, {
        id: ct.id,
        subjectId: ct.subjectId,
        title: ct.title,
        description: ct.description ?? '',
        order: ct.order,
      });
    }
    const topics = Array.from(topicById.values()).sort((a, b) => a.order - b.order);

    // 3. Lessons merged by ID
    const lessonById = new Map<string, LessonMeta>();
    if (!isFullCloudBankSeeded) {
      for (const l of LESSONS) lessonById.set(l.id, l);
    }
    for (const cl of cloud.lessons) {
      lessonById.set(cl.id, {
        id: cl.id,
        subjectId: cl.subjectId,
        topicId: cl.topicId,
        title: cl.title,
        summary: cl.summary ?? '',
        estimatedMinutes: cl.estimatedMinutes,
        order: cl.order,
      });
    }
    const lessons = Array.from(lessonById.values()).sort((a, b) => a.order - b.order);

    // 4. ExamSets merged by ID (any newly published cloud exam appears immediately across devices!)
    const examById = new Map<string, ExamMeta>();
    if (!isFullCloudBankSeeded) {
      for (const ex of EXAMS) examById.set(ex.id, ex);
    }
    for (const ce of cloud.examSets) {
      examById.set(ce.id, {
        id: ce.id,
        subjectId: ce.subjectId,
        code: ce.code,
        title: ce.title,
        durationMinutes: ce.durationMinutes,
        description: ce.description ?? '',
        difficulty: ce.difficulty,
      });
    }
    const exams = Array.from(examById.values());

    // 5. AnswerKeys & ScoringRubrics indexed by questionId
    const answerKeysByQuestionId: Record<string, AnswerKeyRecord> = {};
    for (const ak of cloud.answerKeys) {
      answerKeysByQuestionId[ak.questionId] = ak;
    }
    const rubricsByQuestionId: Record<string, ScoringRubricRecord> = {};
    for (const rb of cloud.scoringRubrics) {
      rubricsByQuestionId[rb.questionId] = rb;
    }

    // 6. Questions merged by ID (with cloud AnswerKeys & ScoringRubrics applied)
    const questionById = new Map<string, Question>();
    if (!isFullCloudBankSeeded) {
      for (const q of ALL_QUESTIONS) questionById.set(q.id, q);
    }
    for (const cq of cloud.questions) {
      const hydrated = questionRecordToQuestion(cq);
      const ak = answerKeysByQuestionId[hydrated.id];
      const rb = rubricsByQuestionId[hydrated.id];
      const merged: Question = {
        ...hydrated,
        points: rb?.maxPoints ?? hydrated.points,
        hints: ak?.hints ? { ...hydrated.hints, ...ak.hints } : hydrated.hints,
      };
      questionById.set(merged.id, merged);
    }
    const questions = Array.from(questionById.values());
    const questionMap = questions.reduce<Record<string, Question>>((acc, q) => {
      acc[q.id] = q;
      return acc;
    }, {});

    // 7. Cloud examSet -> questionIds index (supports linking via either examSet.questionIds or question.examIds)
    const cloudExamQuestionIdMap = new Map<string, string[]>();
    for (const ce of cloud.examSets) {
      if (ce.questionIds && ce.questionIds.length > 0) {
        cloudExamQuestionIdMap.set(ce.id, ce.questionIds);
      }
    }

    const cloudMockTimerConfig: MockExamTimerConfig = cloud.appSettings?.mockExamTimers ?? {};

    const getSubjectMetaById = (subjectId: SubjectId): SubjectMeta =>
      subjectMap[subjectId] ?? subjects[0] ?? SUBJECTS[0];

    const getExamsBySubject = (subjectId: SubjectId): ExamMeta[] =>
      exams.filter((e) => e.subjectId === subjectId);

    const getTopicsBySubject = (subjectId: SubjectId): TopicMeta[] =>
      topics.filter((t) => t.subjectId === subjectId).sort((a, b) => a.order - b.order);

    const getLessonsByTopic = (topicId: string): LessonMeta[] =>
      lessons.filter((l) => l.topicId === topicId).sort((a, b) => a.order - b.order);

    const getLessonsBySubject = (subjectId: SubjectId): LessonMeta[] =>
      lessons.filter((l) => l.subjectId === subjectId).sort((a, b) => a.order - b.order);

    const getQuestionsBySubject = (subjectId: SubjectId): Question[] =>
      questions.filter((q) => q.subjectId === subjectId);

    const getQuestionsByExam = (examId: string): Question[] => {
      const explicitIds = cloudExamQuestionIdMap.get(examId);
      const byTag = questions.filter((q) => q.examIds.includes(examId));
      if (!explicitIds || explicitIds.length === 0) return byTag;

      const seen = new Set<string>();
      const ordered: Question[] = [];
      for (const id of explicitIds) {
        const q = questionMap[id];
        if (q && !seen.has(q.id)) {
          seen.add(q.id);
          ordered.push(q);
        }
      }
      for (const q of byTag) {
        if (!seen.has(q.id)) {
          seen.add(q.id);
          ordered.push(q);
        }
      }
      return ordered;
    };

    const getQuestionsByTopic = (topicId: string): Question[] =>
      questions.filter((q) => q.topicId === topicId);

    const getQuestionsByLesson = (lessonId: string): Question[] =>
      questions.filter((q) => q.lessonId === lessonId);

    return {
      isCloudLoading,
      isFullCloudBankSeeded,
      cloudCounts: {
        subjects: cloud.subjects.length,
        chapters: cloud.chapters.length,
        topics: cloud.topics.length,
        lessons: cloud.lessons.length,
        knowledgeUnits: cloud.knowledgeUnits.length,
        examSets: cloud.examSets.length,
        questions: cloud.questions.length,
        answerKeys: cloud.answerKeys.length,
        scoringRubrics: cloud.scoringRubrics.length,
        mediaAssets: cloud.mediaAssets.length,
      },
      subjects,
      subjectMap,
      chapters: cloud.chapters,
      topics,
      lessons,
      knowledgeUnits: cloud.knowledgeUnits,
      exams,
      questions,
      questionMap,
      answerKeysByQuestionId,
      rubricsByQuestionId,
      mediaAssets: cloud.mediaAssets,
      appSettings: cloud.appSettings,
      cloudMockTimerConfig,
      getSubjectMetaById,
      getExamsBySubject,
      getTopicsBySubject,
      getLessonsByTopic,
      getLessonsBySubject,
      getQuestionsBySubject,
      getQuestionsByExam,
      getQuestionsByTopic,
      getQuestionsByLesson,
    };
  }, [cloud, isCloudLoading]);

  return (
    <SharedCurriculumContext.Provider value={value}>
      {children}
    </SharedCurriculumContext.Provider>
  );
};

export function useSharedCurriculum(): SharedCurriculumContextValue {
  const ctx = useContext(SharedCurriculumContext);
  if (!ctx) {
    throw new Error('useSharedCurriculum must be used inside SharedCurriculumProvider');
  }
  return ctx;
}
