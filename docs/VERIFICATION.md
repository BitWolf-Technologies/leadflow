# Verification record

## Current evidence

- Palette update: verified the exact requested five light-mode colours, matching dark mode, desktop/mobile layouts and workflow builder in the compiled application. Zero runtime errors, HTTP5xx responses or mobile overflow. Lint, type checks and production build passed. Current colour-review preview: http://localhost:3311.

- Vitest: **20 passed**, including four domain tests and sixteen integration tests against a real MongoDB replica set and Redis.
- ESLint: passed with zero warnings. Strict TypeScript: web and API passed.
- Final production builds: API compiled and Next.js produced all five static outputs successfully.
- Playwright: **3 passed against the final compiled server in 33.4 seconds**, including failed-login feedback without unhandled page errors. The same scenarios also passed on the development server.
- Responsive inspection: **22 layout checks passed**, at 1440px, 820px and 390px, with zero runtime errors, HTTP 5xx responses or document overflow.
- Full and production dependency audits: **zero vulnerabilities**, after updating csv-parse to 7.0.3.
- Redis persistence: force termination, AOF recovery of a waiting job and consumption by a restarted worker all passed.
- Render Blueprint: passed the current Render JSON Schema. This is structural validation, not a cloud deployment.
- Complete application restart: **passed**. MongoDB workspace/lead/session records, five execution checkpoints, exactly one acknowledgement and one follow-up survived shutdown and restart into the compiled application.

Passing static checks alone does not prove the business workflow. Integration tests use an isolated `leadflow_test` database and a separate BullMQ queue so the application's dispatcher cannot consume test records.

## Flow under test

Browser enquiry → strict Express request validation → transactional MongoDB lead/receipt/activity/execution → persistent BullMQ job → checkpointed assignment/acknowledgement/task/notification → scoped API response → CRM and inbox UI.

## Automated coverage

Unit tests exercise normalization, rejected unknown fields/markup/imprecise currency, unsupported workflow cycles and condition logic. Supertest integration tests run against a real replica set and Redis, including concurrent captures, idempotent replay/conflict, tenant access, representative restrictions, CSV validation, webhook rotation, aggregate consistency, bounded retries, effect-safe recovery, version pinning, due reminders and worker restart with waiting jobs. Playwright completes the business journey and exercises workflow configuration, CSV, role switching, responsive layout and dark mode.

## Reproduce the additional checks

```sh
node scripts/inspect-ui.mjs
node scripts/verify-redis-persistence.mjs
node scripts/verify-app-persistence.mjs prepare
# Stop the demo, then restart it with npm run demo -- --production.
node scripts/verify-app-persistence.mjs verify
```

The UI inspection creates the private `.demo/visual-state.json` session used by the application persistence probe. Keep `.demo` private and untracked. The Redis crash probe uses a separate process/data directory on port 6382 and requires Redis 7.2+ for its fsync acknowledgement command. It does not stop the application's broker on port 6381. Local JSON evidence and screenshots are under `.demo`; browser traces stay under ignored `test-results`.

## Scope limits

Cloud provider deployment, provider backups/PITR, macOS/Linux Docker startup and GitHub-hosted CI require their respective environments. A local successful build or schema check does not establish that those external deployments have been performed.
