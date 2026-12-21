# User Administration & Access Management — Technical Implementation Guide

> **Document Type:** Playbook & Post-Implementation Reference (Document A)  
> **Reference Implementation:** `BASIS_02 · SAP Basis Operations Cockpit` (Demo Edition)  
> **Companion Documents:**  
> - [Reusable AI Master Prompt](./REUSABLE_USER_ACCESS_MANAGEMENT_MASTER_PROMPT.md)  
> - [Acceptance Test Checklist](./USER_ACCESS_MANAGEMENT_ACCEPTANCE_CHECKLIST.md)  
> - [Technology-Independent Reference Architecture](./USER_ACCESS_MANAGEMENT_REFERENCE_ARCHITECTURE.md)

---

## 1. Purpose, Scope, and Status Legend

This guide documents the **actual, implemented** User Administration and Access Management (UAM) workflow built for `BASIS_02`, separated cleanly into:
- **Reusable principles** applicable to any web application regardless of framework, database, identity provider, or host.
- **BASIS_02-specific implementation details** cited directly to repository paths, functions, rules, and tests.

No credentials, API keys, tokens, private keys, or passwords appear in this document.

### Verification Status Legend

| Label | Meaning |
|---|---|
| **Implemented and verified** | Present in repository code and verified via build, typecheck, automated tests, live rules deployment, or runtime HTTP smoke test. |
| **Implemented but not fully verified** | Present in repository code, compiled and typechecked, but full live interactive end-to-end execution depends on external Console state or user session verification not directly accessible from automation. |
| **Recommended practice** | Engineering safeguard recommended for reuse in future projects (may go beyond the minimal demo implementation). |
| **Optional enhancement** | Not required for a lightweight demo edition; add only if project requirements demand it. |
| **Known limitation** | Intentional demo constraint or infrastructure boundary documented transparently. |

---

## 2. End-to-End Chronological Implementation Workflow

```mermaid
flowchart TD
    P0[Phase 0: Pre-Implementation Assessment] --> P1[Phase 1: Architecture & Data Model Design]
    P1 --> P2[Phase 2: Infrastructure Preparation]
    P2 --> P3[Phase 3: Primary Admin Bootstrap]
    P3 --> P4[Phase 4: Authentication & Session Layer]
    P4 --> P5[Phase 5: User Administration - Invite & Email/Password]
    P5 --> P6[Phase 6: Dynamic Roles & Permissions]
    P6 --> P7[Phase 7: Access Schedule Policy Engine]
    P7 --> P8[Phase 8: Two-Layer Authorization Enforcement]
    P8 --> P9[Phase 9: Activity & Admin Audit Logging]
    P9 --> P10[Phase 10: Testing, Smoke Checks & Acceptance]
```

---

## Phase 0 — Pre-Implementation Assessment

**Why this step is necessary:** Adding auth and access control to an existing application without breaking working pages, localization, APIs, or deployment startup requires an exact inventory before writing any code.

### Reusable Procedure
1. Inspect the package manifest, server entry point, frontend root, router/navigation shell, settings page, state store, types, and existing test suites.
2. Record the exact canonical page/route identifiers and genuine executable actions (never invent fictional permissions).
3. Identify every backend API endpoint that performs paid, privileged, or sensitive operations.
4. Confirm existing hosting/runtime constraints (e.g., Node runtime version, module format, port binding, production vs. dev behavior).
5. Write down an explicit **preservation list** (pages, UI themes, KPIs, fixtures, localization/RTL, existing APIs, existing tests).

### BASIS_02 Evidence (**Implemented and verified**)
- Stack inspected in `package.json`: React `19.3.1`, Vite `8.3.5`, Express `5.3.0`, TypeScript `7.0.2`, `"type": "module"`, `"dev": "tsx server.ts"`, `"start": "node server.ts"` (Node.js v22 native type stripping requires erasable TS in server-imported modules: no `enum`, no `namespace`, `import type`, `.ts` extensions).
- Baseline inspection confirmed zero pre-existing authentication, database, or user-admin features.
- Exact existing page identifiers verified in `src/types/index.ts` (14 `PageId` values):
  `home`, `landscape`, `performance`, `jobs-processes`, `database`, `security`, `alerts-events`, `interfaces-connectivity`, `transports`, `backup-recovery`, `system-operations`, `reports`, `settings`, `smart-assistant`.
- Only genuinely implemented actions mapped in `src/lib/accessPolicy.ts` (`SUPPORTED_ACTIONS`):
  `ai.chat`, `ai.export`, `settings.appearance`.
- Protected server API identified in `server.ts`: `POST /api/ai/chat` (uses `process.env.GEMINI_API_KEY`; preserved verbatim prompt and `MODELS_FALLBACK_CHAIN`).
- Existing 25 regression tests (`npm test`: `tests/action_catalog_acceptance.test.ts` + `tests/emw_audit_acceptance.test.ts`) preserved untouched.

---

## Phase 1 — Architecture and Design

**Why this step is necessary:** Separating identity, authorization, roles, schedules, and audit logs prevents brittle frontend-only permission checks and keeps future changes localized.

### Core Domain Concepts & Relationships

