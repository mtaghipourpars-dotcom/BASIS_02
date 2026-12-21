# User Administration & Access Management — Acceptance Test Checklist

> **Document Type:** Executable Acceptance Test Matrix (Document C)  
> **Reference Implementation:** `BASIS_02` (`tests/access_control_acceptance.test.ts` + live server smoke test + manual browser/Console verification)  
> **Status Convention:** Mark each test as `PASS`, `FAIL`, `BLOCKED`, or `PENDING MANUAL VERIFICATION` during execution.

---

## Automated Baseline Verification Commands (BASIS_02)

| Check | Command / Tool | Last Recorded Result |
|---|---|---|
| Production build | `vite build` (`compile_applet`) | PASS (succeeded) |
| TypeScript check | `tsc --noEmit` (`lint_applet`) | PASS (exit code 0) |
| Existing regression suite | `npm test` | PASS (25/25: 10 Action Catalog + 15 EMW Audit) |
| Access policy unit tests | `npx tsx tests/access_control_acceptance.test.ts` | PASS (13/13) |
| Production HTTP smoke test | `NODE_ENV=production PORT=3099 node server.ts` | PASS (11/11 checks) |

---

## Acceptance Test Scenarios

### AT-01 — Primary Admin Login
- **Preconditions:** Primary Admin identity (`PRIMARY_ADMIN_EMAIL`) exists in Identity Provider with `email_verified = true`.
- **Steps:**
  1. Open the app while signed out.
  2. Sign in with Primary Admin via Google Sign-In or Email/Password.
  3. Inspect `GET /api/auth/me` response and app header.
- **Expected Result:** HTTP `200`, `isPrimaryAdmin: true`, `authorized: true`, all 14 pages and 3 supported actions enabled, **Administration** section visible inside Settings.
- **Evidence to Collect:** Network response of `/api/auth/me` (redacting token), screenshot of Settings Admin panel, `LOGIN_SUCCESS` entry in Activity Logs.
- **Pass/Fail Criteria:** PASS if authenticated, full access granted, and login recorded without errors; FAIL otherwise.

### AT-02 — Invalid Login Credentials & Safe Logging
- **Preconditions:** Signed out.
- **Steps:**
  1. Attempt Email/Password login with an invalid password or unprovisioned email.
  2. Inspect UI error message and server stdout/stderr logs.
- **Expected Result:** Generic invalid-credential message displayed (with guidance to use Google Sign-In or Forgot/Set Password); `POST /api/auth/login-failure` returns HTTP `204`; password string **never** appears in server logs or network response.
- **Evidence to Collect:** UI error screenshot, `POST /api/auth/login-failure` HTTP status, sanitized server log line (`event: AUTH_LOGIN_FAILURE`).
- **Pass/Fail Criteria:** PASS if rejected cleanly with zero password leakage and no unhandled exception.

### AT-03 — Pre-Authorized Invite Flow
- **Preconditions:** Signed in as Primary Admin; at least one dynamic role exists (e.g., `BASIS_VIEWER`).
- **Steps:**
  1. Open **Settings → Users → Create / Invite User**.
  2. Switch explicitly to **Pre-authorized Invite (No email sent · Google Sign-In)**.
  3. Enter name, email, status `Active`, role, and validity dates; click **Save User**.
  4. Verify Firestore `/invites/inv_<sha256[0..31]>` and Admin Audit Trail.
  5. *(Live claim step)* Sign in with that exact email via verified Google Sign-In.
- **Expected Result:** On save: banner explicitly states no email is sent; record appears under **Pending Pre-Authorized Invites** (not Provisioned Users); no Auth user is created; `CREATE_INVITE` audit log written. On verified login: invite atomically flips `claimed: true` and `/users/{uid}` is created with exact invite fields.
- **Evidence to Collect:** Pending Invites table row, `CREATE_INVITE` audit entry, post-login `/users/{uid}` record.
- **Pass/Fail Criteria:** PASS if invite stays separate from Auth accounts, displays honest copy, and claims atomically on verified login.

### AT-04 — Direct Email/Password Provisioning
- **Preconditions:** Signed in as Primary Admin; Email/Password provider enabled in IdP Console.
- **Steps:**
  1. Open **Settings → Users → Create / Invite User** (defaults to **Create Email/Password Account**).
  2. Enter name, unused email, temporary password (≥ 8 chars), status `Active`, role, and validity dates; click **Save User**.
  3. Confirm Primary Admin remains signed in after save.
  4. Check **Provisioned Users**, Identity Provider Users list, and Admin Audit Trail.
