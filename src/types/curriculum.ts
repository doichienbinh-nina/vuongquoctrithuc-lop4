export type SubjectId =
  | 'toan'
  | 'tieng_viet'
  | 'khoa_hoc'
  | 'lich_su_dia_li'
  | 'tieng_anh'
  | 'cong_nghe'
  | (string & {});

export type PracticeMode = 'exam' | 'topic' | 'lesson';

export type StudyMode = 'practice' | 'mock_exam';

export type QuestionType =
  | 'multiple_choice'
  | 'multi_part_choice'
  | 'vertical_math'
  | 'convenient_calc'
  | 'drag_drop'
  | 'word_problem'
  | 'essay';

export interface HintSteps {
  step1: string; // Định hướng & nhận diện dữ kiện
  step2: string; // Phương pháp / công thức áp dụng
  step3: string; // Lời giải chi tiết & kết quả
}

export interface RubricCriterion {
  id: string;
  label: string;
  points: number;
  expectedDisplay: string;
}

export interface AngleDiagramSpec {
  vertex: string;
  ray1: string;
  ray2: string;
  degrees: number;
}

export interface BaseQuestion {
  id: string;
  subjectId: SubjectId;
  topicId: string;
  lessonId: string;
  examIds: string[];
  type: QuestionType;
  difficulty: 'co_ban' | 'van_dung' | 'nang_cao';
  prompt: string;
  contextPassage?: string;
  imageUrl?: string;
  imageCaption?: string;
  angleDiagram?: AngleDiagramSpec;
  points: number;
  hints: HintSteps;
  rubricGuide: string;
}

export interface MultipleChoiceOption {
  id: string;
  text: string;
}

export interface MultipleChoiceQuestion extends BaseQuestion {
  type: 'multiple_choice';
  options: MultipleChoiceOption[];
  correctOptionId: string;
  explanation: string;
}

export interface MultiPartStatement {
  id: string;
  label: string;
  text: string;
  isTrue: boolean;
  points: number;
  explanation: string;
}

export interface MultiPartChoiceQuestion extends BaseQuestion {
  type: 'multi_part_choice';
  statements: MultiPartStatement[];
}

export interface VerticalMathQuestion extends BaseQuestion {
  type: 'vertical_math';
  operandA: string;
  operandB: string;
  operator: '+' | '-' | '×' | ':';
  /** Optional intermediate step (e.g., partial products or alignment note) */
  alignmentQuestion: {
    prompt: string;
    options: string[];
    correctIndex: number;
    points: number;
  };
  finalResult: {
    acceptedAnswers: string[];
    displayAnswer: string;
    unit?: string;
    points: number;
  };
  verticalStepsDisplay: string[];
}

export interface ConvenientCalcStep {
  id: string;
  label: string;
  placeholder: string;
  acceptedAnswers: string[];
  displayAnswer: string;
  points: number;
}

export interface ConvenientCalcQuestion extends BaseQuestion {
  type: 'convenient_calc';
  expression: string;
  steps: ConvenientCalcStep[];
}

export interface DragDropItem {
  id: string;
  label: string;
}

export interface DragDropZone {
  id: string;
  label: string;
  description?: string;
  acceptedItemIds: string[];
  pointsPerItem: number;
}

export interface DragDropQuestion extends BaseQuestion {
  type: 'drag_drop';
  instruction: string;
  items: DragDropItem[];
  zones: DragDropZone[];
}

export interface WordProblemStep {
  id: string;
  stepTitle: string;
  statementOptions: string[];
  correctStatementIndex: number;
  statementPoints: number;
  expressionPlaceholder: string;
  acceptedExpressions: string[];
  displayExpression: string;
  resultPlaceholder: string;
  acceptedResults: string[];
  displayResult: string;
  unit: string;
  calculationPoints: number;
}

export interface WordProblemQuestion extends BaseQuestion {
  type: 'word_problem';
  problemText: string;
  steps: WordProblemStep[];
  finalAnswerLabel: string;
  acceptedFinalAnswers: string[];
  displayFinalAnswer: string;
  finalAnswerUnit: string;
  finalAnswerPoints: number;
}

export interface EssayCriterion {
  id: string;
  label: string;
  keywords: string[];
  minMatches: number;
  points: number;
  sampleDetail: string;
}

