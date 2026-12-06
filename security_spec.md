# Security Specification — Vương Quốc Tri Thức (Phase 0 TDD)

## 1. Data Invariants
1. **Default Deny**: Every unmatched path under `/databases/{database}/documents` is strictly denied for all reads and writes.
2. **Owner-Scoped Learner Data**: A learner (`request.auth.uid`) may only read and write their own `/users/{userId}`, `/users/{userId}/progress/{sessionId}`, and `/users/{userId}/mastery/{subjectId}` documents. Cross-user reads/writes are strictly forbidden unless the requester is a verified admin/owner.
3. **Zero Privilege Escalation**: Regular users can ONLY register `/users/{userId}` with `role == 'student'` and may NEVER modify `role` on update. Admin/Owner status is verified exclusively against `/admins/{uid}` or the verified bootstrapped owner email (`suongdinh1502@gmail.com` with `email_verified == true`).
4. **Master Gate**: Accessing subcollections `/users/{userId}/progress/{sessionId}` and `/users/{userId}/mastery/{subjectId}` verifies parent `/users/{userId}` existence on writes.
5. **Terminal State Locking**: Once a `PracticeProgress` document reaches `status == 'completed'`, non-admin users cannot mutate its score, answers, or status.
6. **Temporal & Structural Integrity**: All `createdAt`/`updatedAt` fields must match `request.time`. All IDs match `^[a-zA-Z0-9_\-]+$` with length `<= 128`. All strings and arrays have bounded sizes.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Role Self-Escalation on Create**: Learner attempts `POST /users/{uid}` with `{ role: "owner" }`. -> `PERMISSION_DENIED`.
2. **Role Escalation on Update**: Learner attempts `PATCH /users/{uid}` changing `role: "owner"`. -> `PERMISSION_DENIED`.
3. **Shadow Ghost Field Injection**: Learner attempts `POST /users/{uid}` adding extra `isAdmin: true`. -> `PERMISSION_DENIED`.
4. **Cross-User Profile Read (PII/Privacy Leak)**: User B attempts `GET /users/{userA}`. -> `PERMISSION_DENIED`.
5. **Email Spoofing Without Verification**: Attacker sets email to `suongdinh1502@gmail.com` with `email_verified: false` to write `/questionBanks/math_1`. -> `PERMISSION_DENIED`.
6. **Unverified User Write**: Signed-in user with `email_verified: false` tries to create `/users/{uid}/progress/s1`. -> `PERMISSION_DENIED`.
7. **ID Poisoning Attack**: Learner sends 1.5KB junk string as `{sessionId}` in `/users/{uid}/progress/{junk}`. -> `PERMISSION_DENIED`.
8. **Terminal State Tampering**: Learner tries to change `score` on an already `completed` session in `/users/{uid}/progress/{sessionId}`. -> `PERMISSION_DENIED`.
9. **Client Timestamp Forgery**: Learner sends a past `createdAt` instead of `request.time` when creating `/users/{uid}/progress/s2`. -> `PERMISSION_DENIED`.
10. **Unbounded Array / Denial-of-Wallet**: Learner sends `wrongQuestionIds` with > 100 items or non-string first item. -> `PERMISSION_DENIED`.
11. **Value Poisoning on Allowed Update Field**: Learner updates allowed `totalXp` field on `/users/{uid}` with a string `"999999"` instead of a bounded number. -> `PERMISSION_DENIED`.
12. **Unauthorized Question Bank Mutation**: Regular student attempts `POST /questionBanks/hacked` or `LIST /questionBanks` including unpublished drafts. -> `PERMISSION_DENIED`.
