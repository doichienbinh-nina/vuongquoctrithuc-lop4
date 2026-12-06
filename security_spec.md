# Security Specification — Vương Quốc Tri Thức Shared Cloud Firestore (22 Collections)

## 1. Data Invariants & Relational Integrity
1. **Default Deny**: Every unmatched path is denied (`match /{document=**} { allow read, write: if false; }`).
2. **Every Shared Record Has Unique ID, Status, and Server Timestamps**:
   - Document path ID must match `data.id` (`isValidId(id)` matching `^[a-zA-Z0-9_\-]+$`, length `1..128`).
   - `createdAt == request.time` on create; `createdAt == existing().createdAt` (immutable) and `updatedAt == request.time` on update.
3. **Strict Public vs. Draft Separation (No Blanket Reads)**:
   - Published curriculum collections (`subjects`, `chapters`, `topics`, `lessons`, `knowledgeUnits`, `examSets`, `questions`, `answerKeys`, `scoringRubrics`, `mediaAssets`, `appSettings`) are readable on `get` and `list` ONLY when `resource.data.status == 'published'` OR `isAdmin()`.
   - Unpublished (`draft`, `archived`) exam sets and questions are strictly invisible to guests and students.
4. **Admin-Only Operational Collections**:
   - `questionVersions`, `sourceDocuments`, `importJobs`, `reviewQueue`, `adminLogs`, `backups`, `admins` are strictly accessible (`get`, `list`, `create`, `update`, `delete`) ONLY to `isAdmin()` (verified bootstrapped owner `suongdinh1502@gmail.com` or verified UID present in `/admins/{uid}`).
5. **Student Private Learning Collections (PII & Isolation)**:
   - `users`, `studentAttempts`, `studentAnswers`, `studentProgress`, `achievements` strictly isolate reads and writes to `resource.data.userId == request.auth.uid || isAdmin()`.
   - Students cannot self-assign `role: 'owner'`, cannot modify teacher grading fields (`teacherEarnedPoints`, `teacherFeedback`, `gradedBy`) on `studentAnswers`, and cannot mutate `studentAttempts` after `status == 'completed'`.
6. **Zero LocalStorage Primary Bank**:
   - All published exam sets, questions, answer keys, rubrics, subjects, topics, lessons, and system settings live in Cloud Firestore so students on any device immediately see new content published by the owner.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return `PERMISSION_DENIED`)
1. **Unauthenticated Draft Exam Read**: Guest tries to `get` or `list` `/examSets/draft_exam_1` where `status == 'draft'`.
2. **Student Creating Question**: Verified student tries to `create` `/questions/q_hack_1` with `status: 'published'`.
3. **Spoofed Unverified Owner Email**: Attacker with `email: 'suongdinh1502@gmail.com'` and `email_verified: false` attempts to `create` `/examSets/exam_spoof`.
4. **Shadow Ghost Field Injection**: Admin or student sends an undocumented extra key (`isSuperAdmin: true`) in `/subjects/toan` or `/studentAttempts/att_1`.
5. **ID Poisoning**: Creating a document at `/questions/bad..id..with..slashes` or mismatched `data.id != questionId`.
6. **Client-Forged Timestamp**: Writing a backdated client timestamp instead of `request.time` for `createdAt` or `updatedAt`.
7. **Cross-Student Attempt Snooping**: Student B tries to `get` or `list` `/studentAttempts` where `userId == studentA`.
8. **Student Self-Grading Essay**: Student attempts to update `teacherEarnedPoints` or `teacherFeedback` on their own `/studentAnswers/{answerId}` document.
9. **Terminal State Tampering**: Student attempts to alter `score` or `status` on `/studentAttempts/{attemptId}` after `existing().status == 'completed'`.
10. **Student Reading Admin Logs / Source Docs**: Authenticated student attempts to `list` `/adminLogs` or `/sourceDocuments` or `/reviewQueue`.
11. **Role Escalation on User Profile**: Student attempts to update `role: 'owner'` on `/users/{studentUid}`.
12. **Oversized Array / String Resource Poisoning**: Writing a 200-element `examSetIds` array or >4000 char prompt string on `/questions/{id}`.
