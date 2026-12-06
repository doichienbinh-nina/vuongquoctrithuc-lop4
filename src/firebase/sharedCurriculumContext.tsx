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

    const hidden = cloud.appSettings?.hiddenBaselineIds;
    const hiddenSubjects = new Set(hidden?.subjects ?? []);
    const hiddenTopics = new Set(hidden?.topics ?? []);
    const hiddenLessons = new Set(hidden?.lessons ?? []);
    const hiddenExams = new Set(hidden?.exams ?? []);
    const hiddenQuestions = new Set(hidden?.questions ?? []);

    // 1. Subjects merged by ID (supports editing, hiding, deleting, AND newly added custom subjects!)
    const subjectById = new Map<SubjectId, SubjectMeta>();
    for (const s of SUBJECTS) {
      if (!hiddenSubjects.has(s.id)) {
        subjectById.set(s.id, s);
      }
    }
    const fallbackAccentPalettes = [
      {
        accentHex: '#0284C7',
        accentBgClass: 'bg-sky-600',
        accentTextClass: 'text-sky-700',
        accentBorderClass: 'border-sky-300',
        accentSoftBgClass: 'bg-sky-50',
        shadowHex: '#0369A1',
      },
      {
        accentHex: '#059669',
        accentBgClass: 'bg-emerald-600',
        accentTextClass: 'text-emerald-700',
        accentBorderClass: 'border-emerald-300',
        accentSoftBgClass: 'bg-emerald-50',
        shadowHex: '#047857',
      },
      {
        accentHex: '#7C3AED',
        accentBgClass: 'bg-violet-600',
        accentTextClass: 'text-violet-700',
        accentBorderClass: 'border-violet-300',
        accentSoftBgClass: 'bg-violet-50',
        shadowHex: '#6D28D9',
      },
    ];
    let customSubjIdx = 0;
    for (const cs of cloud.subjects) {
      if (hiddenSubjects.has(cs.id)) continue;
      const existing = SUBJECTS.find((s) => s.id === cs.id);
      if (existing) {
        subjectById.set(cs.id, {
          ...existing,
          name: cs.name || existing.name,
          islandName: cs.islandName || existing.islandName,
          tagline: cs.tagline ?? existing.tagline,
          description: cs.description ?? existing.description,
          imageUrl: cs.imageUrl || existing.imageUrl,
        });
      } else {
        const pal = fallbackAccentPalettes[customSubjIdx % fallbackAccentPalettes.length];
        customSubjIdx += 1;
        subjectById.set(cs.id, {
          id: cs.id,
          name: cs.name,
          islandName: cs.islandName || `Đảo ${cs.name}`,
          tagline: cs.tagline || 'Môn học mở rộng',
          description: cs.description || 'Nội dung luyện tập do giáo viên biên soạn.',
          imageUrl: cs.imageUrl || SUBJECTS[0].imageUrl,
          ...pal,
        });
      }
    }
    const subjects = Array.from(subjectById.values());
    const visibleSubjectIds = new Set(subjects.map((s) => s.id));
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
      for (const t of TOPICS) {
        if (!hiddenTopics.has(t.id) && visibleSubjectIds.has(t.subjectId)) {
          topicById.set(t.id, t);
        }
      }
    }
    for (const ct of cloud.topics) {
      if (hiddenTopics.has(ct.id) || !visibleSubjectIds.has(ct.subjectId)) continue;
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
      for (const l of LESSONS) {
        if (
          !hiddenLessons.has(l.id) &&
          !hiddenTopics.has(l.topicId) &&
          visibleSubjectIds.has(l.subjectId)
        ) {
          lessonById.set(l.id, l);
        }
      }
    }
    for (const cl of cloud.lessons) {
      if (
        hiddenLessons.has(cl.id) ||
        hiddenTopics.has(cl.topicId) ||
        !visibleSubjectIds.has(cl.subjectId)
      ) {
        continue;
      }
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
      for (const ex of EXAMS) {
        if (!hiddenExams.has(ex.id) && visibleSubjectIds.has(ex.subjectId)) {
          examById.set(ex.id, ex);
        }
      }
    }
    for (const ce of cloud.examSets) {
      if (hiddenExams.has(ce.id) || !visibleSubjectIds.has(ce.subjectId)) continue;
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
      for (const q of ALL_QUESTIONS) {
        if (!hiddenQuestions.has(q.id) && visibleSubjectIds.has(q.subjectId)) {
          questionById.set(q.id, q);
        }
      }
    }
    for (const cq of cloud.questions) {
      if (hiddenQuestions.has(cq.id) || !visibleSubjectIds.has(cq.subjectId)) continue;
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
