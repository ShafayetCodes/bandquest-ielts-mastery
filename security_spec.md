# BandQuest Security Specification (Phase 0 TDD)

## 1. Cost-Safety & Data Invariants
- **Offline-First Zero-Cost Default**: Guest/public users store 100% of learning state in browser `localStorage` and generate zero Firestore reads or writes.
- **Single Compact Backup Document**: Optional cloud sync uses a single document at `/users/{userId}` per verified signed-in user. No unbounded subcollections or blob fields exist.
- **Strict Ownership & Identity Integrity**: Only the authenticated, email-verified user whose `request.auth.uid == userId` can read, create, update, or delete `/users/{userId}`.
- **No List Scraping**: `allow list: if false;` prevents any collection enumeration of users.
- **Strict Bounds**: `completedLessonIds` is capped at 40 entries; all string fields enforce explicit `.size()` and regex bounds; timestamps require exact `request.time`; `ownerId` and `createdAt` are immutable after create.

## 2. The "Dirty Dozen" Payloads (All Must Fail with PERMISSION_DENIED)
1. **Unauthenticated Read**: `GET /users/uid_alice` with `auth: null`.
2. **Cross-User Read (PII/Progress Leak)**: `GET /users/uid_alice` as `uid_bob`.
3. **Collection Enumeration**: `LIST /users` as any signed-in user.
4. **Unverified Email Write**: `CREATE /users/uid_alice` with `email_verified: false`.
5. **Identity Spoofing**: `CREATE /users/uid_alice` as `uid_alice` with `ownerId: "uid_bob"`.
6. **Shadow Field Injection**: `CREATE /users/uid_alice` with extra field `isAdmin: true`.
7. **ID Poisoning**: `CREATE /users/bad$id..with..1500..chars` failing `isValidId(userId)`.
8. **Storage Bloat / Array Bomb**: `CREATE /users/uid_alice` with `completedLessonIds` of length 41.
9. **Value Poisoning on Update**: `UPDATE /users/uid_alice` setting `targetBand: 99` or `xp: -50`.
10. **Immutable Field Tampering**: `UPDATE /users/uid_alice` modifying `createdAt` or `ownerId`.
11. **Client Timestamp Forgery**: `CREATE /users/uid_alice` passing client `updatedAt` != `request.time`.
12. **Arbitrary Unprotected Collection Write**: `CREATE /public_logs/doc1` (blocked by global catch-all deny).
