/**
 * Firestore Security Rules Verification Suite (Dirty Dozen + 22 Shared Collections)
 * Covers identity spoofing, draft isolation, shadow fields, ID poisoning,
 * server timestamps, cross-student isolation, and teacher-only essay grading.
 */

export interface DirtyDozenCase {
  id: number;
  name: string;
  collection: string;
  actor: 'guest' | 'student' | 'unverified_owner' | 'owner';
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  expected: 'PERMISSION_DENIED';
  payload?: Record<string, unknown>;
}

export const DIRTY_DOZEN_CASES: DirtyDozenCase[] = [
  {
    id: 1,
    name: 'Guest cannot read draft examSet',
    collection: 'examSets/exam_draft_01',
    actor: 'guest',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 2,
    name: 'Student cannot publish question into shared bank',
    collection: 'questions/q_hack_1',
    actor: 'student',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'q_hack_1',
      subjectId: 'toan',
      topicId: 'toan_cd1',
      lessonId: 'toan_b1',
      examSetIds: ['exam_toan_01'],
      type: 'multiple_choice',
      difficulty: 'co_ban',
      points: 1,
      prompt: 'Unauthorized question',
      hints: { step1: 'a', step2: 'b', step3: 'c' },
      payload: {},
      status: 'published',
    },
  },
  {
    id: 3,
    name: 'Unverified spoofed owner email denied on examSets write',
    collection: 'examSets/exam_spoof_01',
    actor: 'unverified_owner',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 4,
    name: 'Shadow ghost field rejected by hasOnly schema guard',
    collection: 'subjects/toan',
    actor: 'owner',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: {
      id: 'toan',
      name: 'Toán',
      islandName: 'Đảo Số Học',
      order: 1,
      status: 'published',
      ghostAdminFlag: true,
    },
  },
  {
    id: 5,
    name: 'ID mismatch / poisoning rejected by isValidId',
    collection: 'questions/bad$id',
    actor: 'owner',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { id: 'other_id' },
  },
  {
    id: 6,
    name: 'Client-forged timestamp rejected by request.time invariant',
    collection: 'appSettings/global',
    actor: 'owner',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
  },
  {
    id: 7,
    name: 'Student B cannot read Student A attempt',
    collection: 'studentAttempts/att_studentA_1',
    actor: 'student',
    operation: 'get',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 8,
    name: 'Student cannot self-grade essay teacher fields',
    collection: 'studentAnswers/ans_1',
    actor: 'student',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { teacherEarnedPoints: 10, teacherFeedback: '10 diem', status: 'teacher_graded' },
  },
  {
    id: 9,
    name: 'Student cannot alter completed attempt score (terminal lock)',
    collection: 'studentAttempts/att_completed_1',
    actor: 'student',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { score: 10, accuracyPercent: 100 },
  },
  {
    id: 10,
    name: 'Student cannot list adminLogs or sourceDocuments',
    collection: 'adminLogs',
    actor: 'student',
    operation: 'list',
    expected: 'PERMISSION_DENIED',
  },
  {
    id: 11,
    name: 'Student cannot escalate role to owner on users profile',
    collection: 'users/student_uid_1',
    actor: 'student',
    operation: 'update',
    expected: 'PERMISSION_DENIED',
    payload: { role: 'owner' },
  },
  {
    id: 12,
    name: 'Oversized examSetIds array rejected by bounded list guard',
    collection: 'questions/q_dos_1',
    actor: 'owner',
    operation: 'create',
    expected: 'PERMISSION_DENIED',
    payload: { examSetIds: Array.from({ length: 120 }, (_, i) => `ex_${i}`) },
  },
];