export interface EssayQuestion extends BaseQuestion {
  type: 'essay';
  minWords: number;
  placeholder: string;
  criteria: EssayCriterion[];
  modelAnswer: string;
}

export type Question =
  | MultipleChoiceQuestion
  | MultiPartChoiceQuestion
  | VerticalMathQuestion
  | ConvenientCalcQuestion
  | DragDropQuestion
  | WordProblemQuestion
  | EssayQuestion;

export interface LessonMeta {
  id: string;
  subjectId: SubjectId;
  topicId: string;
  order: number;
  title: string;
  summary: string;
  estimatedMinutes: number;
}

export interface TopicMeta {
  id: string;
  subjectId: SubjectId;
  order: number;
  title: string;
  description: string;
}

export interface ExamMeta {
  id: string;
  subjectId: SubjectId;
  code: string;
  title: string;
  description: string;
  durationMinutes: number;
  difficulty: 'co_ban' | 'nang_cao';
}

export interface SubjectMeta {
  id: SubjectId;
  name: string;
  islandName: string;
  tagline: string;
  description: string;
  imageUrl: string;
  accentHex: string;
  accentBgClass: string;
  accentTextClass: string;
  accentBorderClass: string;
  accentSoftBgClass: string;
  shadowHex: string;
}

/** Normalized user answer structure stored per question ID */
export interface MultipleChoiceAnswer {
  kind: 'multiple_choice';
  selectedOptionId: string;
}

export interface MultiPartChoiceAnswer {
  kind: 'multi_part_choice';
  selections: Record<string, boolean>;
}

export interface VerticalMathAnswer {
  kind: 'vertical_math';
  alignmentIndex: number | null;
  resultText: string;
}

export interface ConvenientCalcAnswer {
  kind: 'convenient_calc';
  stepValues: Record<string, string>;
  freeText?: string;
}

export interface DragDropAnswer {
  kind: 'drag_drop';
  placements: Record<string, string>; // itemId -> zoneId
}

export interface WordProblemStepAnswer {
  statementIndex: number | null;
  expressionText: string;
  resultText: string;
}

export interface WordProblemAnswer {
  kind: 'word_problem';
  steps: Record<string, WordProblemStepAnswer>;
  finalAnswerText: string;
  freeText?: string;
}

export interface EssayAnswer {
  kind: 'essay';
  text: string;
}

export type UserAnswer =
  | MultipleChoiceAnswer
  | MultiPartChoiceAnswer
  | VerticalMathAnswer
  | ConvenientCalcAnswer
  | DragDropAnswer
  | WordProblemAnswer
  | EssayAnswer;

export interface GradedRubricItem {
  id: string;
  label: string;
  earned: number;
  max: number;
  isCorrect: boolean;
  userDisplay: string;
  expectedDisplay: string;
  note?: string;
}

export interface QuestionGradeResult {
  questionId: string;
  earnedPoints: number;
  maxPoints: number;
  status: 'correct' | 'partial' | 'wrong';
  items: GradedRubricItem[];
  summaryFeedback: string;
}

export interface SavedSession {
  sessionId: string;
  mode: PracticeMode;
  studyMode?: StudyMode; // 'practice' (mặc định) hoặc 'mock_exam' (Đấu trường thi thử)
  timeLimitSeconds?: number | null; // null = không giới hạn thời gian
  flaggedQuestionIds?: string[]; // các câu đánh dấu xem lại trong Đấu trường thi thử
  submittedByTimeout?: boolean; // tự động nộp khi hết giờ
  subjectId: SubjectId;
  targetId: string;
  targetTitle: string;
  status: 'in_progress' | 'completed';
  questionIds: string[];
  shuffleOptions: boolean;
  optionOrderMap: Record<string, string[]>;
  currentIndex: number;
  answers: Record<string, UserAnswer>;
  checkedMap: Record<string, boolean>;
  hintLevels: Record<string, number>; // 0 = locked/hidden, 1, 2, 3
  score: number;
  maxScore: number;
  accuracyPercent: number;
  wrongQuestionIds: string[];
  elapsedSeconds: number;
  createdAtIso: string;
  updatedAtIso: string;
}
