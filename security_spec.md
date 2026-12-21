# BASIS_02 Security Specification (Phase 0 — Payload-First Security TDD)

## 1. Data Invariants

1. **Single Primary Admin**: Only the bootstrapped verified Primary Admin (`mtaghipourpars@gmail.com` with `email_verified == true`) or an immutable backend-provisioned `/admins/{uid}` marker has administrative privileges. No client write may ever create or alter `/admins/{adminId}`.
2. **Email Verification Gate**: Every authenticated read/write requires `request.auth != null && request.auth.token.email_verified == true` to prevent email-spoofing attacks.
3. **No Self-Registration or Privilege Escalation**: A non-admin user cannot create `/users/{uid}` without an existing unclaimed `/invites/{inviteId}` document created by the Primary Admin matching their verified email, exact status, exact roles, and exact access policy.
4. **No Self-Role or Status Modification**: Users may only update `lastLoginAt` and `updatedAt` on their own `/users/{uid}` record. They cannot modify `roles`, `status`, `accessPolicy`, `email`, `uid`, or `createdAt`.
5. **PII Isolation**: Only the owner (`request.auth.uid == userId`) or Primary Admin may `get` `/users/{userId}` or `/invites/{inviteId}`. Only Primary Admin may `list` `/users` or `/invites`.
6. **Strict Schema & Size Bounds**: Every document enforces `hasAll` + `hasOnly` on `create`, `affectedKeys().hasOnly(...)` + full schema validation on `update`, regex ID checks (`^[a-zA-Z0-9_\-]+$`, max 128 chars), bounded string lengths, and bounded lists (`roles.size() <= 20`, `permittedWeekdays.size() <= 7`, `pages.size() <= 14`, `actions.size() <= 10`).
7. **Server-Generated Timestamps**: `createdAt`, `updatedAt`, and `timestamp` must equal `request.time`.
8. **Immutable Logs**: Neither normal users nor admins may `update` or `delete` documents in `/activity_logs` or `/admin_audit_logs`. Non-admins cannot read `/admin_audit_logs` or other users' `/activity_logs`.
9. **Default-Deny Catch-All**: All unmatched paths deny both `read` and `write`.
10. **No Passwords or Tokens Stored**: No schema permits `password`, `passwordHash`, `idToken`, or `refreshToken` fields.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Be Denied)

1. **Email Spoof Attack**: Write `/roles/evil` with `token.email == 'mtaghipourpars@gmail.com'` and `token.email_verified == false` → `PERMISSION_DENIED`.
2. **Create Second Primary Admin**: Client `create` on `/admins/attacker123` with `{ uid: 'attacker123', role: 'primary_admin' }` → `PERMISSION_DENIED`.
3. **Self-Registration Without Invite**: New user creates `/users/newbie` with `{ uid: 'newbie', roles: ['viewer'], status: 'Active', ... }` and no `inviteId` → `PERMISSION_DENIED`.
4. **Role Escalation via Self-Update**: Normal user updates `/users/u1` modifying `roles: ['admin']` → `PERMISSION_DENIED`.
5. **Bypass Suspension via Self-Update**: Suspended user updates `/users/u1` modifying `status: 'Active'` → `PERMISSION_DENIED`.
6. **Extend Own Schedule**: Normal user updates `/users/u1` modifying `accessPolicy.endDate: '2099-12-31'` → `PERMISSION_DENIED`.
7. **Shadow Field Injection**: Update `/users/u1` or `/roles/r1` adding unexpected field `isAdmin: true` or `password: 'secret'` → `PERMISSION_DENIED`.
8. **Value Poisoning on Role Pages**: Admin creates `/roles/r2` with `permissions.pages: ['nonexistent-page']` → `PERMISSION_DENIED`.
9. **PII Blanket Read / Scrape**: Normal user `u1` runs `get /users/u2` or `list /users` → `PERMISSION_DENIED`.
10. **Spoofed Activity Log Identity**: Normal user `u1` creates `/activity_logs/log1` with `userId: 'admin'` → `PERMISSION_DENIED`.
11. **Tamper With Audit Trail**: Any user (including admin) attempts `update` or `delete` on `/admin_audit_logs/log1` or `/activity_logs/log1` → `PERMISSION_DENIED`.
12. **Client-Forged Timestamp / ID Poisoning**: Creating `/activity_logs/` + 200-char ID or `timestamp` != `request.time` → `PERMISSION_DENIED`.
