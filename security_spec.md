# Security Spec — Leak-Proof Job Card (No-Login Company Code Sync)

## Access Model Disclosure
Per explicit user requirements, this app operates **without user login / Firebase Auth** and groups shared data using a user-entered **Company Code** (for example `LPE-01`). Because there is no authentication token, anyone who knows a `companyCode` can read and write records under `/companies/{companyCode}`. Therefore, security rules focus strictly on:
- Denying all root/unrelated collections by default (`match /{document=**} { allow read, write: if false; }`).
- Validating `companyCode` format (`^[A-Z0-9][A-Z0-9_-]{2,23}$`) and document IDs (`^[a-zA-Z0-9_-]{1,128}$`) on every document path.
- Strict schema validation (`hasAll`, `hasOnly`, type guards, `.size()` bounds on every string, list, and map) on every create and update.
- Enforcing immutable keys (`id`, `companyCode`, `createdAt`, `cardId`) on updates.
- Allowing `list` strictly inside `/companies/{companyCode}/cards` with `resource.data.companyCode == companyCode`.
- Preventing arbitrary deletes of version history (append-only conflict snapshots).

> **Note:** Before broad production deployment beyond trusted shop-floor devices, review and consider adding Firebase Authentication or App Check.

## Data Invariants
1. Every card document's `id` MUST equal path `{cardId}` and `companyCode` MUST equal path `{companyCode}`.
2. `operations` MUST be a list with `size() <= 60`.
3. Every string field is strictly bounded (`qrCode <= 1500`, `updatedAt <= 40`, `updatedByDevice <= 80`, `companyName <= 160`).
4. `deletedAt` is `""` when active or an ISO timestamp (`<= 40` chars) when soft-deleted into the 30-day recycle bin; `deletedAtMs` is `>= 0`.
5. `id`, `companyCode`, and `createdAt` are immutable after creation.
6. Conflict version snapshots under `versions/{versionId}` are immutable once created (`allow update, delete: if false`).

## Dirty Dozen Payloads (Expected: PERMISSION_DENIED)
1. Shadow field injection on card create: `{ ...validCard, isAdmin: true }`
2. Root collection probe: write to `/cards/jc-1`
3. Invalid Company Code with path traversal/junk: `/companies/../../bad/cards/jc-1`
4. Oversized document ID (>128 chars) on `/companies/LPE-01/cards/<200-char-id>`
5. Cross-company spoofing: path `/companies/LPE-01/cards/jc-1` with `companyCode: "OTHER-99"`
6. ID mismatch: path `jc-1` with `id: "jc-2"`
7. Unbounded `operations` list (`size() === 61`)
8. Oversized `qrCode` (`> 1500` chars)
9. Wrong type for `updatedAtMs` (`"not-a-number"`)
10. Mutating immutable `createdAt` or `companyCode` during update
11. Modifying or deleting an existing conflict snapshot in `versions/{versionId}`
12. Unlisted collection read/write (e.g. `/users/123` or `/companies` list enumeration)
