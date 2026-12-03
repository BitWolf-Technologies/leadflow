# LeadFlow REST API

Base URL: `/api` through the Next.js origin. Responses are JSON and `Cache-Control: no-store`. Browser mutations require `X-LeadFlow: 1`, an allowed `Origin` when present, and the session cookie. GET requests use the HTTP-only cookie automatically. Only the webhook endpoint substitutes a workspace-specific integration key for the session.

## Authentication

| Method / path       | Input                                           | Result                                           |
| ------------------- | ----------------------------------------------- | ------------------------------------------------ |
| POST `/auth/demo`   | `{role:"admin"                                  | "manager"                                        | "rep"}` | 201; private seed workspace and HTTP-only cookie |
| GET `/auth/me`      | Cookie                                          | Current user, workspace name/id, role and expiry |
| POST `/auth/login`  | `{email,password}` + existing workspace session | Verify fictional account; rotate session cookie  |
| POST `/auth/logout` | Cookie                                          | Revoke current token and clear cookie            |

Creating a demo is rate-limited to 15 per IP/hour. Login is limited to 20 attempts per IP/15 minutes; the API also has a 300 requests/IP/minute limit. Use one API instance for the bundled per-process limiter; a horizontally scaled release needs a shared rate-limit store.

## Capture and CRM

| Method / path               | Permission                          | Notes                                                                                         |
| --------------------------- | ----------------------------------- | --------------------------------------------------------------------------------------------- |
| POST `/enquiries`, `/leads` | All authenticated roles             | Valid lead + `Idempotency-Key` (8–100 characters); optional manager/admin `controlledFailure` |
| POST `/webhooks/:workspace` | `X-Webhook-Key` + `Idempotency-Key` | 202; source forced to Webhook, workspace expiry enforced                                      |
| POST `/imports`             | Manager/admin                       | `{csv}` + batch `Idempotency-Key` (8–80 characters); ≤50 rows / 100 KB                        |
| GET `/leads`                | Scoped                              | `q`, `stage`, `source`, `sort=newest                                                          | oldest | budget | name`, `page`, `limit` (≤100) |
| GET `/leads/:id`            | Scoped                              | Lead, populated owner, activities, tasks and assignments                                      |
| PATCH `/leads/:id`          | Scoped; assignment manager/admin    | `{stage?,assignee?}`; validates stage and representative workspace                            |
| POST `/leads/:id/notes`     | Scoped                              | `{text}` (plain text, ≤2,000 characters)                                                      |
| GET `/team`                 | Authenticated                       | Fictional team, no hashes                                                                     |
| GET `/tasks`                | Scoped                              | Up to 200 tasks ordered by completion and due date                                            |
| PATCH `/tasks/:id`          | Scoped                              | `{completed:boolean}`                                                                         |
| GET `/messages`             | Scoped                              | Latest 200 generated demo messages                                                            |
| PATCH `/messages/:id`       | Scoped                              | Mark a message read                                                                           |
| GET `/notifications`        | Scoped                              | Latest 30 internal notifications                                                              |
| PATCH `/notifications/read` | Scoped                              | Mark visible notifications read                                                               |

Lead input:

Manual follow-ups use `POST /tasks` with `{lead,title,dueAt}`. The API checks access to the lead, validates the due date, and transactionally records the task, activity and audit event.

```json
{
  "name": "Harper Sullivan",
  "email": "harper.sullivan@example.com",
  "phone": "+1 202 555 0199",
  "company": "Brightside Collective",
  "service": "Business automation",
  "budgetCents": 1500000,
  "message": "We would like to discuss a connected CRM.",
  "source": "Website"
}
```

Capture returns `{leadId,duplicate,replayed}`. New capture returns 201, duplicate capture 200; exact idempotent replay preserves the original duplicate classification. No request may set a workspace, owner or privileged role through lead input.

## Workflows and intelligence

| Method / path                  | Permission    | Notes                                                                                                 |
| ------------------------------ | ------------- | ----------------------------------------------------------------------------------------------------- |
| GET `/dashboard`, `/analytics` | Scoped        | Derived activity, totals, aggregation series and performance                                          |
| GET `/workflows`               | Authenticated | Workspace configuration                                                                               |
| POST `/workflows`              | Manager/admin | Strict configuration below, max25/workspace                                                           |
| PATCH `/workflows/:id`         | Manager/admin | Full configuration; writes a new immutable version                                                    |
| POST `/workflows/:id/test`     | Manager/admin | `{sample:LeadInput,execute?,controlledFailure?}`; preview conditions or queue a real sample execution |
| GET `/executions`              | Scoped        | Paginated latest runs                                                                                 |
| GET `/executions/:id`          | Scoped        | Version, event snapshot, checkpoints, error and attempts                                              |
| POST `/executions/:id/retry`   | Manager/admin | Failed only; 202 once recovery is accepted                                                            |
| GET `/audit`                   | Admin         | Latest100 sensitive mutation events                                                                   |
| POST `/settings/webhook-key`   | Admin         | Rotate integration key; returned once, only hash persisted                                            |
| POST `/settings/reset`         | Admin         | `{confirm:"RESET"}`; revoke old workspace and create fresh seed                                       |
| GET `/health`                  | Public        | 200/503 database + Redis readiness                                                                    |

Workflow configuration:

```json
{
  "name": "A thoughtful first response",
  "description": "Route and acknowledge every new enquiry.",
  "enabled": true,
  "trigger": "enquiry",
  "inactiveHours": 72,
  "conditions": [
    { "field": "duplicate", "operator": "equals", "value": false }
  ],
  "actions": [
    { "type": "assign", "value": "round_robin", "delayHours": 24 },
    { "type": "acknowledge", "value": "", "delayHours": 24 },
    { "type": "task", "value": "Arrange a discovery call", "delayHours": 24 }
  ]
}
```

Triggers: `enquiry`, `created`, `status_changed`, `followup_due`, `inactive`.
Condition fields: `service`, `budgetCents`, `source`, `duplicate`, `stage`, `assignee`; all must match. Only integer `budgetCents` supports `gte` / `lte`, other fields use `equals`.
Actions: `upsert`, `assign`, `task`, `status`, `acknowledge`, `notify`. No edges, jumps or cycle fields are accepted. Assignment references must be representatives in this workspace. Task delays and inactivity are bounded1–720 hours. Existing executions always use their saved version.

## Error handling

- 400: schema / CSV / identifier validation; includes field issue paths for Zod errors.
- 401: missing/expired session, incorrect password or invalid webhook key.
- 403: origin/header protection or role/record permission failure.
- 404: unknown or inaccessible record; cross-tenant IDs do not reveal existence.
- 409: idempotency conflict, conflicting duplicate identities, or invalid execution recovery state.
- 410: expired workspace at capture boundary.
- 422: demo resource limit.
- 429: abusive request rate.
- 500: generic error response; internal details remain in server logs.

All generated message bodies are inert plain text rendered by React. Search input is escaped before use in regular expressions. Database selectors and aggregation structure are built by server code, not accepted from request JSON.
