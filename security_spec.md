# Security Specification & Payload-First Verification

## 1. Data Invariants
1. Every `Incident`, `FixRecord`, and `IncidentMessage` belongs to a single verified Firebase Auth user (`ownerId == request.auth.uid`, `email_verified == true`).
2. `FixRecord` documents cannot be orphaned: on creation, the referenced `incidentId` must exist and belong to `request.auth.uid`.
3. `IncidentMessage` documents live under `/incidents/{incidentId}/messages/{messageId}` and require parent `Incident` ownership (`get(...).data.ownerId == request.auth.uid`).
4. Immutable ownership and creation timestamps (`ownerId`, `incidentCode`, `createdAt`) cannot be altered after creation.
5. `createdAt` and `updatedAt` must strictly equal `request.time`.
6. Once an incident enters the terminal `archived` status, no further updates are permitted.
7. All strings, arrays, and document IDs are strictly bounded to prevent resource-exhaustion payloads.

## 2. Adversarial Test Payloads ("Dirty Dozen")
1. **Unauthenticated Incident Create**: `auth: null` -> `PERMISSION_DENIED`
2. **Unverified Email Create**: `email_verified: false` -> `PERMISSION_DENIED`
3. **Owner Spoofing on Create**: `ownerId: "other-user-uid"` != `auth.uid` -> `PERMISSION_DENIED`
4. **Shadow Ghost Field on Create**: extra `isAdmin: true` key in `Incident` -> `PERMISSION_DENIED`
5. **Oversized Document ID**: `incidentId` > 128 chars or invalid chars (`../bad`) -> `PERMISSION_DENIED`
6. **Client-Forged Timestamp**: `createdAt` != `request.time` -> `PERMISSION_DENIED`
7. **Cross-Tenant List Query**: `list /incidents` without `where('ownerId', '==', uid)` -> `PERMISSION_DENIED`
8. **Orphaned FixRecord Create**: `incidentId` pointing to non-existent or another user's incident -> `PERMISSION_DENIED`
9. **Immutable Owner Mutation on Update**: changing `ownerId` during `Incident` update -> `PERMISSION_DENIED`
10. **Unlisted Update Field (Shadow Update)**: updating `errorLog` or arbitrary field on `Incident` -> `PERMISSION_DENIED`
11. **Terminal State Mutation**: updating an `Incident` whose status is `'archived'` -> `PERMISSION_DENIED`
12. **Value Poisoning on FixRecord**: setting `outcome: "hacked"` or `notes` > 2000 chars -> `PERMISSION_DENIED`
