# Architecture and data integrity

## Application boundaries

```mermaid
flowchart LR
  Visitor[Browser / Next.js] -->|same-origin /api proxy| API[Express API]
  Integration[Test webhook] -->|workspace-bound key| API
  API -->|Mongoose transactions| Mongo[(MongoDB replica set)]
  Mongo -->|execution outbox polling| Dispatcher[Dedicated Node worker]
  Dispatcher --> Redis[(Persistent Redis / BullMQ)]
  Redis --> Consumer[BullMQ consumer]
  Consumer -->|transaction per step| Mongo
  Mongo -->|scoped API queries| API
  API -->|TanStack Query polling| Visitor
```

The web application never sees database credentials. Next.js proxies HTTP traffic; Express owns authentication, role checks, validation, business rules and database access. The worker is a separate long-lived process. Redis is a broker with `noeviction`, not an expendable cache.

## Tenant and identity model

`Workspace` is the fictional business boundary. Every business collection contains a required ObjectId `workspace` reference. Demo entry transactionally creates a private workspace, five users, 28 meaningful leads, stages, tasks, history, messages and workflows. No visitor uses a global mutable seed workspace.

Sessions contain a SHA-256 digest of a cryptographically random 256-bit opaque token. The raw token exists only in an HTTP-only cookie with a 24-hour expiry. Production sets `Secure`; all cookies use `SameSite=Lax`. Every request checks the session, active workspace, expiry and current user. Passwords use bcrypt with cost 12. Role changes invalidate the current token and create a new session. Reset invalidates all sessions in the old workspace and starts a new seeded workspace. MongoDB session TTL is supplemented by explicit server expiry checks.

The intentionally public demo password can switch roles **inside the current private workspace**. This is separate from cross-tenant isolation. The application is an exploration sandbox, not production employee identity management.

Representatives see assigned leads and their related tasks, messages, executions, notifications and analytics. Managers have business-wide access. Only administrators can read the audit trail, rotate integration keys and reset a workspace. Backend checks do not rely on hidden buttons.

## Collections and references

| Model                 | Relationships and integrity                                                                                                                       |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Workspace             | Expiry, activation, atomic capture/workflow quota counters, round-robin counter, hashed webhook key                                               |
| User                  | Workspace; unique `(workspace,email)`; password excluded from normal queries                                                                      |
| Session               | Workspace → User; unique token digest; TTL on `expiresAt`                                                                                         |
| Lead                  | Workspace → User assignee; unique normalized email and partial unique normalized phone per workspace; stage/owner/time indexes; integer USD cents |
| LeadActivity          | Workspace → Lead / actor User; original enquiry, duplicates, notes, stage and automation events                                                   |
| LeadAssignment        | Workspace → Lead / User / optional actor; preserves assignment history                                                                            |
| PipelineStage         | Workspace; ordered seven-stage configuration                                                                                                      |
| FollowUpTask          | Workspace → Lead / User; unique `(workspace,effectKey)`; completion/due-time index                                                                |
| Workflow              | Workspace; current configuration and version number                                                                                               |
| WorkflowVersion       | Workspace → Workflow; immutable snapshot, unique `(workflow,version)`                                                                             |
| WorkflowNode          | Embedded action documents in each configuration/version; bounded to ten actions by request validation                                             |
| WorkflowExecution     | Workspace → Lead / Workflow / WorkflowVersion; unique event/workflow tuple; snapshot and retry metadata; acts as durable outbox                   |
| WorkflowStepExecution | Embedded completed-step documents in execution; effect and checkpoint commit in the same transaction                                              |
| MessageTemplate       | Workspace; fictional acknowledgement template seed                                                                                                |
| DemoMessage           | Workspace → Lead; unique effect key prevents duplicate delivery records                                                                           |
| Notification          | Workspace → Lead / recipient User; read state                                                                                                     |
| AuditLog              | Workspace → actor; sensitive mutation history                                                                                                     |
| CaptureReceipt        | Workspace → Lead; unique idempotency key + normalized request fingerprint                                                                         |
| Migration             | Unique version and application timestamp                                                                                                          |