- **Expected Result:** Auth user created via isolated secondary auth instance; Primary Admin session uninterrupted; `/users/{uid}` created; `CREATE_USER` log written with `verificationSent` boolean. UI displays green confirmation **only** if `verificationSent === true`, otherwise a **persistent** error banner with the actual error code.
- **Evidence to Collect:** Provisioned Users row, IdP Users screenshot, `CREATE_USER` audit record, UI banner screenshot.
- **Pass/Fail Criteria:** PASS if Auth + DB records stay synced, admin stays signed in, and email-send status matches reality.

### AT-05 — Email Verification Gate & Rate-Limit Handling
- **Preconditions:** Newly created Email/Password user with `emailVerified = false`.
- **Steps:**
  1. Sign in as the unverified user.
  2. Confirm access is denied with `EMAIL_NOT_VERIFIED`.
  3. Click **Resend Verification** repeatedly.
  4. Verify the email via inbox link, then click **Re-check Access**.
- **Expected Result:** Unverified user sees `AccessDeniedView` (`EMAIL_NOT_VERIFIED`) and gets `403` on `/api/ai/chat`; clicking resend triggers a 60-second cooldown and catches `auth/too-many-requests` gracefully with bilingual message (no unhandled rejection). After verification + **Re-check Access**, token force-refreshes (`getIdToken(true)`) and user enters the app.
- **Evidence to Collect:** Denial screen screenshot, console log showing zero unhandled rejections, post-verification `/api/auth/me` returning `emailVerified: true`.
- **Pass/Fail Criteria:** PASS if unverified access is blocked, rate limit is handled cleanly, and verified re-check succeeds immediately without waiting for token expiry.

### AT-06 — Dynamic Role Creation & Validation
- **Preconditions:** Signed in as Primary Admin.
- **Steps:**
  1. Open **Settings → Roles & Permissions → Create Role**.
  2. Enter name, description, select specific pages (e.g., `home`, `database`) and actions (e.g., `settings.appearance`); save.
  3. Attempt to write an unknown page ID directly via Firestore client/rules test.
- **Expected Result:** Valid role saved in `/roles/{roleId}` with `CREATE_ROLE` audit entry; unknown page/action IDs rejected by `firestore.rules` allowlist and dropped by `computeEffectivePermissions()`.
- **Evidence to Collect:** Role card screenshot, `CREATE_ROLE` audit entry, automated test #10 (`tests/access_control_acceptance.test.ts`).
- **Pass/Fail Criteria:** PASS if valid roles persist and unknown identifiers are rejected/dropped.

### AT-07 — Role Assignment & Modification
- **Preconditions:** Provisioned active user and at least two roles.
- **Steps:**
  1. Assign Role A + Role B to the user in **Settings → Users → Edit**.
  2. Verify effective permissions equal the union of Role A and Role B.
  3. Remove Role B and save.
  4. Refresh or call `/api/auth/me` as the user.
- **Expected Result:** Multi-role union applies when both are assigned; removing Role B immediately revokes Role B's pages/actions on next server check; `ASSIGN_ROLES` audit entry records `before` and `after` arrays.
- **Evidence to Collect:** Audit trail `before`/`after` diff, automated tests #10 & #11.
- **Pass/Fail Criteria:** PASS if permission changes take effect immediately and audit diff matches.

### AT-08 — Role Deletion Protection
- **Preconditions:** Role assigned to at least one user **or** unclaimed invite.
- **Steps:**
  1. Attempt to delete the assigned role in **Settings → Roles & Permissions**.
  2. Unassign the role from all users/invites and delete again.
- **Expected Result:** Deletion blocked with clear error when assigned to any user or invite; succeeds once unassigned and logs `DELETE_ROLE`.
- **Evidence to Collect:** Error banner screenshot on blocked delete; `DELETE_ROLE` log on allowed delete.
- **Pass/Fail Criteria:** PASS if assigned roles cannot be deleted and orphan references are prevented.

### AT-09 — Page Permission Restrictions & Navigation Filtering
- **Preconditions:** Active user within schedule assigned only `['home', 'database']`.
- **Steps:**
  1. Sign in as the user.
  2. Inspect sidebar and header buttons.