```mermaid
flowchart LR
    IdP[Authentication Provider] -->|Verified Token + UID + Email| Authz[Server Authorization Engine]
    Admin[Primary Admin] -->|Manages| Users[User Directory]
    Admin -->|Pre-authorizes| Invites[Pending Invites]
    Admin -->|Defines| Roles[Dynamic Roles]
    Invites -.->|Claimed on verified login| Users
    Users -->|Assigned 0..20| Roles
    Users -->|Has 1| Policy[Access Schedule Policy]
    Roles -->|Grants| Pages[Page Permissions]
    Roles -->|Grants| Actions[Action Permissions]
    Authz -->|Evaluates| Users
    Authz -->|Evaluates| Roles
    Authz -->|Evaluates server time| Policy
    Authz -->|Allows / Denies| App[Pages & Backend APIs]
    App -->|Writes| ActLog[Activity Logs]
    Admin -->|Writes| AudLog[Admin Audit Logs]
```

### BASIS_02 Data Blueprint (`firebase-blueprint.json` & `security_spec.md`)
**Status:** **Implemented and verified** (schema blueprint + Phase 0 invariants + deployed `firestore.rules`).

| Collection Path | Entity | Purpose | Read Access | Write Access |
|---|---|---|---|---|
| `/admins/{adminId}` | `AdminRecord` | Immutable Primary Admin markers | Owner or Admin (`get`); Admin (`list`) | Denied for all clients |
| `/users/{userId}` | `UserAccount` | Provisioned app user profile, status, roles, `accessPolicy` | Owner or Admin (`get`); Admin (`list`) | Admin (`create`/`update`/`delete`); Owner may claim exact invite (`create`) or update only `lastLoginAt` + `updatedAt` |
| `/invites/{inviteId}` | `UserInvite` | Pre-authorized email invite (`inv_<sha256(email)[0..31]>`) | Admin or matching verified email (`get`); Admin (`list`) | Admin (`create`/`update`/`delete`); matching verified user may only flip `claimed: false -> true` atomically with `/users/{uid}` via `existsAfter()` |
| `/roles/{roleId}` | `Role` | Reusable page & action permission sets | Any verified signed-in user (`get`); Admin (`list`) | Admin only |
| `/activity_logs/{logId}` | `ActivityLog` | Append-only auth, denial, AI & admin events | Admin or own `userId` | Verified user for own `userId` or Admin (`create`); **no update/delete** |
| `/admin_audit_logs/{logId}` | `AdminAuditLog` | Append-only admin mutations with `before`/`after` snapshots | Admin only | Admin only (`create`); **no update/delete** |

**Why single-doc `get` is open on `/roles/{roleId}` for verified users:** Because the backend forwards the caller's own verified ID token to the Firestore REST API (`server/auth.ts`), the server resolves assigned role docs under the caller's permissions without needing IAM service-account privileges. Collection `list` on `/roles` stays Primary-Admin-only to prevent enumeration.

**Security Invariants (`security_spec.md`):**
- Passwords, password hashes, ID tokens, and refresh tokens are **never** stored in any Firestore schema.
- Default-deny catch-all rule (`match /{document=**} { allow read, write: if false; }`).
- Every authenticated rule requires `request.auth != null && request.auth.token.email_verified == true && request.auth.token.email is string`.
- All timestamps (`createdAt`, `updatedAt`, `timestamp`) must equal `request.time`.

---

## Phase 2 — Infrastructure Preparation

**Why this step is necessary:** Real authentication, database persistence, and security rules require provisioned external resources and explicit configuration before UI/backend integration can run.

### BASIS_02 Steps & Manual Actions

| Step | Action | Automated vs. Manual | Status |
|---|---|---|---|
| 1 | Accept Firebase terms and provision web project + Firestore DB | Platform setup UI (`firebase_setup`) + `ProvisionFirebase` RPC | **Implemented and verified** |
| 2 | Generate `firebase-applet-config.json` (`projectId`, `authDomain`, `firestoreDatabaseId`, etc.) | Automated by provisioning | **Implemented and verified** |
| 3 | Install `firebase` and `firebase-admin` runtime packages | Automated (`package.json`) | **Implemented and verified** |
| 4 | Set `.env.example` placeholders (`GEMINI_API_KEY`, `PORT`, `PRIMARY_ADMIN_EMAIL`) — no secrets committed | Automated | **Implemented and verified** |
| 5 | Enable **Google Sign-In** provider | Auto-enabled by `ProvisionFirebase` | **Implemented and verified** |
| 6 | **Enable Email/Password provider** in Firebase Console (`Authentication → Sign-in method → Email/Password → Enable → Save`) | **MANUAL ADMIN ACTION** | **Verified enabled** during session (Primary Admin logged in with `providerId: "password"`) |
| 7 | Deploy `firestore.rules` to the configured named database (`deploy_firebase` / `DeployRules`) | Automated | **Implemented and verified** (`Firestore rules deploy completed`) |
| 8 | Verify **Authorized Domains** & **Email Templates** in Firebase Console | **MANUAL ADMIN ACTION** | **Known limitation** (not readable from workspace) |

### Critical Starter-Tier / Zero-IAM Constraint (**Known limitation**)
In Google-hosted Starter Tier projects without confirmed user-owned GCP IAM/billing:
- **Do NOT** call `firebase-admin` IAM-dependent APIs (server-side Firestore Admin SDK writes/reads, `admin.auth().createUser()`, token revocation checks) — they fail with `PERMISSION_DENIED`.
- **DO** initialize `firebase-admin/app` with `{ projectId }` only and use `verifyIdToken(idToken)` (**requires zero IAM**).
- **DO** call Firestore REST API forwarding the **caller's own verified Bearer ID token** (`server/auth.ts:fetchFirestoreDocAsUser` and `logActivityAsUser`). That enforces `firestore.rules` identically for both browser and server calls with zero service-account keys.

