# Security Specification — Paperline Firestore Rules

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document under `/users/{userId}`, `/users/{userId}/notes/{noteId}`, and `/users/{userId}/notes/{noteId}/pages/{pageId}` is exclusively readable and writable by the authenticated user whose `request.auth.uid == userId` with `request.auth.token.email_verified == true`.
2. **PII Isolation**: User email addresses reside solely inside `/users/{userId}` and can never be read or listed by other users. No blanket `list` rule exists on `/users`.
3. **Immutable Ownership & Timestamps**: `ownerId`, `uid`, `id`, `noteId`, and `createdAt` cannot be modified after creation. `createdAt` must equal `request.time` on create; `updatedAt` must equal `request.time` on create and update.
4. **Master Gate Relational Integrity**: Creating or mutating a `NotePage` requires the parent `Note` document to exist and belong to `request.auth.uid`.
5. **Bounded Payloads & Strict Keys**: Every document enforces `hasAll` + `hasOnly` on create, `affectedKeys().hasOnly(...)` on update, `isValidId()` on path variables, strict string length caps, enum validation, and bounded array sizes (`strokes <= 200`, `shapes <= 100`, `textBlocks <= 60`).

## 2. The "Dirty Dozen" Adversarial Payloads
1. **Cross-User Read**: User B attempts `get /users/userA/notes/note1` -> `PERMISSION_DENIED`.
2. **Blanket Users List**: User B attempts `list /users` -> `PERMISSION_DENIED`.
3. **Unverified Email Write**: Signed-in user with `email_verified: false` attempts `create /users/userA/notes/note1` -> `PERMISSION_DENIED`.
4. **Owner Spoofing**: User A attempts `create /users/userA/notes/note1` with `ownerId: "userB"` -> `PERMISSION_DENIED`.
5. **Ghost / Shadow Field on Create**: User A adds `isAdmin: true` to a Note create payload -> `PERMISSION_DENIED`.
6. **Ghost / Shadow Field on Update**: User A updates Note with `{ title: "Hi", injected: 1 }` -> `PERMISSION_DENIED`.
7. **ID Poisoning**: User A attempts `create /users/userA/notes/<130-char-invalid-id$!>` -> `PERMISSION_DENIED`.
8. **Enum Poisoning**: User A creates Note with `layout: "tabloid"` -> `PERMISSION_DENIED`.
9. **Timestamp Forgery**: User A creates Note with client-provided `createdAt` not equal to `request.time` -> `PERMISSION_DENIED`.
10. **Immutable Field Hijack**: User A updates `createdAt` or `ownerId` on an existing Note -> `PERMISSION_DENIED`.
11. **Orphaned Page Write**: User A creates `/users/userA/notes/missingNote/pages/p1` when `missingNote` does not exist -> `PERMISSION_DENIED`.
12. **Array Exhaustion**: User A writes a NotePage with `strokes.size() > 200` or invalid first element type -> `PERMISSION_DENIED`.