- **Expected Result:** Only `Home` and `Database & Storage` appear; Settings, Smart AI Auditor quick button, Alerts bell, and Reports help icon are hidden.
- **Evidence to Collect:** Screenshot of filtered sidebar/header.
- **Pass/Fail Criteria:** PASS if unauthorized navigation items are hidden.

### AT-10 — Direct URL / Deep-Link Enforcement
- **Preconditions:** Same restricted user from AT-09 (`['home', 'database']` only).
- **Steps:**
  1. Navigate directly to `/settings` and `/smart-assistant` in the browser address bar.
  2. Navigate directly to `/database` and `/systems` (alias for `landscape`).
- **Expected Result:** `/settings` and `/smart-assistant` render `AccessDeniedView` (`PAGE_PERMISSION_DENIED`) and record a deduplicated `ACCESS_DENIED` activity log; `/database` loads normally; `/systems` resolves to `landscape` and is denied if not granted.
- **Evidence to Collect:** `AccessDeniedView` screenshot, `ACCESS_DENIED` log entry, automated test #12.
- **Pass/Fail Criteria:** PASS if direct URL entry cannot bypass page permissions.

### AT-11 — Action Permission Restrictions
- **Preconditions:** User has `smart-assistant` page permission **with** and **without** `ai.export` / `ai.chat`.
- **Steps:**
  1. Without `ai.export`: verify **Export Audit Log** button is hidden and `exportReport()` returns early.
  2. Without `ai.chat`: send `POST /api/ai/chat` with the user's Bearer ID token.
- **Expected Result:** Export button hidden without `ai.export`; `POST /api/ai/chat` returns HTTP `403` (`ACTION_PERMISSION_DENIED`) and logs `ACCESS_DENIED`.
- **Evidence to Collect:** HTTP `403` response JSON, `ACCESS_DENIED` log entry, automated test #9.
- **Pass/Fail Criteria:** PASS if both UI and backend deny unauthorized actions.

### AT-12 — Access Schedule Restrictions (Dates, Weekdays, Hours, Timezone)
- **Preconditions:** Active user with schedule configured in `Asia/Tehran` (UTC+03:30).
- **Steps:**
  1. Evaluate timestamps before `startDate`, after `endDate`, on disallowed weekday (e.g., Friday), before `dailyStartTime`, after `dailyEndTime`, and inside the valid window.
  2. Test with a null or malformed policy.
- **Expected Result:** Exact denial codes (`BEFORE_START_DATE`, `AFTER_END_DATE`, `WEEKDAY_NOT_PERMITTED`, `OUTSIDE_PERMITTED_HOURS`, `INVALID_ACCESS_POLICY`); valid Tehran time passes even if server runs in UTC.
- **Evidence to Collect:** Automated tests #7 and #8 (`tests/access_control_acceptance.test.ts` — 13/13 PASS).
- **Pass/Fail Criteria:** PASS if all boundary cases fail closed and match target timezone math.

### AT-13 — User Status Changes (`Inactive` / `Active`)
- **Preconditions:** Provisioned user with valid role and schedule.
- **Steps:**
  1. Primary Admin clicks **Deactivate** (`Active` → `Inactive`).
  2. User refreshes app or calls `/api/auth/me` or `POST /api/ai/chat`.
  3. Primary Admin clicks **Activate** (`Inactive` → `Active`).
- **Expected Result:** While `Inactive`, `/api/auth/me` returns `authorized: false, reason: ACCOUNT_INACTIVE` and `/api/ai/chat` returns HTTP `403`; `DEACTIVATE_USER` / `ACTIVATE_USER` logged.
- **Evidence to Collect:** Denial screen, HTTP `403`, audit entries, automated test #6.
- **Pass/Fail Criteria:** PASS if deactivation blocks immediately and reactivation restores access.

### AT-14 — User Suspension
- **Preconditions:** Active provisioned user.
- **Steps:**
  1. Primary Admin suspends the user (from Users table or Access Schedule tab).
  2. User attempts page load and API call.
- **Expected Result:** Denied immediately with `ACCOUNT_SUSPENDED` (`403` on API); `SUSPEND_USER` logged with `before`/`after`. *(Note: Auth token revocation is a documented Starter-Tier limitation — app/API/rules enforce suspension synchronously.)*
- **Evidence to Collect:** Denial screen, audit entry, automated test #6.
- **Pass/Fail Criteria:** PASS if suspended user loses app and API access immediately.

