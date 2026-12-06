/**
 * Security Rules Verification Suite (Phase 0 TDD — Dirty Dozen Payloads)
 * Verifies that all 12 adversarial payloads are rejected by firestore.rules.
 */

export interface SecurityTestCase {
  id: number;
  name: string;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  auth: { uid: string; email?: string; email_verified?: boolean } | null;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
  enforcedByRule: string;
}

export const DIRTY_DOZEN_CASES: SecurityTestCase[] = [
  {
    id: 1,
    name: 'Role Self-Escalation on Create',
    operation: 'create',
    path: '/users/student_1',
    auth: { uid: 'student_1', email: 'student@example.com', email_verified: true },
    payload: { uid: 'student_1', displayName: 'Minh', role: 'owner', gradeLevel: 5, totalXp: 0, completedSessions: 0, perfectSessions: 0 },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().role == 'student' || isBootstrappedOwner()",
  },
  {
    id: 2,
    name: 'Role Escalation on Update',
    operation: 'update',
    path: '/users/student_1',
    auth: { uid: 'student_1', email: 'student@example.com', email_verified: true },
    payload: { role: 'owner' },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "incoming().role == existing().role && affectedKeys().hasOnly([...])",
  },
  {
    id: 3,
    name: 'Shadow Ghost Field Injection',
    operation: 'create',
    path: '/users/student_1',
    auth: { uid: 'student_1', email: 'student@example.com', email_verified: true },
    payload: { uid: 'student_1', displayName: 'Minh', role: 'student', isAdmin: true },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidUserProfile -> data.keys().hasOnly([...])',
  },
  {
    id: 4,
    name: 'Cross-User Profile Read',
    operation: 'get',
    path: '/users/student_a',
    auth: { uid: 'student_b', email: 'b@example.com', email_verified: true },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isOwner(userId) || isAdmin()',
  },
  {
    id: 5,
    name: 'Email Spoofing Without Verification',
    operation: 'create',
    path: '/questionBanks/math_1',
    auth: { uid: 'attacker', email: 'suongdinh1502@gmail.com', email_verified: false },
    payload: { bankId: 'math_1', ownerId: 'attacker', subjectId: 'toan', title: 'Fake', version: 1, isPublished: true, itemCount: 1 },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerified() && request.auth.token.email_verified == true',
  },
  {
    id: 6,
    name: 'Unverified User Progress Write',
    operation: 'create',
    path: '/users/u1/progress/sess_1',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: false },
    payload: { sessionId: 'sess_1', userId: 'u1', status: 'in_progress' },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isVerified()',
  },
  {
    id: 7,
    name: 'ID Poisoning Attack (Oversized Invalid Path ID)',
    operation: 'create',
    path: '/users/u1/progress/' + 'a'.repeat(200),
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { sessionId: 'a'.repeat(200) },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "isValidId(sessionId) -> id.size() <= 128 && id.matches('^[a-zA-Z0-9_\\\\-]+$')",
  },
  {
    id: 8,
    name: 'Terminal State Tampering on Completed Session',
    operation: 'update',
    path: '/users/u1/progress/sess_done',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { score: 100, status: 'completed' },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: "existing().status == 'in_progress'",
  },
  {
    id: 9,
    name: 'Client Timestamp Forgery',
    operation: 'create',
    path: '/users/u1/progress/sess_2',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'incoming().createdAt == request.time',
  },
  {
    id: 10,
    name: 'Unbounded Array / Type Poisoning in wrongQuestionIds',
    operation: 'create',
    path: '/users/u1/progress/sess_3',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { wrongQuestionIds: [12345] },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidStringList(data.wrongQuestionIds, 100)',
  },
  {
    id: 11,
    name: 'Value Poisoning on Allowed Update Field',
    operation: 'update',
    path: '/users/u1',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { totalXp: '999999' },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isValidUserProfile -> data.totalXp is number',
  },
  {
    id: 12,
    name: 'Unauthorized Question Bank Creation by Student',
    operation: 'create',
    path: '/questionBanks/hacked_bank',
    auth: { uid: 'u1', email: 'u1@example.com', email_verified: true },
    payload: { bankId: 'hacked_bank', ownerId: 'u1', subjectId: 'toan', title: 'Hacked', version: 1, isPublished: true, itemCount: 5 },
    expected: 'PERMISSION_DENIED',
    enforcedByRule: 'isAdmin()',
  },
];
