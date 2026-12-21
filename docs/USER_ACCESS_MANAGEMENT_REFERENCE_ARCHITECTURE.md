# User Administration & Access Management — Reference Architecture

> **Document Type:** Technology-Independent Reference Architecture (Document D)  
> **Companion Documents:**  
> - [Technical Implementation Guide](./USER_ACCESS_MANAGEMENT_IMPLEMENTATION_GUIDE.md)  
> - [Reusable AI Master Prompt](./REUSABLE_USER_ACCESS_MANAGEMENT_MASTER_PROMPT.md)  
> - [Acceptance Test Checklist](./USER_ACCESS_MANAGEMENT_ACCEPTANCE_CHECKLIST.md)

---

## 1. Architectural Principles

This reference architecture separates **identity**, **directory state**, **permission definition**, **time-based access policy**, **enforcement**, and **auditability** so the design stays portable across any frontend framework, server runtime, database, or identity provider.

1. **Closed by default:** No public registration unless explicitly required.
2. **Default-deny authorization:** Missing profiles, missing policies, unknown pages/actions, or backend failures all evaluate to **deny**.
3. **Server-authoritative decisions:** Token verification, role evaluation, and schedule/time evaluation execute on a trusted server (and are mirrored in database security rules). Frontend visibility is presentation only.
4. **Proportional complexity:** Built for demos, internal tools, and mid-sized web apps without forcing enterprise IAM infrastructure (SAML/SCIM/MFA orchestration) unless requested.
5. **Credential isolation:** Passwords and long-lived tokens are delegated exclusively to the Identity Provider and never stored in application records or logs.
6. **Immutable auditability:** User activity logs and admin mutation audit trails are append-only with server-assigned timestamps.

---

## 2. System Topology & Logical Components

```mermaid
flowchart TB
    subgraph Client[Client Application]
        UI[Existing App Pages & Shell]
        AdminUI[12. Administration UI]
        LoginUI[Login / Verification / Denied UI]
    end

    subgraph Identity[External Identity Layer]
        IdP[1. Authentication Provider]
    end

    subgraph Backend[Trusted Server Layer]
        MW[9. Server Authorization Middleware]
        PermEval[7. Permission Evaluator]
        PolicyEval[8. Access Policy Evaluator]
        APIs[Protected App APIs]
    end

    subgraph Data[Persistent Store + Rules]
        AdminDir[3. Primary Administrator Marker]
        UserDir[2. User Directory]
        ProvSvc[4. User Provisioning Service]
        InvSvc[5. Invitation Service]
        RoleMgr[6. Dynamic Role Manager]
        ActLog[10. Activity Logger]
        AudLog[11. Admin Audit Logger]
    end

    LoginUI -->|Authenticate| IdP
    IdP -->|Verified Token / Claims| UI
    UI -->|Bearer Token| MW
    MW -->|Cryptographically Verify| IdP
    MW -->|Read Admin Marker| AdminDir
    MW -->|Read User Profile| UserDir
    MW -->|Read Assigned Roles| RoleMgr
    MW --> PolicyEval
    MW --> PermEval
    MW -->|Allow + Context| APIs
    MW -->|Record Denials / Calls| ActLog
    AdminUI --> ProvSvc
    AdminUI --> InvSvc
    AdminUI --> RoleMgr
    ProvSvc -->|Create Identity| IdP
    ProvSvc --> UserDir
    ProvSvc --> AudLog
    InvSvc -->|Store Invite| UserDir
    InvSvc --> AudLog
    AdminUI -->|Read Bounded Queries| ActLog
    AdminUI -->|Read Bounded Queries| AudLog
```

### Component Responsibilities