### Rules Linter Limitation (**Known limitation**)
Installing `@firebase/eslint-plugin-security-rules` failed in this environment due to an upstream npm registry mismatch (`@typescript-eslint/visitor-keys@8.77.0`). Rules were manually audited against the Eight Pillars checklist in `security_spec.md` and validated by live deployment (`deploy_firebase`).

---

## Phase 3 — Primary Admin Bootstrap

**Why this step is necessary:** A closed system with public registration disabled needs a safe, unspoofable way for the very first administrator to log in without hardcoding passwords or allowing self-elevation.

### How It Works in BASIS_02 (**Implemented and verified**)
1. **Email identity (not a password):** `BOOTSTRAPPED_PRIMARY_ADMIN_EMAIL` in `src/lib/accessPolicy.ts:14` (overridable server-side via `process.env.PRIMARY_ADMIN_EMAIL` in `server/auth.ts:247`).
2. **Email verification gate:** `isPrimaryAdminEmail()` in `firestore.rules:35–38` and `server/auth.ts:248` both require `email_verified == true`. An unverified user claiming the admin email is denied (`EMAIL_NOT_VERIFIED` / `PERMISSION_DENIED`).
3. **Immutable marker collection:** `/admins/{uid}` allows `get` by owner/admin and `list` by admin, and **denies all client writes** (`allow create, update, delete: if false;`), so no client can promote a second Primary Admin.
4. **Never locked out:** In `src/lib/accessPolicy.ts:304–311`, a verified Primary Admin always receives all 14 `PageId` entries, all 3 `SUPPORTED_ACTIONS`, and `isAdmin: true`, regardless of schedule policies or missing `/users/{uid}` records.

### Purpose and Limitations of `PRIMARY_ADMIN_EMAIL`
- **Purpose:** Enables zero-IAM bootstrap of the first admin on a fresh database without storing admin passwords or needing backend scripts to seed `/admins/{uid}`.
- **Limitations:**
  - Single-email bootstrap is suited for demos/small internal tools; multi-admin enterprises should manage verified admin markers via trusted backend tooling or custom claims (**Optional enhancement**).
  - If `PRIMARY_ADMIN_EMAIL` is changed on the server (`server/auth.ts:247`), `firestore.rules:37` and `src/lib/accessPolicy.ts:14` must be updated and rules redeployed to match, otherwise UI/server/rules admin checks will disagree (**Recommended practice:** keep one canonical source of truth in future projects).
  - In `src/lib/accessPolicy.ts`, the email is matched case-insensitively after `.trim().toLowerCase()`.

---

## Phase 4 — Authentication Implementation

**Why this step is necessary:** Clients must authenticate through a real identity provider, and every protected session must be validated server-side before trusting identity or permissions.

### Implemented Components (**Implemented and verified**)

| File | Responsibility | Key Functions / Details |
|---|---|---|
| `src/lib/firebase.ts` | Client SDK initialization & structured error reporting | `auth`, `db` (named `firestoreDatabaseId`), `getSecondaryAuth()`, `handleFirestoreError()`, `OperationType`, `testConnection()` |
| `src/components/auth/LoginPage.tsx` | Controlled login UI (no public registration) | Email/Password form (primary), Google Sign-In popup (`signInWithPopup`), **Forgot / Set password?** (`sendPasswordResetEmail` with neutral anti-enumeration feedback), EN/FA bilingual toggle |
| `src/components/auth/AccessDeniedView.tsx` | Denial screen for blocked accounts & restricted pages | Shows denial code & bilingual message (`describeDenialReason`), **Resend Verification** with error handling & 60s cooldown (`auth/too-many-requests`), **Re-check Access** (`refreshAuthorization`), Sign Out |
| `src/context/AuthContext.tsx` | Auth state & server verification provider | `onAuthStateChanged`, `verifyWithServer(user, logLoginSuccess, forceRefresh)`, `loginWithEmail`, `loginWithGoogle`, `logout`, `resendVerification`, `sendPasswordReset`, `refreshAuthorization`, `getIdToken`, `canAccessPage`, `canPerformAction` |
| `server/auth.ts` | Zero-IAM token verification & policy middleware | `verifyAndLoadCaller(req)`, `requireAuthorized(options)`, `logActivityAsUser(...)`, `checkLoginFailureRateLimit(ip)` |
| `server.ts` | Auth API endpoints | `GET /api/auth/me`, rate-limited `POST /api/auth/login-failure` (stdout `console.log`, never accepts/logs passwords) |

### Key Auth Design Choices
1. **`signInWithPopup` over `signInWithRedirect`:** Preferred in embedded preview/sandbox environments where redirect URL allowlists aren't updated automatically.
2. **Force-refresh token after email verification:** `refreshAuthorization()` calls `await auth.currentUser.reload()` followed by `verifyWithServer(auth.currentUser, logLoginSuccess, true)` (`getIdToken(true)`). Without `true`, Firebase can report `user.emailVerified === true` locally while sending a cached JWT with `email_verified: false` to `/api/auth/me` and Firestore.
3. **Fail closed on backend errors:** If `GET /api/auth/me` fails or Firestore returns `5xx`, `AuthContext` sets `authorized: false` and `server/auth.ts` returns HTTP `503` (`DATABASE_UNAVAILABLE`).
4. **Gate client `activity_logs` writes on server-verified claim:** `AuthContext.tsx` checks `data.emailVerified === true` (from the server-decoded JWT) before writing `LOGIN_SUCCESS` or `ACCESS_DENIED`, preventing permission-denied noise when a user's token is stale.
5. **Failed login auditing without leaking secrets:** Unauthenticated clients cannot write to Firestore (blocked by rules to prevent abuse). `reportLoginFailureToServer()` posts only `{ email, errorCode }` to `POST /api/auth/login-failure` (rate-limited at 20 req/min/IP in memory).

