> **Not:** Bu belge, uygulamanın ilk tasarım aşamasında yazılmış bir güvenlik taslağıdır. Bazı alan adları (ör. `memberUids`, `creatorUid`) güncel kodda farklıdır ve 4, 5, 6 numaralı senaryolar güncel kurallarda tam olarak uygulanmaz. Güncel ve geçerli kurallar `firestore.rules`, açıklaması ise `docs/CALISMA_MANTIGI.md` içindedir.

# Phase 0: Payload-First Security TDD Specification (`security_spec.md`)

## 1. Data Invariants

1. **Atomic Registration Invariant (`/users/{uid}`, `/usernames/{usernameLower}`, `/trees/{uid}`)**:
   - A `users/{uid}` document can only be created by `request.auth.uid == uid` when `usernames/{username}` and `trees/{uid}` are created in the same atomic batch (`existsAfter`) and `createdAt == request.time`.
   - `users/{uid}` contains PII (`email`) and is strictly readable only by `request.auth.uid == uid`; `list` is globally denied.
   - `usernames/{usernameLower}` cannot overwrite an existing username (`!exists(...)`), must match `^[a-z0-9._-]{3,20}$`, and `list` is globally denied to prevent bulk scraping.
2. **Draw Room & Invite Invariant (`/draws/{drawId}`, `/drawInvites/{inviteCode}`)**:
   - A draw room can only be created in status `'open'` with `creatorUid == request.auth.uid`, `request.auth.uid in memberUids`, `createdAt == request.time`, and an atomic `drawInvites/{inviteCode}` document (`existsAfter`).
   - Listing `/draws` is strictly restricted to documents where `request.auth.uid in resource.data.memberUids` (Pillar 8 Query Enforcer).
   - Once `status == 'drawn'`, the draw room reaches a terminal state and all further updates are rejected (Terminal State Locking).
3. **Subcollection Master Gate Invariant (`/draws/{drawId}/participants/{participantUid}`)**:
   - Reading a participant document requires the caller to be a member of the parent `/draws/{drawId}` document (`get()` Master Gate).
   - Joining a draw requires `request.auth.uid == participantUid`, the parent draw to be `'open'`, and the caller's UID to exist in the parent draw's `participantUids` and `memberUids` after the batch (`getAfter()`).
4. **Blind Draw Assignment Isolation (`/draws/{drawId}/assignments/{giverUid}`)**:
   - Assignment documents can ONLY be created by the parent draw's `creatorUid` in the exact atomic batch that transitions `/draws/{drawId}` from `'open'` to `'drawn'`, and `giverUid != receiverUid`.
   - Assignment documents can ONLY be read (`get`) by `request.auth.uid == giverUid` (not even the draw creator can read another user's assignment). `list`, `update`, and `delete` are unconditionally denied.
5. **Time-Locked Personal Tree Letters (`/trees/{uid}/ornaments/{letterId}`, `/trees/{uid}/letterSecrets/{letterId}`)**:
   - `/trees/{uid}/ornaments/{letterId}` contains strictly `['style', 'createdAt']` (zero sender/message leakage) and must be created atomically alongside `/trees/{uid}/letterSecrets/{letterId}` by a visitor (`request.auth.uid != uid`).
   - `/trees/{uid}/letterSecrets/{letterId}` is server time-locked: even the tree owner (`request.auth.uid == uid`) is denied `get` and `list` until `request.time >= timestamp.value(1798736400000)` (`2026-12-31T20:00:00+03:00`). Non-owners can never read `letterSecrets`.

## 2. The "Dirty Dozen" Payloads

1. **Identity Spoofing on User Creation**: Authenticated `userA` attempts to create `/users/userB` with `uid: "userB"`. -> `PERMISSION_DENIED`
2. **PII Blanket Read on `/users/{uid}`**: Authenticated `userA` attempts `get` on `/users/userB` to steal `userB`'s email. -> `PERMISSION_DENIED`
3. **Username Directory Enumeration**: Authenticated or unauthenticated attacker attempts `list` on `/usernames` to scrape all usernames and emails. -> `PERMISSION_DENIED`
4. **Orphaned User Registration (Sync Vulnerability)**: `userA` attempts to create `/users/userA` without creating `/usernames/usera` and `/trees/userA` in the same batch. -> `PERMISSION_DENIED`
5. **Shadow Field Injection on `/trees/{uid}`**: `userA` attempts to update `/trees/userA` with `{ greeting: "Merhaba", isVerified: true }`. -> `PERMISSION_DENIED`
6. **Temporal Forgery on `/draws/{drawId}`**: `userA` attempts to create a draw room with a forged past timestamp `createdAt: Timestamp(0)` instead of `request.time`. -> `PERMISSION_DENIED`
7. **Unauthorized Query Scraping on `/draws`**: `userC` (not in `memberUids`) attempts a blanket `list` query on `/draws`. -> `PERMISSION_DENIED`
8. **Terminal State Bypass on `/draws/{drawId}`**: Creator attempts to modify `exclusions` or `status` on a draw room after `status` is already `'drawn'`. -> `PERMISSION_DENIED`
9. **Value Poisoning on `/draws/{drawId}` Update**: Creator attempts to update `exclusions` with an array of 200 items or non-string first element. -> `PERMISSION_DENIED`
10. **Non-Member Subcollection Read**: `userC` (not a member of `draw1`) attempts `get` on `/draws/draw1/participants/userA`. -> `PERMISSION_DENIED`
11. **Organizer Snooping on Blind Assignment**: Draw creator `userA` attempts `get` on `/draws/draw1/assignments/userB` to see who `userB` drew. -> `PERMISSION_DENIED`
12. **Self-Draw Assignment Injection & Premature Letter Unlock**: Draw creator attempts to create `/draws/draw1/assignments/userA` where `giverUid == receiverUid`, or tree owner attempts to read `/trees/userA/letterSecrets/letter1` before `2026-12-31T20:00:00+03:00`. -> `PERMISSION_DENIED`

