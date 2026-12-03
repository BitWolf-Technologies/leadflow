# Development progress

## Completed

- Applied the updated magenta/raspberry colour scheme across navigation, controls, capture pages, charts, workflow visuals, avatars and favicon. Light-mode tokens exactly match #DB2777, #831843, #F9A8D4, #FDF2F8 and #500724; dark mode uses coordinated burgundy/pink tones.

- Next.js App Router web application with responsive desktop/tablet/mobile layouts, local Inter typography, light/dark modes, Lucide icons and accessible Radix/shadcn UI primitives.
- Modular Express authentication, CRM, analytics, workflow and administration controllers, shared Zod contracts, Mongoose models and request middleware.
- Real MongoDB replica-set transactions, tenant-scoped unique/compound indexes, schema migration 001, seed command and atomic workspace quotas.
- Private visitor workspaces; administrator, manager and representative roles; bcrypt passwords, hashed HTTP-only sessions, origin protection, rate limits, audit trail and safe reset.
- Website/embedded capture, manual leads, authenticated webhooks, CSV imports, normalized duplicate handling and idempotent receipts.
- Search/filter/sort/pagination, bounded scrollable drag-and-drop pipeline, lead details, notes, assignment/contact history, manual and automated follow-ups, inbox and notifications.
- Aggregation-backed overview, conversion/source/pipeline/response/team/task/automation analytics and downloadable report.
- Versioned structured workflow builder, condition previews, real sample runs, five trigger types and six action types.
- Dedicated BullMQ worker, transactional outbox, retry-safe effect checkpoints, bounded exponential retries, controlled failure/recovery, due reminders and inactivity scheduling.
- Deployment Blueprint, Vercel configuration, Docker infrastructure, GitHub Actions, operator recovery command and comprehensive documentation.
- Twenty domain/integration tests passed, including concurrent capture, tenant isolation, roles, CSV, webhook rotation, workflow versions, retry safety, due/inactive events, manual tasks and reset.
- Three browser scenarios passed against both development and final compiled servers, including visible failed-login feedback with no unhandled page errors.
- Redis AOF crash/restart proof passed; responsive inspection passed 22 layout checks with no runtime errors, HTTP 5xx responses or document overflow.
- API and Next.js final production builds passed. Full dependency audit reports zero vulnerabilities.

- Requirements reviewed and MongoDB conflict resolved in favor of the mandatory stack.
- Architecture, relationships, roles, navigation, API and milestones established in PROJECT_PLAN.md.

## Under development

- None. Implementation and local verification are complete.

## Remaining

- No application implementation or initial deployment work remains. Ongoing hosting usage, backups and capacity monitoring remain operator responsibilities.

## Discovered issues

- Empty initial workspace; local Redis infrastructure required setup.
- Integration tests initially shared the demo database, allowing a second dispatcher to consume test records.
- Mobile table accessibility text escaped its scroll container.
- Native dragging across tall columns could select the wrong card during automatic page scrolling.
- Audit identified a csv-parse vulnerability in the initial selected major version.
- The local production launcher initially inherited a development NODE_ENV during Next.js build.
- Managed Windows Git metadata is owned by the sandbox account; changing its ownership was denied by the host.

## Resolved issues

- Tests now use a dedicated leadflow_test database and verification queue.
- Table scroll containers establish their own positioning context; 390px layouts no longer overflow.
- Pipeline columns have bounded independent scrolling and explicit drag payloads; native drag-and-drop test passed.
- csv-parse upgraded to 7.0.3; both full and production dependency audits are clean.
- Build/web child processes receive the correct environment; final production build passed without the environment/prerender error.
- Local Redis archive layout and Windows runtime sandbox issues were resolved during setup.
- Rejected UI mutations now preserve precise toast feedback without unhandled promise errors; failed-login browser coverage passed.

## Testing results

- Colour update: lint, strict type checks and the Next.js production build passed. Browser checks confirmed all five exact theme values, desktop overview, workflow builder, mobile overview and dark mode, with no runtime errors, server failures or mobile overflow. Screenshots and results are in .demo/pink-theme-verification.json and .demo/pink-*.png.

- Vitest: 20 passed (4 domain tests and 16 integration tests).
- Playwright final compiled server: 3 passed in 33.4 seconds, covering capture/retry, CSV/roles/failed login/mobile/dark mode, and manual follow-up/drag/embed.
- ESLint and strict TypeScript passed.
- API and Next.js production builds passed.
- Render Blueprint passes current JSON Schema validation; cloud/account-level validation is not performed locally.
- Complete application shutdown/restart preserved the workspace, HTTP-only session, CRM record, five workflow checkpoints, exactly one acknowledgement and exactly one follow-up.
- Separate Redis force-termination/AOF recovery/worker-consumption test passed.
- See docs/VERIFICATION.md for final production results and persistence evidence.

## Known limitations

- External messaging is deliberately simulated exclusively inside the demo inbox.
- Public role switching is intentional and confined to the visitor's own fictional workspace.
- Same-origin demo embed; cross-site public form tokens are outside this demo.
- Workflow-generated changes do not recursively trigger other workflows; this prevents cycles.
- Email/phone normalization does not infer country codes. Conflicting email/phone identities require review.
- Demo limits: 24 hours, 200 leads, 25 workflows, 50 CSV rows per import. Cleanup requires the worker.
- API rate limiting is process-local; use the documented single API instance or add a shared limiter before scaling.
- Atlas uses the free cluster tier; managed backups/PITR are not enabled. Recovery procedures are documented, but a cloud restore drill has not been performed. Free Render web/API services have cold starts.
- Managed workspace Git operations use command-scoped safe.directory because the metadata is sandbox-owned; publication succeeded without changing global Git settings.

## Deployment status

- The latest colour-scheme preview runs at http://localhost:3311 with isolated local API/database/queue ports, because another app currently uses port3300. The standard demo launcher still defaults to port3300. Local data persists under .demo.
- Source pushed to https://github.com/BitWolf-Technologies/leadflow. Render web/API/worker are live with a persistent queue and restricted Atlas cluster. See docs/LIVE_DEPLOYMENT.md.

## Cloud release — 3 December 2026

- GitHub public repository created: https://github.com/BitWolf-Technologies/leadflow.
- Atlas LeadFlow project and free Singapore replica-set cluster created; least-privilege application user created.
- Render Blueprint now includes Next.js web, API, dedicated worker and persistent queue in Singapore, with automatic service-host wiring.
- Release lint, type checks, production builds and current Render schema validation passed. GitHub CI passed all checks, 20 domain/integration tests and 3 browser scenarios.
- Render Blueprint approved by the user and successfully synchronized; web/API/worker deployments reached live.
- All 3 Playwright scenarios passed against the public HTTPS application in 1 minute.
- Live checks passed for DB/queue health, secure HTTP-only sessions, CSRF/origin protection, validation, role restrictions, cross-workspace isolation, CSP, exact pink palette and mobile overflow.
- Queue configuration verified: Valkey 8.1.10, noeviction, journal_snapshot persistence, no public ingress.
- Direct live reliability probe passed: 3 automatic attempts, successful manual retry on attempt 4, 5 saved checkpoints, exactly 1 acknowledgement and 1 follow-up; request replay and duplicate submission preserved exactly 1 lead.
- Atlas migration 001 completed. Its allowlist contains only Render Singapore egress ranges.
- Initial API boot occurred before its frontend-host reference was resolved; Blueprint synchronization resolved the reference and automatically deployed the healthy API. No source-code fix was required.