---

## Phase 5 — User Administration

**Why this step is necessary:** Admins must provision users without public sign-up, control account lifecycle (`Active` / `Inactive` / `Suspended`), and avoid getting logged out when creating password accounts.

### Three Distinct Account States (Never Conflate Them)

| Concept | Where It Lives | Can Sign In With Password? | Visible Under |
|---|---|---|---|
| **Authentication Account** | Firebase Auth (`Authentication → Users`) | Yes (if password provider linked & email verified) | Firebase Console |
| **Pending Invitation** | Firestore `/invites/inv_<sha256(email)[0..31]>` (`claimed: false`) | **No** (no Auth account exists) | **Pending Pre-Authorized Invites** |
| **Provisioned Application User** | Firestore `/users/{uid}` | Yes, if Auth account exists + verified + `Active` + within schedule | **Provisioned Users** |

### Method A — Pre-Authorized Invite (`mode === 'invite'`)
**Status:** **Implemented and verified** (code & rules); live Google invite-claim flow **implemented but not fully verified** interactively with a second Google test account.

1. Admin selects **Pre-authorized Invite (No email sent · Google Sign-In)** in `AdminAccessSection.tsx`.
2. `accessService.ts:createOrInviteUser` computes deterministic ID `emailToInviteId(cleanEmail)` (`inv_` + first 32 hex chars of SHA-256 of normalized email).
3. Writes `/invites/{inviteId}` with `claimed: false`, `email`, `displayName`, `status`, `roles`, `accessPolicy`, `createdAt`, `updatedAt`.
4. Logs `CREATE_INVITE` in `/admin_audit_logs` and `ACCOUNT_CREATED` in `/activity_logs`.
5. **Important:** **No Firebase Authentication account is created** and **no invitation email is sent**.
6. When that person later signs in via **Google Sign-In** (or an already-verified account), `AuthContext.tsx` receives `ACCOUNT_NOT_PROVISIONED` from `/api/auth/me` and calls `tryClaimInviteForCurrentUser()`.
7. `tryClaimInviteForCurrentUser()` runs an **atomic Firestore `writeBatch`**: creates `/users/{uid}` matching the exact invite fields and flips `/invites/{inviteId}.claimed = true`. `firestore.rules:274–284` and `337–342` enforce exact field equality and `existsAfter(/databases/$(database)/documents/users/$(request.auth.uid))` so neither half can succeed alone.
8. `AuthContext.tsx` refreshes the token and re-queries `GET /api/auth/me`.

### Method B — Direct Email/Password Provisioning (`mode === 'email-password'`)
**Status:** **Implemented and verified** (updated after diagnostic to default to this mode and surface real verification errors); live inbox delivery depends on Firebase email sender/rate limits.

```mermaid
sequenceDiagram
    participant Admin as Primary Admin (Main Auth Session)
    participant UI as AdminAccessSection.tsx
    participant Svc as accessService.ts
    participant SecAuth as Secondary Auth ('basis02-admin-provisioner')
    participant Auth as Firebase Auth
    participant DB as Firestore (Main Auth Session)

    Admin->>UI: Submit Email/Password form (mode='email-password')
    UI->>Svc: createOrInviteUser(input)
    Svc->>Svc: Validate email, name, policy, password >= 8 chars
    Svc->>SecAuth: getSecondaryAuth()
    Svc->>SecAuth: createUserWithEmailAndPassword(email, tempPassword)
    SecAuth->>Auth: Create Auth user
    Auth-->>SecAuth: UserCredential (uid)
    Svc->>SecAuth: updateProfile(user, { displayName })
    Svc->>SecAuth: sendEmailVerification(user)
    alt Verification succeeds
        SecAuth-->>Svc: verificationSent = true
    else Verification fails
        SecAuth-->>Svc: verificationSent = false, verificationError = err.code
    end
    Svc->>SecAuth: signOut() in finally (main session untouched)
    Svc->>DB: setDoc(/users/{uid}, profile + roles + accessPolicy)
    Svc->>DB: recordAdminAuditLog(CREATE_USER) + recordActivityLog(ACCOUNT_CREATED)
    Svc-->>UI: { kind: 'user', id: uid, verificationSent, verificationError }
    UI-->>Admin: Green banner if sent / persistent error banner if email failed
```

