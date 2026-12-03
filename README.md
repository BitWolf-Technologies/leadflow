# LeadFlow

A complete CRM and business automation portfolio application for **BIT-WOLF**, with a fictional Northstar Digital workspace. Capture leads through website and embedded forms, CSV, manual entry or authenticated webhooks. Follow real, persistent background jobs through assignment, acknowledgements and follow-up tasks.

**Real automation, simulated external delivery:** Express and a dedicated BullMQ worker execute actual database operations. All generated acknowledgements and reminders remain in the internal inbox. No email, SMS, WhatsApp, payment or other external business service is contacted.

## Live deployment

- [Try LeadFlow](https://leadflow-web-ryum.onrender.com) — click **Try live demo**, no registration required.
- [API health](https://leadflow-api-ryum.onrender.com/api/health)
- [GitHub source](https://github.com/BitWolf-Technologies/leadflow)
- [Live deployment and test evidence](docs/LIVE_DEPLOYMENT.md)

Hosted on Render with an Atlas database, a dedicated worker and a persistent queue. Free web/API services may take time to wake after inactivity. All business data is fictional and external messages stay in the demo inbox.

## Run locally

Requires Node.js **22 LTS or newer**, npm, and MongoDB with replica-set support plus Redis 6.2+ (7.4 recommended). No mobile application is required for this CRM; the responsive Next.js application is the browser demo.

```sh
npm ci
```

### Quick demo on Windows

```sh
node scripts/setup-local.mjs
npm run demo
```

The setup script downloads a pinned community Windows Redis build. The launcher uses `mongodb-memory-server` to run a **real persistent MongoDB replica set**, not a mocked database; it downloads a MongoDB binary on first use if no local binary is available. Data lives under `.demo/mongo` and `.demo/redis-data`. The launcher creates `.env` from `.env.example`, applies migration 001, starts the API, separate worker and web application. Stop it with Ctrl+C. Downloads may require several minutes. Ports: web **3300**, API **4300**, MongoDB **27019**, Redis **6381**.

Open **[LeadFlow](http://localhost:3300)** and select **Try live demo**. Each visitor gets a new isolated workspace and 24-hour session.

To run compiled production application code locally:

```sh
npm run demo -- --production
```

Local cookies use development HTTP settings. Cloud deployments must set `NODE_ENV=production` and serve HTTPS.

### Docker infrastructure / macOS / Linux

```sh
docker compose up -d --wait
cp .env.example .env
npm run db:migrate
npm run dev
```

PowerShell equivalent for copying: `Copy-Item .env.example .env`. Compose exposes MongoDB and Redis only on loopback and persists them in named volumes. For Linux without Docker, install `redis-server`, run `node scripts/setup-local.mjs` (no Windows download), then `npm run demo`. For an existing MongoDB/Redis deployment, set `.env` and run migration + `npm run dev` directly; the quick launcher intentionally manages its own fixed local ports.

## Demo accounts and permissions

Default public fictional password: **`LeadFlow-Demo-2026!`**. Enter a workspace first, then use Settings to switch accounts. Passwords are bcrypt-hashed server-side. The shared demo password grants roles only inside the current visitor’s workspace.

| Account | Role | Access |
| --- | --- | --- |
| `admin@leadflow.demo` | Administrator / Alex Morgan | Full CRM, workflows, recovery, audit, webhook keys and reset |
| `manager@leadflow.demo` | Sales manager / Jordan Lee | All CRM records, workflow configuration, recovery and analytics |
| `sofia@leadflow.demo` | Sales representative / Sofia Chen | Assigned leads, own tasks, scoped inbox and analytics |
| `marcus@leadflow.demo` | Sales representative / Marcus Reed | Assigned leads and related activity |
| `amara@leadflow.demo` | Sales representative / Amara Okafor | Assigned leads and related activity |

Public role switching is intentional for this demonstration. This is a portfolio sandbox, not a customer identity-provider deployment. Configure `DEMO_PASSWORD` on the API to change the shared fictional password; type that password in Settings if changed.

## Guided walkthrough

1. Try live demo as Administrator. Review the overview, derived from MongoDB aggregation pipelines.
2. Open **Capture studio → Website form**. Send the prefilled Harper Sullivan enquiry.
3. Watch the actual execution appear. Click it to inspect committed workflow steps and attempts.
4. Click **Find it in the CRM**. Confirm the representative assignment, acknowledgement activity and follow-up task. Add a note and update the stage.
5. Open **Demo inbox** and read the acknowledgement. It has not been sent externally.
6. Return to Capture studio and click **Submit same enquiry again**. One normalized lead remains; both submissions remain in its history.
7. For a controlled failure, change **both the email and phone** to unused fictional values. Check **Test a controlled failure**, then send the enquiry.
8. Inspect the failed execution after its three automatic attempts. The acknowledgement is already committed. Click **Retry safely**. Previously saved actions are skipped, one follow-up is created, and no second acknowledgement is generated.
9. Explore pipeline drag-and-drop, filters, CSV import, webhook capture, workflow configuration, condition checks, sample executions, tasks and representative analytics.
10. Switch to Sofia in Settings to see backend-enforced restrictions. Return as administrator and type `RESET` in the confirmation dialog for a clean workspace.

An in-app walkthrough is also available. Pipeline cards support desktop drag-and-drop; the lead dialog’s stage selector provides keyboard and mobile access.

## Features

LeadFlow's brand palette uses Magenta Pink `#DB2777` (primary), Deep Raspberry `#831843` (secondary), Soft Pink `#F9A8D4` (accent), Rose White `#FDF2F8` (background), and Dark Burgundy `#500724` (text). Dark mode uses matching burgundy surfaces and lighter pink foregrounds for readability. Charts share the theme tokens; success and error states retain distinct semantic colours.

- Responsive Next.js App Router UI, locally bundled Inter typography, magenta/raspberry branding with rose surfaces, light/dark modes, Lucide icons, shadcn/Radix accessible dialogs and buttons.
- TanStack Query for cached API state and polling; React Hook Form + shared Zod schemas for forms. Zustand is unnecessary because state is local or query-backed.
- Search/filter/sort/paginate leads; seven-stage pipeline; notes, assignment history, contact timeline, tasks, inbox and internal notifications.
- Real lead/source/pipeline/conversion/response-time/team/task/automation analytics and downloadable JSON report. Historical sample lead dates are seeded; counts are never hardcoded dashboard metrics.
- Configurable bounded structured workflow builder: five triggers, six condition fields, six action types, immutable workflow versions, sample condition preview and live test execution.
- Transactional capture and outbox, workspace-scoped unique email/phone indexes, request idempotency, concurrent duplicate protection, BullMQ exponential backoff and effect checkpoints.
- Hashed opaque sessions with expiry, HTTP-only cookies, request-origin/header protection, strict input schemas, tenant/role scoping, Helmet, CORS, API/login/demo rate limits and audit logs.
- 28 distinct seeded leads, five fictional users, real tasks, five seeded inbox messages and four initial workflows. Automatic due-task reminders are created by the worker.
- Safe reset, 24-hour expiry and background tenant cleanup, limits of 200 leads, 25 workflows and 50 CSV rows per import.

## Commands

| Command | Purpose |
| --- | --- |
| `npm run demo` | Persistent local MongoDB/Redis + API + worker + web |
| `npm run demo -- --infra-only` | Local infrastructure only |
| `npm run dev` | Apps against configured infrastructure |
| `npm run db:migrate` | Idempotently apply indexes and record schema version 001 |
| `npm run db:seed` | Seed an additional fictional workspace (browser demo seeds its own) |
| `npm run lint` | ESLint for all source and tests |
| `npm run typecheck` | Web/API strict TypeScript checks |
| `npm test` | Domain and real MongoDB/Redis integration tests |
| `npm run build` | Compile API and produce Next.js production build |
| `npm run test:e2e` | Playwright against running application |

Run `npx playwright install chromium` once before E2E. Integration tests require local infrastructure but do not require the API HTTP server; they use Supertest, a dedicated `leadflow_test` database and a separate verification queue. Override `TEST_MONGODB_URI` for a different isolated test database. Never point tests at production. See [verification](docs/VERIFICATION.md) for tested results and scope.

## Architecture, API and operations

- [Architecture and data integrity](docs/ARCHITECTURE.md)
- [REST API](docs/API.md)
- [Deployment, backup and recovery](docs/DEPLOYMENT.md)
- [Implementation roadmap](PROJECT_PLAN.md)
- [Development status and limitations](DEVELOPMENT_PROGRESS.md)

The mandatory MongoDB/Mongoose stack overrides the older PostgreSQL/Prisma references in the initial brief. Redis and the worker are persistent services; automation does not run inside short-lived Next.js requests. Source is published at https://github.com/BitWolf-Technologies/leadflow. The primary cloud target is Render with MongoDB Atlas; see deployment status for release verification.
