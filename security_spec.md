# Leak Proof Job Card — Firestore Security Spec

## 1. Data Invariants
1. **Default-Deny Baseline**: Every unspecified document path is denied by `match /{document=**} { allow read, write: if false; }`.
2. **Verified Identity**: All `/users` and `/jobCards` operations require `request.auth != null && request.auth.token.email_verified == true`.
3. **No Self-Assigned Admin Role**: On `/users/{userId}` creation, a non-bootstrapped user may only register with `role == 'supervisor'` and `active == true`. Only the verified bootstrapped admin (`hardikbhatiya697@gmail.com`) or an existing active admin in `/users/{uid}` may grant `role == 'admin'`.
4. **PII Isolation**: `/users/{userId}` emails and profiles are readable only by `isOwner(userId)` or `isAdmin()`. Blanket `allow read: if isSignedIn()` is forbidden.
5. **Immutable Ownership & Audit Fields**: `ownerUid`, `id`, and `createdAt` on `/jobCards/{jobCardId}` cannot be altered after creation. `uid`, `email`, and `createdAt` on `/users/{userId}` cannot be altered after creation.
6. **Role Partitioning**:
   - **Admin**: Full CRUD on `/jobCards` (including delete/soft-delete/restore) and manage `/users` roles/active status.
   - **Supervisor**: Active supervisors can list, get, create, and update active `/jobCards` (strict allowlist via `affectedKeys().hasOnly(...)`). Cannot delete cards or modify `/users` roles.
7. **Strict Keys & Size Boundaries**: Every write validates required + allowed keys (`hasAll` + `hasOnly`), regex-validated IDs (`^[a-zA-Z0-9_\-]+$`, max 128 chars), and bounded strings/maps/numbers.
8. **Legacy Compatibility**: Existing `/companies/{companyCode}/cards/{cardId}` P/PR/02 multi-device sync remains strictly validated by schema, key allowlists, and Company Code format.

## 2. The "Dirty Dozen" Attack Payloads (Must All Return `PERMISSION_DENIED`)
1. **Self-Admin Escalation**: New user creates `/users/u2` with `{ uid: "u2", email: "x@y.com", role: "admin", active: true }`.
2. **Role Tampering by Supervisor**: Supervisor updates `/users/u2` with `{ role: "admin" }`.
3. **PII Scrape by Non-Owner**: Supervisor runs `get('/users/u3')` or `list('/users')`.
4. **Unverified Admin Email Spoof**: User with `email: "hardikbhatiya697@gmail.com"` and `email_verified: false` attempts admin write.
5. **Owner Spoofing on Create**: Supervisor creates `/jobCards/jc1` with `ownerUid: "someone-else"`.
6. **Shadow Field Injection**: User creates `/jobCards/jc2` with extra field `isApproved: true`.
7. **Supervisor Hard Delete**: Supervisor calls `delete('/jobCards/jc1')`.
8. **Supervisor Soft Delete**: Supervisor updates `/jobCards/jc1` touching `deletedAt` / `deletedAtMs`.
9. **ID Poisoning**: Attacker writes `/jobCards/` with a 500-char ID or invalid characters (`../bad`).
10. **Payload Poisoning**: Attacker writes `jobDescription` > 1000 chars or `quantity: "not-a-number"` or negative `quantity: -5`.
11. **Inactive User Access**: Deactivated supervisor (`active: false`) tries to create or update `/jobCards/jc1`.
12. **Immutable Field Overwrite**: Admin or Supervisor updates `/jobCards/jc1` changing `ownerUid` or `createdAt`.