### Duplicate Handling & Status Management
- Duplicate email in `email-password` mode throws Firebase's `auth/email-already-in-use` directly to the persistent error banner in `AdminAccessSection.tsx`.
- Duplicate email in `invite` mode overwrites the deterministic `/invites/inv_<hash>` document if re-saved by Admin (`setDoc`). **Optional enhancement:** warn before overwriting an existing invite or creating an Auth user for an email with a pending invite.
- User profile edits (`updateUserBasicInfo`), role updates (`setUserRoles`), schedule updates (`updateUserAccessPolicy`), and status transitions (`setUserStatus`: `Active` / `Inactive` / `Suspended`) all run directly against `/users/{uid}` and write `admin_audit_logs` + `activity_logs`.
- **Known limitation:** Without Admin SDK IAM privileges, deactivating/suspending a user blocks them immediately in `server/auth.ts` and `firestore.rules` app logic, but does **not** revoke the underlying Firebase Auth refresh token or disable the user in Firebase Console.

---

## Phase 6 — Dynamic Roles and Permissions

**Why this step is necessary:** Hardcoding role names breaks reuse across projects. Dynamic roles allow the Primary Admin to compose least-privilege access sets mapped strictly to real pages and actions.

### BASIS_02 Implementation (**Implemented and verified**)
- **Storage:** `/roles/{roleId}` (`roleId` generated via `slugifyRoleId(name)`).
- **Schema (`src/types/access.ts`):** `{ roleId, name, description, permissions: { pages: PageId[], actions: SupportedAction[] }, createdAt, updatedAt }`.
- **Allowlist validation:**
  - Client & server filter against `ALL_PAGE_IDS` (14 entries) and `SUPPORTED_ACTIONS` (3 entries) in `src/lib/accessPolicy.ts`.
  - `firestore.rules:96–133` enforce the exact same static allowlists via `.hasOnly([...])` to block poisoned page/action strings.
- **Multi-role union:** `computeEffectivePermissions(isPrimaryAdmin, roles)` computes the union of all assigned valid roles; unknown pages/actions are silently dropped.
- **Deletion safeguard:** `deleteRoleIfUnassigned(role)` in `src/services/accessService.ts:658–689` queries **both** `/users` and `/invites` using `where('roles', 'array-contains', role.roleId)` and refuses deletion if any user or pending invite references the role.
- **Default-deny:** A user with 0 assigned roles (or missing/deleted role IDs) receives `{ isAdmin: false, pages: [], actions: [] }`.
- **Application-specific examples (BASIS_02 only):**
  - Pages: `home`, `landscape`, `performance`, `jobs-processes`, `database`, `security`, `alerts-events`, `interfaces-connectivity`, `transports`, `backup-recovery`, `system-operations`, `reports`, `settings`, `smart-assistant`.
  - Actions: `ai.chat` (call `/api/ai/chat`), `ai.export` (export Smart AI Auditor text log), `settings.appearance` (registered action for local preference gating).

---

## Phase 7 — Access Schedule Policy Engine

**Why this step is necessary:** Demo and operational environments frequently need temporary, business-hours-only access that cannot be bypassed by changing the user's computer clock.

### Policy Schema (`src/types/access.ts`)
```ts
interface AccessPolicy {
  startDate: string;          // YYYY-MM-DD (inclusive)
  endDate: string;            // YYYY-MM-DD (inclusive)
  permittedWeekdays: number[]; // 0 (Sun) .. 6 (Sat), 1..7 unique entries
  dailyStartTime: string;     // HH:mm (24h, inclusive)
  dailyEndTime: string;       // HH:mm (24h, inclusive)
  timeZone: string;           // IANA timezone, default 'Asia/Tehran'
}
```

### Evaluation Logic (`src/lib/accessPolicy.ts:155–241`)
**Status:** **Implemented and verified** (13/13 unit tests in `tests/access_control_acceptance.test.ts`).

1. Validate policy strictly with `validateAccessPolicy(policy)` — fails closed (`INVALID_ACCESS_POLICY`) if null, malformed regex, `startDate > endDate`, `dailyStartTime > dailyEndTime`, empty/duplicate/out-of-range weekdays, or invalid IANA timezone.
2. Convert **authoritative server time** (`Date.now()` in `server/auth.ts`) to `{ date, weekday, time }` in `policy.timeZone` using `Intl.DateTimeFormat(..., { hourCycle: 'h23' }).formatToParts(...)`. (Handles the `hour === '24'` edge case by normalizing to `'00'`.)
3. Evaluate in strict order:
   - `zoned.date < policy.startDate` → `BEFORE_START_DATE`
   - `zoned.date > policy.endDate` → `AFTER_END_DATE`
   - `!policy.permittedWeekdays.includes(zoned.weekday)` → `WEEKDAY_NOT_PERMITTED`
   - `zoned.time < policy.dailyStartTime || zoned.time > policy.dailyEndTime` → `OUTSIDE_PERMITTED_HOURS`
   - Otherwise → `OK`.

### Boundary-Condition Examples (`Asia/Tehran`, UTC+03:30)
For a policy of `2026-12-01` to `2026-12-31`, weekdays `[6, 0, 1, 2, 3]` (Sat–Wed), hours `08:00`–`18:00`, `Asia/Tehran`:

| UTC Timestamp | Tehran Local Time | Weekday | Result |
|---|---|---|---|
| `2026-11-30T06:30Z` | `2026-11-30 10:00` | Mon | Denied: `BEFORE_START_DATE` |
| `2026-12-21T04:00Z` | `2026-12-21 07:30` | Mon | Denied: `OUTSIDE_PERMITTED_HOURS` |
| `2026-12-21T06:30Z` | `2026-12-21 10:00` | Mon | **Allowed: `OK`** |
| `2026-12-21T15:00Z` | `2026-12-21 18:30` | Mon | Denied: `OUTSIDE_PERMITTED_HOURS` |
| `2026-12-25T06:30Z` | `2026-12-25 10:00` | Fri | Denied: `WEEKDAY_NOT_PERMITTED` |
| `2027-01-01T06:30Z` | `2027-01-01 10:00` | Fri | Denied: `AFTER_END_DATE` |

