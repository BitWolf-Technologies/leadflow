# LeadFlow implementation roadmap

## Architecture established before implementation

Next.js App Router (React/TypeScript, Tailwind, shadcn-style Radix UI, TanStack Query, React Hook Form/Zod, Recharts) calls an Express REST API through a same-origin proxy. Express exclusively accesses MongoDB via Mongoose. A separate Node process runs BullMQ workers against persistent Redis. No mobile app is needed for this web CRM. The mandatory MongoDB stack overrides the older PostgreSQL/Prisma requirement.

MongoDB transactions atomically capture leads, contact activity and execution outbox records. A worker dispatcher reconciles queued outbox records into BullMQ using deterministic job IDs. Worker steps checkpoint their effects in MongoDB transactions, with unique effect keys, limited exponential retries and authorized recovery. External messages are stored in the internal inbox only.

## Schema and relationships

Every business record belongs to a Workspace ObjectId. Workspace expires after 24 hours; a worker removes tenant records. User belongs to Workspace; Session holds a hashed bearer secret with expiry. Lead references User (assignee) and has normalized sparse unique email/phone indexes scoped to Workspace. LeadActivity, LeadAssignment and FollowUpTask reference Lead/User. PipelineStage stores ordered stages. Workflow has immutable WorkflowVersion records with embedded WorkflowNode documents; WorkflowExecution references a specific version and lead, with embedded WorkflowStepExecution documents. MessageTemplate, DemoMessage, Notification and AuditLog are tenant scoped. CaptureReceipt provides unique request idempotency. Unique effect keys protect messages/tasks on retries. Migration tracks versioned schema changes. Money is integer USD cents.

## Folder structure

- apps/api/src: config, models, middleware, validators, services, controllers, routes, worker, scripts, tests
- apps/web/src: app, components/ui, components, lib
- packages/shared/src: domain contracts, validation
- scripts: local demo runtime, verification
- tests/e2e: browser workflows
- docs: architecture, operations and API reference
- .github/workflows: verification pipeline

## Roles and permissions

Administrator: all workspace records, workflow edits/retries, webhook key rotation, reset, audit.
Sales manager: all leads, assignment, workflow edits/retries, tasks, inbox and analytics; no administrator settings.
Sales representative: assigned leads, own tasks/messages and scoped analytics; no import, assignment, workflow mutation, execution retry or settings. Backend enforces every scope.
Demo entry creates an isolated workspace, users and sample data; credentials never grant access to another visitor's workspace.

## Navigation

Overview; Leads (table and detail drawer); Pipeline; Automations (structured builder and execution inspector); Tasks; Demo inbox; Analytics; Capture studio (fictional landing, embed, CSV, webhook and duplicate/failure scenario); Settings (roles, audit, reset). Global search opens filtered lead table. Light/dark preferences are local.

## API surface

POST /auth/demo, /auth/login, /auth/logout; GET /auth/me.
GET /dashboard, /leads, /leads/:id, /team, /tasks, /messages, /notifications, /analytics, /workflows, /executions, /executions/:id, /audit.
POST /leads, /enquiries, /imports, /leads/:id/notes; PATCH /leads/:id, /tasks/:id, /messages/:id, /notifications/read.
POST /workflows, /workflows/:id/test, /executions/:id/retry; PATCH /workflows/:id.
POST /settings/webhook-key, /settings/reset; POST /webhooks/:workspace; GET /health.

## Milestones

1. [x] Foundation: contracts, models, indexes, migration, seed, local runtime.
2. [x] Secure API: isolated sessions, validation, RBAC, capture/deduplication, CRM, analytics.
3. [x] Reliable automation: transactional outbox, BullMQ, checkpointed actions, retries, scheduling.
4. [x] Premium responsive UI and complete business flows.
5. [x] Unit/integration/E2E, lint/types/production builds, security and persistence verification.
6. [x] Deployment configuration, CI, operations, walkthrough and final limitations.
7. [x] GitHub publication, approved Render web/API/worker/queue provisioning, Atlas deployment and public HTTPS browser/security verification. See docs/LIVE_DEPLOYMENT.md.

## Verification strategy

Use a real MongoDB replica set and Redis for integration/E2E. Test normalization, configuration constraints, atomic duplicate capture, idempotency conflict/replay, cross-tenant access, representative scope, workflow execution, controlled failure/retry without duplicate effects, worker outage/recovery, and validation. Run production web/API builds and check desktop/mobile layouts and dark mode.