| # | Logical Component | Primary Responsibility | Trust Level |
|---|---|---|---|
| 1 | **Authentication Provider** | Verifies user credentials (password, SSO/OAuth), manages email verification and password reset, issues signed identity tokens. | External trusted authority |
| 2 | **User Directory** | Stores application-level user records (`uid`, `email`, `displayName`, `status`, `roles`, `accessPolicy`, timestamps). Never stores passwords. | Protected by DB rules + server |
| 3 | **Primary Administrator** | Immutable bootstrap identity marker guaranteeing administrative control without self-elevation or schedule lockout. | Read-only from clients; backend/config seeded |
| 4 | **User Provisioning Service** | Creates direct credential accounts + directory records, preserves the admin's active session, captures real email-verification delivery outcomes. | Admin-only |
| 5 | **Invitation Service** | Stores pre-authorized invitations for verified identities (no Auth account created, optional email delivery) and performs atomic invite-to-user claiming on first verified sign-in. | Admin creates; matching verified user claims once |
| 6 | **Dynamic Role Manager** | CRUD lifecycle for reusable roles bound to strict allowlists of real pages/routes and executable actions; blocks deleting roles referenced by users or pending invites. | Admin writes; verified users read assigned roles |
| 7 | **Permission Evaluator** | Pure deterministic function combining assigned roles into `{ isAdmin, pages[], actions[] }`, filtering out unknown IDs, enforcing default-deny. | Shared pure logic (server-authoritative) |
| 8 | **Access Policy Evaluator** | Pure deterministic function validating date window, weekday allowlist, daily hour window, and IANA timezone against **server time**. | Shared pure logic (server-authoritative) |
| 9 | **Server Authorization Middleware** | Intercepts protected API calls, verifies signed token, loads admin/user/roles, evaluates status + schedule + permissions, returns `401`/`403` fail-closed. | Trusted backend boundary |
| 10 | **Activity Logger** | Records append-only authentication, denial, API usage, and lifecycle events with server-generated timestamps and bounded metadata. | Append-only |
| 11 | **Admin Audit Logger** | Records append-only administrative mutations with `adminUserId`, `action`, `targetType`, `targetId`, and `before`/`after` snapshots. | Append-only, Admin-read-only |
| 12 | **Administration UI** | Compact Primary-Admin-only interface (Users, Roles & Permissions, Access Schedule, Activity & Audit Logs) integrated into existing Settings chrome. | Presentation only |

---

## 3. Technology Mapping Table

| Logical Component | BASIS_02 Implementation | Alternative Implementations |
|---|---|---|
| **Authentication Provider** | Firebase Authentication (Email/Password + Google Sign-In popup) | Auth0, Clerk, Keycloak, AWS Cognito, Supabase Auth, OIDC/OAuth2 provider |
| **User Directory** | Cloud Firestore (`/users/{uid}`, `/invites/{inviteId}`, `/admins/{uid}`) | PostgreSQL, MySQL, SQL Server, MongoDB, DynamoDB, SQLite (single-node) |
| **Authorization Middleware** | Express 5 middleware (`server/auth.ts`: `verifyIdToken` + caller-token Firestore REST) | FastAPI/Django deps, NestJS Guards, ASP.NET Authorization Policies, Go/Gin middleware, API Gateway authorizers |
| **Roles & Permissions** | Dynamic Firestore documents (`/roles/{roleId}`) + pure TS evaluator (`src/lib/accessPolicy.ts`) | SQL `roles`, `role_permissions`, `user_roles` tables; Casbin; OPA/Rego |
| **Access Schedule Engine** | Pure TS module using `Intl.DateTimeFormat` + server `Date.now()` | Equivalent library in Python (`zoneinfo`), Go (`time.LoadLocation`), Java (`ZonedDateTime`), .NET (`TimeZoneInfo`) |
| **Activity & Admin Audit Logs** | Append-only Firestore collections (`/activity_logs`, `/admin_audit_logs`) + stdout JSON for unauth failures | PostgreSQL append-only tables, Cloud Logging, Datadog, OpenTelemetry, ELK, S3 WORM logs |
| **Database Security Layer** | `firestore.rules` (Zero-Trust rules deployed to named DB) | PostgreSQL Row-Level Security (RLS), backend repository-layer guards |
| **Frontend & Admin UI** | React 19 + TypeScript + Vite + Tailwind CSS | Next.js, Vue, Nuxt, Angular, SvelteKit, Server-Rendered HTML/HTMX |
| **Backend Runtime** | Express 5 on Node.js 22 (`server.ts`) | Fastify, Hono, Next.js Route Handlers, Python FastAPI, Go, Java Spring, .NET |

---

## 4. Authorization Decision Flow (Reference Sequence)