*(Default Iran work week is `[6, 0, 1, 2, 3]` in `createDefaultAccessPolicy()`. Configurable per user in `Settings → Access Schedule`.)*

---

## Phase 8 — Two-Layer Authorization Enforcement

**Critical Principle:** **Hiding menus or buttons in the frontend is presentation only — it is NOT a security boundary.** Real enforcement lives in the backend middleware and database security rules.

| Layer | File(s) | What It Enforces | Status |
|---|---|---|---|
| **Layer 1: UI Presentation & Route Guard** | `src/components/layout/Shell.tsx`, `src/App.tsx`, `src/components/pages/SettingsPage.tsx`, `src/components/pages/SmartAssistantPage.tsx` | Filters sidebar/header nav items by `canAccessPage`; hides Export button if `!canPerformAction('ai.export')`; mounts `<AdminAccessSection />` only when `isPrimaryAdmin`; resolves direct URL pathnames (`resolvePageFromPathname`, including `/systems` → `landscape`) and renders `<AccessDeniedView showPageBackOnly />` on unauthorized deep links. | **Implemented and verified** |
| **Layer 2: Server API Middleware** | `server/auth.ts`, `server.ts` | `GET /api/auth/me` verifies ID token and computes authoritative permissions + server-time policy. `POST /api/ai/chat` runs `requireAuthorized({ requiredPage: 'smart-assistant', requiredAction: 'ai.chat' })`, returning `401` (missing/invalid/expired token) or `403` (unverified/unprovisioned/inactive/suspended/out-of-schedule/missing permission) and logging `ACCESS_DENIED`. | **Implemented and verified** |
| **Layer 3: Database Rules** | `firestore.rules` | Enforces `email_verified`, Primary Admin restriction, PII isolation, invite-gated claiming, immutable logs, and full schema validation even if a user calls Firestore directly from DevTools. | **Implemented and verified** |

### Known Limitation — Static SPA Bundle
Because `BASIS_02` is a client-side Vite SPA containing Phase 1 demo fixtures in `dist/`, anyone who fetches the static JS bundle can read bundled fixture constants. True server-side protection applies to `/api/ai/chat`, `/api/auth/me`, and every Firestore collection. For sensitive live data in future apps, serve data exclusively from authorized backend endpoints or database queries (**Recommended practice**).

---

## Phase 9 — Logging and Auditability

**Status:** **Implemented and verified** (code, rules, append-only enforcement, UI viewer).

| Log Stream | Storage | Writer | Reader | Immutable? | Event Types / Actions |
|---|---|---|---|---|---|
| **User Activity Logs** | `/activity_logs/{logId}` | Client (`recordActivityLog`) & Server (`logActivityAsUser` via `:commit` + `REQUEST_TIME`) | Admin (all) or User (own `userId`) | Yes (`update, delete: if false`) | `LOGIN_SUCCESS`, `LOGIN_FAILED`, `LOGOUT`, `SESSION_EXPIRED`, `ACCESS_DENIED`, `AI_CHAT_REQUEST`, `ACCOUNT_CREATED`, `ACCOUNT_UPDATED`, `ACCOUNT_STATUS_CHANGED`, `ROLE_CREATED`, `ROLE_UPDATED`, `ROLE_DELETED`, `ROLE_ASSIGNED`, `ACCESS_POLICY_CHANGED` |
| **Admin Audit Logs** | `/admin_audit_logs/{logId}` | Primary Admin (`recordAdminAuditLog`) | Primary Admin only | Yes (`update, delete: if false`) | `CREATE_USER`, `UPDATE_USER`, `ACTIVATE_USER`, `DEACTIVATE_USER`, `SUSPEND_USER`, `CREATE_ROLE`, `UPDATE_ROLE`, `DELETE_ROLE`, `ASSIGN_ROLES`, `UPDATE_ACCESS_POLICY`, `CREATE_INVITE`, `DELETE_INVITE` (includes `before`/`after` snapshots) |
| **Unauthenticated Login Failures** | Server `stdout` JSON | `POST /api/auth/login-failure` (rate-limited 20/min/IP) | Operators / Cloud Logging | N/A (log stream) | `{ event: "AUTH_LOGIN_FAILURE", email, errorCode, timestamp }` — **never accepts or logs passwords** |

- Log viewer in `AdminAccessSection.tsx` (Tab 4: **Activity Logs**) supports switching between **User Activity** and **Admin Audit Trail** with filters for user/email, event/action type, and date (`limit(100)` bounded queries).
- Denied page navigation in `src/App.tsx:76–89` deduplicates logs via `lastLoggedDeniedRef` so re-renders never spam Firestore.

---

## Phase 10 — Testing and Verification

