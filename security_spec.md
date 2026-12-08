# FolioPress Firestore Security Specification

## 1. Data Invariants
1. **Owner Isolation**: Users can only read, create, update, and delete their own `/users/{userId}` document, `/projects/{projectId}` documents, and `/projects/{projectId}/months/{monthId}` subdocuments.
2. **Master Gate Relational Integrity**: Every month layout document under `/projects/{projectId}/months/{monthId}` must belong to an existing parent project whose `ownerId` matches `request.auth.uid`, and `data.projectId` must equal `{projectId}`.
3. **Strict Key & Size Enforcement**: All documents enforce `keys().hasAll(...)` and `keys().hasOnly(...)` on creation and `affectedKeys().hasOnly(...)` on updates. Every string and list has explicit upper bounds to prevent Denial-of-Wallet attacks.
4. **Immutable Ownership & Timestamps**: `ownerId`, `projectId`, and `createdAt` cannot be modified after creation. `createdAt` and `updatedAt` must equal `request.time`.
5. **Verified Authentication**: All write operations require `request.auth != null && request.auth.token.email_verified == true`.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Project Read**: `GET /projects/proj-1` with `auth = null` -> `PERMISSION_DENIED`.
2. **Cross-Tenant Project Read**: User B reads User A's project `/projects/proj-a` -> `PERMISSION_DENIED`.
3. **Owner Spoofing on Create**: User A creates `/projects/proj-fake` with `ownerId: "user-b"` -> `PERMISSION_DENIED`.
4. **Unverified Email Write**: Authenticated user with `email_verified: false` creates `/projects/proj-unv` -> `PERMISSION_DENIED`.
5. **Shadow Ghost Field Injection**: User A creates `/projects/proj-ghost` with extra key `isAdmin: true` -> `PERMISSION_DENIED`.
6. **ID Poisoning Attack**: User A creates `/projects/../../bad$id` or 200-char ID -> `PERMISSION_DENIED`.
7. **Timestamp Forgery**: User A creates `/projects/proj-time` with client-supplied `createdAt` != `request.time` -> `PERMISSION_DENIED`.
8. **Ownership Hijack on Update**: User A updates `ownerId` or `createdAt` on an existing project -> `PERMISSION_DENIED`.
9. **Value Poisoning on Update**: User A updates `title` to a 500-character string or integer -> `PERMISSION_DENIED`.
10. **Orphaned Month Write**: User A creates `/projects/nonexistent/months/m0` -> `PERMISSION_DENIED`.
11. **Cross-Project Month Spoofing**: User A creates `/projects/proj-a/months/m0` with `projectId: "proj-b"` -> `PERMISSION_DENIED`.
12. **Array Exhaustion Attack**: User A writes 25 items into `ornaments` (limit 20) on `/projects/proj-a/months/m0` -> `PERMISSION_DENIED`.