### AT-15 — Expired Access Validity
- **Preconditions:** Active user whose `endDate` is earlier than current server date in `policy.timeZone`.
- **Steps:**
  1. User signs in or calls `/api/ai/chat`.
  2. Admin extends `endDate` using **+30 days** button and saves.
- **Expected Result:** Denied with `AFTER_END_DATE` (`403`) before extension; allowed after extension; `UPDATE_ACCESS_POLICY` logged.
- **Evidence to Collect:** Denial code, updated schedule, automated test #8.
- **Pass/Fail Criteria:** PASS if expired access is blocked strictly against server time and restored on extension.

### AT-16 — Backend API Authorization (Missing / Invalid Token)
- **Preconditions:** Running server (`node server.ts` or dev server).
- **Steps:**
  1. Send `GET /api/auth/me` without header and with `Authorization: Bearer invalid.jwt.token`.
  2. Send `POST /api/ai/chat` without header and with `Authorization: Bearer invalid.jwt.token`.
- **Expected Result:** All four requests return HTTP `401`.
- **Evidence to Collect:** Production smoke test output (all 4 returned `401` on `PORT=3099`).
- **Pass/Fail Criteria:** PASS if every missing/invalid token returns `401` and never invokes Gemini.

### AT-17 — Activity Logs & Immutability
- **Preconditions:** Login, logout, denial, and AI events have occurred.
- **Steps:**
  1. Primary Admin opens **Settings → Activity Logs → User Activity** and tests filters (user, event, date).
  2. Attempt `updateDoc` or `deleteDoc` on `/activity_logs/{id}` from client.
  3. Attempt to read another user's activity log as a non-admin.
- **Expected Result:** Admin sees filtered events; updates/deletes denied by `firestore.rules` (`allow update, delete: if false`); cross-user reads denied.
- **Evidence to Collect:** Filtered table screenshot, rules verification in `firestore.rules:377–390`.
- **Pass/Fail Criteria:** PASS if logs persist, filter accurately, isolate per user, and are immutable.

### AT-18 — Admin Audit Logs & Immutability
- **Preconditions:** Admin mutations performed (`CREATE_USER`, `CREATE_INVITE`, `CREATE_ROLE`, `ASSIGN_ROLES`, `UPDATE_ACCESS_POLICY`, etc.).
- **Steps:**
  1. Primary Admin opens **Settings → Activity Logs → Admin Audit Trail**.
  2. Verify `before` and `after` snapshots appear.
  3. Verify non-admin cannot read or write `/admin_audit_logs`.
- **Expected Result:** Complete trail visible only to Primary Admin; non-admin access denied; update/delete denied for all users including admin.
- **Evidence to Collect:** Audit trail screenshot, `firestore.rules:395–406`.
- **Pass/Fail Criteria:** PASS if mutations are recorded with `before`/`after` and strictly immutable.

### AT-19 — Session Logout
- **Preconditions:** Signed-in authorized user.
- **Steps:**
  1. Click the Sign Out button (`#logoutBtn`) in the app header.
  2. Try navigating back or calling a protected API with the old cleared session.
- **Expected Result:** `LOGOUT` recorded in Activity Logs (when verified), Firebase session signed out, `AuthContext` state cleared, app returns to `LoginPage`.
- **Evidence to Collect:** Redirect to `LoginPage`, `LOGOUT` entry in Activity Logs.
- **Pass/Fail Criteria:** PASS if session clears completely and protected screens are inaccessible afterward.

### AT-20 — Regression & Unchanged Existing Functionality
- **Preconditions:** Authorized user with access to existing monitoring pages.
- **Steps:**
  1. Run `npm test`.
  2. Open Home, Landscape, Jobs & Processes, Database, Smart AI Auditor, and Settings.
- **Expected Result:** All 25 existing tests pass unchanged; all 14 pages, bilingual EN/FA RTL/LTR toggle, charts, KPIs, and Smart AI Auditor fallback chain behave identically to baseline.
- **Evidence to Collect:** `npm test` output (`25 passed, 0 failed`), visual spot check.
- **Pass/Fail Criteria:** PASS if zero regressions exist.
