# Security Specification — Clan Konoha (Lineage 2 Interlude)

## Data Invariants
1. A member's `email` and `whatsapp` PII live strictly inside `/memberPrivate/{uid}` and NEVER in `/members/{uid}`.
2. A regular user creating `/members/{uid}` can only set `role == 'member'`, `clanRank == 'Genin'`, `permissions == []`, `points == 0`, `eventPoints == 0`, `votePoints == 0`, `referralCount == 0`, `referralLevel == 1`, `l2MinutesTotal == 0`.
3. Only a verified admin (`email == 'rodridecba@gmail.com' && email_verified == true` or `/admins/{uid}` document) can modify roles, permissions, clan ranks, donations status, events, rewards, downloads, or send global push notifications.
4. Every document ID matches `^[a-zA-Z0-9_\-]+$` with length `<= 180`.
5. Terminal statuses (`completed` / `cancelled` on donations, `completed` on events/sessions, `delivered` on rewardClaims) lock further non-admin updates.
6. Users can only read/list their own `donations`, `votes`, `gameSessions`, `rewardClaims`, `eventRegistrations`, and `memberPrivate` documents unless they are admin.
7. Every create/update validates strict key allowlists (`hasAll`/`hasOnly` on create, `affectedKeys().hasOnly(...)` on update) and wraps updates with `isValid[Entity](incoming())`.
8. Unverified Google emails (`email_verified != true`) are denied write access.

## The "Dirty Dozen" Payloads (All must return PERMISSION_DENIED)
1. **Self-Admin Escalation**: `POST /members/{uid}` with `role: "super_admin"` by non-admin.
2. **Shadow Field Injection**: `POST /members/{uid}` with extra field `isVerified: true`.
3. **PII Leak Attempt**: `GET /memberPrivate/{otherUid}` by another signed-in non-admin user.
4. **Spoofed Admin Email**: `PUT /events/ev1` with token `{ email: "rodridecba@gmail.com", email_verified: false }`.
5. **Cross-User Vote Forgery**: `POST /votes/v1` with `uid: "otherUserUid"`.
6. **Donation Self-Completion**: `PATCH /donations/d1` setting `status: "completed"` by regular user.
7. **Terminal State Overwrite**: `PATCH /donations/completedDoc` changing `amountUsd` after status is `completed` by regular user.
8. **ID Poisoning**: `POST /events/<1500-char-id>` with oversized document ID.
9. **Value Poisoning on Update**: `PATCH /members/{uid}` setting `characterName` to a 500-char string.
10. **Blanket List Scraping**: `LIST /memberPrivate` by non-admin user.
11. **Points Inflation Hack**: `PATCH /members/{uid}` directly updating `points: 999999` by regular user.
12. **Orphaned Event Registration**: `POST /eventRegistrations/missing_uid` referencing non-existent `eventId`.
