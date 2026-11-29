# Firestore Security Specification (Phase 0 TDD)

## 1. Data Invariants
1. **Identity Isolation (PII & Private State)**:
   - User emails and display names in `/users/{userId}/private/profile` are readable and writable ONLY by the verified account owner (`request.auth.uid == userId && request.auth.token.email_verified == true`). Self-assignment of `role` is locked to `'member'`.
   - Personal preferences (`/users/{userId}/preferences/settings`), daily checklists (`/users/{userId}/dailyChecklists/{dateKey}`), and personal daily pledges (`/users/{userId}/dailyPledges/{dateKey}`) are strictly isolated per owner (`userId == request.auth.uid`).
   - Non-PII member directory records (`/members/{userId}` containing only `uid`, `name`, `firstLoginAt`, `lastLoginAt` — never email) are readable ONLY by the owner (`userId == request.auth.uid`) or the single verified admin (`aiya1440@gmail.com`). `firstLoginAt` is locked to `request.time` on creation and strictly immutable on update.
2. **Checklist-Before-Pledge & Atomic Team Aggregation**:
   - A `DailyPledge` cannot be written unless `checkedIds` contains all 5 required checklist items (`check-1`..`check-5`).
   - Writing `/dailySummaries/{dateKey}` MUST occur atomically alongside `/dailySummaries/{dateKey}/pledges/{request.auth.uid}` (`existsAfter`), preventing fabricated team pledge counts or skipped member proof records.
   - A member re-submitting a pledge on the same day cannot increment `pledgeCount` beyond `existing().pledgeCount` (since `exists(.../pledges/{uid})` is already true).
3. **Single-Admin Access Control (`aiya1440@gmail.com` Only)**:
   - Only the single verified Google account `aiya1440@gmail.com` holds admin privileges in `firestore.rules`. No secondary `/admins/{uid}` fallback is permitted.
   - Updating `/safetyBoard/current`, listing `/members`, listing `/dailySummaries`, listing all `/dailySummaries/{dateKey}/pledges`, reading/listing `/usageStats/{dateKey}`, and deleting `/members/{userId}`, `/dailySummaries/{dateKey}`, `/dailySummaries/{dateKey}/pledges/{pledgeUid}`, `/users/{userId}/dailyPledges/{dateKey}`, `/users/{userId}/private/profile`, `/users/{userId}/preferences/settings`, and `/usageStats/{dateKey}` are strictly restricted to this single verified admin. Furthermore, the admin's own `/members/{adminUid}`, `/users/{adminUid}/private/profile`, and `/users/{adminUid}/preferences/settings` documents are locked against deletion (`userId != request.auth.uid`). Non-admins cannot delete other users' records, read analytics, or inflate usage counters beyond +1 per transaction.
4. **No Blanket List / No Ghost Fields / Strict Server Time**:
   - Every collection enforces exact key whitelisting (`hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update), string length bounds, ID regexes (`^[a-zA-Z0-9_\-]+$`), immutable ownership/createdAt fields, and `request.time` timestamp validation.

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Unverified / Anonymous Spoof (`UserProfile` create)**: `email_verified == false` attempting to create `/users/u1/private/profile`. -> **DENY**
2. **Role Self-Escalation (`UserProfile` create/update)**: Member sending `{ role: "admin" }` in `/users/u1/private/profile`. -> **DENY**
3. **PII Cross-User Read (`UserProfile` get)**: Authenticated user `u2` reading `/users/u1/private/profile`. -> **DENY**
4. **Ghost Field Injection (`UserPreferences` update)**: Adding undocumented key `{ isAdminOverride: true }` alongside `memberName`. -> **DENY**
5. **Checklist Bypass in Pledge (`DailyPledge` create)**: Submitting pledge with only 3 of 5 `checkedIds` (`['check-1', 'check-2', 'check-3']`). -> **DENY**
6. **UID Spoofing in Team Pledge (`dailySummaries/{dateKey}/pledges/{uid}`)**: User `u2` writing a pledge document under `/dailySummaries/2026-11-22/pledges/u1` or setting `uid: "u1"`. -> **DENY**
7. **Fake Pledge Count Inflation (`DailySummary` update)**: User updating `dailySummaries/2026-11-22` with `pledgeCount: 999` without a matching single increment or `pledges/{uid}` write. -> **DENY**
8. **Double Counting Existing Pledge (`DailySummary` update)**: User who already pledged today attempting `pledgeCount: existing + 1`. -> **DENY**
9. **Non-Admin Base Date Tampering (`SafetyBoard` update)**: Standard member attempting to change `baseAccidentDate` on `/safetyBoard/current`. -> **DENY**
10. **Forged Client Timestamp (`DailyPledge` create)**: Sending a backdated `createdAt` instead of `request.time`. -> **DENY**
11. **Oversized String / Resource Poisoning**: Injecting a memberName longer than 6 characters or a 200-char doc ID. -> **DENY**
12. **Blanket List Query Scraping**: Attempting `list` on `/users/u1/dailyPledges` as `u2` or `/dailySummaries` without permission. -> **DENY**