The two embedded document models deliberately avoid unnecessary collections and joins while preserving immutable workflow snapshots and execution detail. Mongoose validation, strict shared Zod input schemas, compound indexes and transaction boundaries enforce integrity.

## Capture, duplicate handling and idempotency

1. Validate a strict schema; reject unknown fields, markup and invalid monetary values.
2. Trim/lowercase email. Normalize phone to digits, converting an international `00` prefix. Country-code digits must be supplied consistently; this is not a full international phone-number inference service.
3. Start a MongoDB transaction and require an active workspace.
4. Look up `(workspace,Idempotency-Key)`. An identical normalized payload replays the result. Different content returns 409.
5. Match either normalized email or phone. If they identify different leads, return 409 for review rather than silently merging unrelated people.
6. Preserve the canonical lead and all original contact fields/history for a duplicate. Increment duplicate count and record the new submission/message.
7. For new leads, atomically reserve a workspace quota slot, create the contact, activity, receipt, audit log and version-pinned workflow executions.
8. Commit everything together. Unique-index races retry the capture transaction a bounded number of times.

Each CSV row has a batch-key-derived idempotency key. All CSV rows are validated before writes. Each row is a separate transaction; business conflicts/capacity failures produce explicit row-level results. Imports are not an all-or-nothing business batch.

## Queue and execution guarantees

Capture does not depend on Redis availability. `WorkflowExecution(status=queued)` is the MongoDB outbox. Every two seconds, the dispatcher adds jobs with deterministic execution IDs. A crash between MongoDB commit and Redis enqueue is healed by the next dispatch pass. Repeated enqueue attempts reuse the same BullMQ job.

The consumer pins a `WorkflowVersion`, checks all conditions against the event snapshot and records unmatched executions as skipped. Each action runs in a MongoDB transaction that checks for an existing completed step, applies the effect, creates activity and appends the checkpoint atomically. Concurrent retries conflict on the execution document and re-read the committed checkpoint. Messages and tasks have additional unique effect-key constraints.

Actions support canonical lead verification / optional project brief update, assignment, task creation, stage changes, internal acknowledgements and notifications. Contact creation and deduplication always happen in the capture transaction before the workflow runs. Round-robin assignment preserves an explicitly assigned lead; a specifically configured representative can reassign it. Open tasks move with reassignment.

Failures receive three automatic attempts with 1s and 2s exponential delays. A final error is recorded. Managers/admins can request manual recovery, up to twelve recorded attempts in total. The controlled sample fails after its first acknowledgement is committed. Manual recovery releases that fault and resumes from saved steps. No real external delivery occurs, so exactly-once inbox effects are transactional; this is not a claim about exactly-once delivery to an outside provider.

Explicit user stage changes emit `status_changed` events. Due follow-ups and inactive leads are scanned by the dedicated worker. Inactivity has one event per lead/day. Worker actions do not recursively emit new workflows, preventing unsupported cycles and indefinite chains. The builder is a bounded structured sequence rather than an arbitrary graph editor.

## Frontend and UI state

TanStack Query owns server data, invalidation and live polling. Forms use React Hook Form and the same Zod contracts as the backend. Local selection/filter/dialog state is React state; theme preference uses next-themes. Loading skeletons, empty/error views, toast feedback, disabled pending controls and an explicit reset confirmation cover asynchronous interactions. Radix Dialog supplies focus trapping, escape dismissal and screen-reader metadata. Stage selectors provide keyboard alternatives to drag-and-drop.

Security headers restrict framing to the same origin, permitting the demo embed. The embed intentionally uses the visitor session on the LeadFlow origin. A production cross-site form-token integration is outside this demo’s scope.
