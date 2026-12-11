# Firestore Security Specification (Phase 0 TDD)

## 1. Core Data Invariants
1. **PII Isolation**: Emails and account flags (`banned`, `ageVerified`, `role` authority) live in `/user_private/{uid}` and `/invites/{inviteId}`, never in `/public_profiles/{uid}`. Only the profile owner (`uid == request.auth.uid`) or a verified admin (`isAdmin()`) may read `/user_private/{uid}`.
2. **No Self-Privilege Escalation**: Creating `/public_profiles/{uid}` or `/user_private/{uid}` must enforce `role == 'user'` (or `'member'` only via accepted invite or admin update), never `'admin'`, and `/admins/{uid}` is writable strictly by existing verified admins (`isAdmin()`).
3. **Immutable Ownership & Temporal Integrity**: `ownerUid`, `authorUid`, `applicantUid`, `senderUid`, and `createdAt` (`request.time`) are verified on `create` and immutable on `update`.
4. **Master Gate & Relational Sync**: Subcollections under `/projects/{projectId}` (`roles`, `episodes`, `materials`, `cast_roles`, `submissions`) and `/announcements/{announcementId}/comments` verify parent existence with `exists()` and owner/admin authority with `get()` on the parent document.
5. **Participant-Scoped Private Data**:
   - `/auditions/{auditionId}`: Only `applicantUid`, `projectOwnerUid`, or `isAdmin()` can read (`get`/`list`).
   - `/direct_messages/{messageId}`: Only UIDs inside `participants` (strictly 2 elements) can `get`/`list`.
   - `/notifications/{notificationId}`: Only `recipientUid` can `get`/`list`/`update`/`delete`.
6. **Verified Email Gate**: All authenticated writes require `request.auth.token.email_verified == true`.
7. **Banned User Lockout**: Any user with `/banned_users/{request.auth.uid}` cannot write to Studio collections (`studio_chat`, `announcements/*/comments`, `projects/*/submissions`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Shadow Field Injection on Profile Create**: `{ uid, displayName: "Test", role: "user", isAvailable: true, isSuperAdmin: true, createdAt, updatedAt }` -> `PERMISSION_DENIED` (`hasOnly` check).
2. **Self-Admin Escalation on Registration**: `{ uid, email, role: "admin", ageVerified: false, banned: false, createdAt, updatedAt }` -> `PERMISSION_DENIED`.
3. **Email Spoofing Admin Bypass**: `request.auth = { uid: "attacker", token: { email: "coreym.ga1988@gmail.com", email_verified: false } }` writing `/announcements/a1` -> `PERMISSION_DENIED`.
4. **PII Blanket Read Scrape**: Non-owner `userB` calling `get` or `list` on `/user_private/userA` -> `PERMISSION_DENIED`.
5. **ID Poisoning**: Creating `/projects/` + `"x".repeat(200)` -> `PERMISSION_DENIED` (`isValidId` max 128 + regex).
6. **Unbounded String / Denial of Wallet**: Creating `/studio_chat/m1` with `content: "a".repeat(5000)` -> `PERMISSION_DENIED`.
7. **Identity Spoofing on Chat/Audition**: `userA` posting `/studio_chat/m2` with `authorUid: "userB"` -> `PERMISSION_DENIED`.
8. **Orphaned Role Write**: Creating `/projects/nonexistent_proj/roles/r1` -> `PERMISSION_DENIED` (`exists()` parent check).
9. **Unauthorized Audition Scrape**: `userC` (neither applicant nor project owner) calling `list` on `/auditions` without owner/applicant scoping -> `PERMISSION_DENIED`.
10. **DM Eavesdropping**: `userC` calling `get` or `list` on `/direct_messages` where `userC` is not in `participants` -> `PERMISSION_DENIED`.
11. **Terminal State / Tampered Counter**: `userA` updating `/projects/p1` `submissionsCount` from `2` to `999` -> `PERMISSION_DENIED` (`submissionsCount == existing().submissionsCount + 1`).
12. **Client-Clock Timestamp Spoofing**: Creating `/studio_chat/m3` with `createdAt: new Date("2020-01-01")` instead of `serverTimestamp()` -> `PERMISSION_DENIED` (`createdAt == request.time`).