Executed verification commands in `BASIS_02`:
- `compile_applet` (`vite build`) → **Succeeded**.
- `lint_applet` (`tsc --noEmit`) → **Exited 0**.
- `npm test` → **25/25 existing tests passed** (10 Action Catalog + 15 EMW Audit).
- `npx tsx tests/access_control_acceptance.test.ts` → **13/13 new access control policy tests passed** (14 `PageId`s, 3 actions, `401` unauth, `403` unverified, Primary Admin bypass, unprovisioned, inactive/suspended, policy validation, `Asia/Tehran` boundaries, RBAC, multi-role union + unknown filtering, role removal, pathname resolution, SHA-256 invite IDs).
- Production server smoke test (`NODE_ENV=production PORT=3099 node server.ts`) → **11/11 HTTP checks passed** (SPA routes + `/favicon.ico` `200`; `/api/missing` `404`; unauth/bad-token `/api/auth/me` & `/api/ai/chat` `401`; `/api/auth/login-failure` `204` with zero password leakage).

See [Acceptance Test Checklist](./USER_ACCESS_MANAGEMENT_ACCEPTANCE_CHECKLIST.md) for the complete interactive and automated test matrix.

---

## 3. Lessons Learned & Real Troubleshooting (BASIS_02 Incidents)

### Issue 1 — Confusing Pre-Authorized Invite With Email/Password Account Creation
- **Symptom:** Admin saved `javan.rc@gmail.com` expecting an Email/Password account with a verification email. The entry appeared under **Pending Pre-Authorized Invites**, was absent from **Provisioned Users**, Firebase Auth only contained the Primary Admin, and no email arrived.
- **Root Cause:** `AdminAccessSection.tsx:76` originally defaulted `userFormMode` to `'invite'`. In `src/services/accessService.ts`, `mode === 'invite'` and `mode === 'email-password'` are mutually exclusive: `invite` writes only to `/invites/{inviteId}` and never calls Firebase Auth or sends email.
- **Diagnosis:** Code trace proved `createUserWithEmailAndPassword` has zero writes to `/invites` and no fallback to `'invite'`.
- **Fix Applied:** Defaulted `userFormMode` to `'email-password'` and relabeled Invite mode explicitly as *"Pre-authorized Invite (No email sent · Google Sign-In)"*.

### Issue 2 — Misleading Email Delivery Status (Swallowed Error)
- **Symptom:** Even in `email-password` mode, any `sendEmailVerification` error would have been hidden while the UI claimed the email was sent.
- **Root Cause:** `src/services/accessService.ts:330` used `await sendEmailVerification(cred.user).catch(() => {})` and line 374 hardcoded `verificationSent: true`.
- **Fix Applied:** Replaced silent `.catch(() => {})` with explicit `try/catch` capturing `verificationSent: boolean` and `verificationError?: string`; updated `AdminAccessSection.tsx` to display a persistent error banner when `verificationSent === false` (removed the 5-second auto-hide on error toasts and added a dismiss button).

### Issue 3 — `auth/invalid-credential` for Invite-Only or Passwordless Users
- **Symptom:** Login attempts returned `auth/invalid-credential` first for `mtaghipourpars@gmail.com` (after enabling Email/Password before a password existed on the account) and later for `javan.rc@gmail.com` (which existed only as a pending invite in Firestore).
- **Root Cause:** `auth/invalid-credential` is Firebase Auth's unified error when an email has no password account or the password doesn't match.
- **Fix Applied:** Improved bilingual error guidance on `LoginPage.tsx`, added a **Forgot / Set password?** flow (`sendPasswordResetEmail` with neutral anti-enumeration response), and changed `/api/auth/login-failure` in `server.ts` from `console.warn` (stderr) to `console.log` (stdout) so expected user typos aren't surfaced as server crashes.

### Issue 4 — Firebase Dynamic Links Deprecation Warning
- **Context:** Firebase displays a deprecation notice regarding **Firebase Dynamic Links** in Console/documentation related to legacy deep-linking features.
- **Assessment:** **Not evidence of an Email/Password provisioning failure.** Web email verification links (`sendEmailVerification`) still work via standard Firebase Auth action URLs when configured; the missing Auth user for `javan.rc@gmail.com` was caused strictly by Issue 1 (`invite` mode bypassed `createUserWithEmailAndPassword`). Do not treat a generic deprecation banner as proof that user creation failed. *(Note: no Dynamic Links runtime error was observed in BASIS_02 source files or server logs.)*

### Issue 5 — Secondary Firebase Authentication Instance
- **Why Needed:** On the Firebase client SDK, calling `createUserWithEmailAndPassword(auth, email, password)` on the **primary** `auth` instance automatically signs in as the newly created user — kicking out the Primary Admin mid-session.
- **BASIS_02 Solution (`src/lib/firebase.ts:14–19`):** `getSecondaryAuth()` creates/reuses a named app instance (`'basis02-admin-provisioner'`) with the same `firebaseConfig`, creates the user and sends verification through it, and calls `firebaseSignOut(secondaryAuth)` in `finally` without touching the Primary Admin's session.
- **Scope Note:** This workaround is specific to **client-side Firebase Auth** when Admin SDK IAM (`admin.auth().createUser()`) is unavailable. Backends with full server-side IAM or other identity providers should provision users directly from an authenticated admin API.

### Issue 6 — Stale ID Token After Email Verification & `activity_logs` Permission Denied
- **Symptom:** `mtaghipourpars@gmail.com` (with `emailVerified: true` on the JS SDK user) received `Missing or insufficient permissions.` creating `activity_logs/act_...`.
- **Root Cause:** Two contributing factors: (a) `refreshAuthorization()` called `user.reload()` without `user.getIdToken(true)`, leaving a stale `email_verified: false` JWT claim cached for up to an hour; (b) ensuring `firestore.rules` was deployed to the exact named database (`deploy_firebase`).
- **Fix Applied:** Redeployed rules via `deploy_firebase`, added `forceRefresh = true` on `refreshAuthorization()`, and gated `activity_logs` writes in `AuthContext.tsx` on server-verified `data.emailVerified === true`.