```mermaid
flowchart TD
    Req[Incoming Protected Request] --> Tok{Valid signed token?}
    Tok -->|No / Expired| R401[HTTP 401 UNAUTHENTICATED / SESSION_EXPIRED]
    Tok -->|Yes| Ver{Identity / Email Verified?}
    Ver -->|No| R403V[HTTP 403 EMAIL_NOT_VERIFIED]
    Ver -->|Yes| Adm{Is Primary Admin?}
    Adm -->|Yes| Allow[HTTP 200 ALLOWED - Full Access]
    Adm -->|No| Usr{User Record Exists?}
    Usr -->|No| R403U[HTTP 403 ACCOUNT_NOT_PROVISIONED]
    Usr -->|Yes| Sts{Status == Active?}
    Sts -->|Inactive| R403I[HTTP 403 ACCOUNT_INACTIVE]
    Sts -->|Suspended| R403S[HTTP 403 ACCOUNT_SUSPENDED]
    Sts -->|Active| Pol{Server Time Within Access Policy?}
    Pol -->|Invalid / Missing| R403P[HTTP 403 INVALID_ACCESS_POLICY]
    Pol -->|Before / After / Weekday / Hours| R403T[HTTP 403 Schedule Denial Code]
    Pol -->|OK| Role{Has Required Page / Action / Admin?}
    Role -->|No| R403R[HTTP 403 PERMISSION_DENIED]
    Role -->|Yes| AllowUser[HTTP 200 ALLOWED - Effective Permissions]
```

---

## 5. Canonical Data Model Concepts (Database-Agnostic)

```json
{
  "UserAccount": {
    "uid": "string (1..128, alphanumeric/_/-)",
    "email": "string (normalized lowercase email)",
    "displayName": "string (1..120)",
    "status": "Active | Inactive | Suspended",
    "roles": ["role_id_1", "role_id_2"],
    "accessPolicy": {
      "startDate": "YYYY-MM-DD",
      "endDate": "YYYY-MM-DD",
      "permittedWeekdays": [6, 0, 1, 2, 3],
      "dailyStartTime": "08:00",
      "dailyEndTime": "18:00",
      "timeZone": "Asia/Tehran"
    },
    "inviteId": "optional inv_<hash>",
    "createdAt": "server timestamp",
    "updatedAt": "server timestamp",
    "lastLoginAt": "server timestamp | null"
  },
  "Role": {
    "roleId": "string (slug, 1..128)",
    "name": "string (1..80)",
    "description": "string (0..300)",
    "permissions": {
      "pages": ["<canonical-page-id>"],
      "actions": ["<canonical-action-id>"]
    },
    "createdAt": "server timestamp",
    "updatedAt": "server timestamp"
  }
}
```

> **Relational adaptation note:** In SQL databases, replace the embedded `roles` array and `permissions` object with normalized join tables (`user_roles`, `role_page_permissions`, `role_action_permissions`) with `ON DELETE RESTRICT` foreign keys to enforce the same role-deletion protection at the database level.

---

## 6. Reference API Authorization Pattern

Adapted from `server/auth.ts` and `server.ts`:

```ts
// 1. Session verification endpoint (called on login & reload)
app.get('/api/auth/me', async (req, res) => {
  const result = await verifyAndLoadCaller(req);
  if (!result.ok) {
    return res.status(result.status).json({ error: result.message, reason: result.reason });
  }
  const { ctx } = result;
  return res.json({
    serverTimeIso: ctx.serverTimeIso,
    uid: ctx.uid,
    email: ctx.email,
    emailVerified: ctx.emailVerified,
    isPrimaryAdmin: ctx.isPrimaryAdmin,
    authorized: ctx.decision.allowed,
    reason: ctx.decision.reason,
    user: ctx.userRecord,
    effectivePermissions: ctx.decision.effectivePermissions,
  });
});

// 2. Protected business endpoint using declarative authorization middleware
app.post(
  '/api/protected-resource',
  requireAuthorized({ requiredPage: '<page-id>', requiredAction: '<action-id>' }),
  async (req, res) => {
    // Handler executes ONLY after token, verification, status, server-time schedule,
    // and RBAC permission checks have all succeeded.
  }
);
```

### Zero-IAM vs. Privileged-Backend Pattern
- **Zero-IAM / Starter-Tier Pattern (used in BASIS_02):** Server performs cryptographic `verifyIdToken(token)` only and forwards the caller's own Bearer token to the database REST API so database security rules remain enforced without storing service-account keys.
- **Full-IAM Backend Pattern (recommended for production with dedicated cloud IAM):** Server holds scoped least-privilege service identity, can provision/disable/revoke users directly from server endpoints, and writes audit logs from a fully trusted backend context.