### Issue 7 — Verification Email Rate Limiting (`auth/too-many-requests`)
- **Symptom:** Repeatedly clicking **Resend Verification** on `AccessDeniedView.tsx` triggered an unhandled promise rejection: `FirebaseError: Firebase: Error (auth/too-many-requests).`
- **Root Cause:** `handleResend` lacked a `try/catch` block and any button cooldown.
- **Fix Applied:** Added `try/catch` around `handleResend` and `handleRefresh`, bilingual feedback explaining Firebase's rate limit, and a 60-second cooldown timer.

### Issue 8 — Earlier `auth/operation-not-allowed`
- **Symptom:** First Email/Password login attempt returned `auth/operation-not-allowed`.
- **Root Cause:** `ProvisionFirebase` auto-enables only Google Sign-In; Email/Password must be manually enabled in Firebase Console (`Authentication → Sign-in method`).
- **Fix Applied:** Manual Console activation by project owner + clear `LoginPage.tsx` mapping for `auth/operation-not-allowed`.

---

## 4. Reusable Implementation Checklist

- [ ] **Repository Inspection** — Map existing framework, runtime, page IDs, genuine actions, APIs, and preservation list.
- [ ] **Architecture Approval** — Confirm identity provider, DB, user lifecycle, RBAC scope, schedule timezone, and demo vs. live boundary.
- [ ] **Infrastructure Setup** — Provision DB/auth (no billing upgrades without approval), configure env placeholders, enable auth providers, note manual Console tasks.
- [ ] **Primary Admin Bootstrap** — Define single verified bootstrap identity, block client self-elevation, enforce never-locked-out invariant.
- [ ] **Authentication** — Build login (no public registration), logout, email verification, password reset, token refresh after verification, safe error messages.
- [ ] **User Provisioning** — Clearly separate invite vs. direct-creation flows; never swallow email-send errors; preserve admin session during provisioning; keep error banners visible.
- [ ] **Roles & Permissions** — Dynamic role CRUD bound to real page/action allowlists; multi-role union; block deleting assigned roles; default-deny.
- [ ] **Access Schedules** — Validate date/weekday/time/timezone; evaluate strictly with server time; fail closed on invalid policy.
- [ ] **Backend Authorization** — Protect every non-public API with server-side token + role + status + schedule middleware; enforce DB rules independently of UI.
- [ ] **Logging** — Append-only activity & admin audit logs with server timestamps; never log passwords/tokens; rate-limit unauthenticated failure logging.
- [ ] **Security Validation** — Test unauth (`401`), bad token (`401`), unverified, inactive/suspended, out-of-schedule, unauthorized page/action (`403`), shadow fields, PII isolation.
- [ ] **Acceptance Testing** — Run existing regression tests + new policy/RBAC/route tests + production-mode HTTP smoke test.
- [ ] **Deployment Approval** — Never deploy to production or overwrite live URLs without explicit user approval.

---

## 5. AI Agent Execution Protocol for Future Projects

When implementing UAM in another project, follow these 12 rules:
1. Inspect before modifying.
2. Understand the existing application before proposing architecture.
3. Preserve existing pages, features, business logic, UI, and APIs unless explicitly authorized to change them.
4. Never invent requirements, page IDs, or fake permissions.
5. Ask for explicit approval before external infrastructure changes.
6. Never activate paid services or upgrade billing without explicit approval.
7. Implement one phase at a time.
8. Test each phase before proceeding.
9. Report actual verified results — never assumed success.
10. Do not deploy without explicit approval.
11. Maintain a clear distinction between DEMO data and LIVE data.
12. Keep implementation proportional to the application (do not engineer enterprise IAM into a demo).

### Required Phase-End Report Format
After each phase, report concisely:
- **What was inspected**
- **What was changed**
- **What was tested**
- **What passed**
- **What failed**
- **What remains**
- **What approval is required next**

---

## 6. Known Limitations & Unverified Items Summary

| Item | Classification | Detail |
|---|---|---|
| Static SPA bundle fixtures | **Known limitation** | Client-side demo fixtures in `dist/` remain readable to anyone loading the app; real enforcement covers APIs and Firestore. |
| No IAM token revocation / server `createUser` | **Known limitation** | Starter Tier lacks confirmed Admin SDK IAM; suspended users are blocked at app/API/rules layer rather than revoked in Auth. |
| Security rules ESLint plugin unavailable | **Known limitation** | `@firebase/eslint-plugin-security-rules` failed npm install due to registry mismatch on `@typescript-eslint/visitor-keys@8.77.0`. |
| Single `PRIMARY_ADMIN_EMAIL` | **Known limitation** | Updating admin email requires syncing `server.ts` env, `src/lib/accessPolicy.ts`, and `firestore.rules`. |
| Interactive Google invite-claim & live non-admin browser matrix | **Implemented but not fully verified** | Requires a second verified test account and live browser session; unit logic & rules are verified. |
| Firebase Console Email Templates & Authorized Domains | **Unverified** | Not readable from this workspace without Console access. |
| No production Cloud Run deployment executed | **Intentional hold** | Awaiting explicit user approval before publishing. |
