# Live LeadFlow deployment

Verified on 3 December 2026. Runtime source commit: `5e2e8689553bc871c3a8bb2643f7bbe893758b48`. Subsequent documentation-only publication records these results without changing runtime code.

## URLs

| Resource | URL |
| --- | --- |
| Public application | https://leadflow-web-ryum.onrender.com |
| API readiness | https://leadflow-api-ryum.onrender.com/api/health |
| GitHub repository | https://github.com/BitWolf-Technologies/leadflow |
| Verified CI run | https://github.com/BitWolf-Technologies/leadflow/actions/runs/47136485015 |
| Render Blueprint | https://dashboard.render.com/blueprint/exs-dc8ofh7lk1mc73eehiqg |
| Web service | https://dashboard.render.com/web/srv-dc8ognmi0phs73dcemtg |
| API service | https://dashboard.render.com/web/srv-dc8ogmei0phs73dceh9g |
| Dedicated worker | https://dashboard.render.com/worker/srv-dc8ognmi0phs73dcemu0 |
| Persistent queue | https://dashboard.render.com/redis/red-dc8ogc6i0phs73dcdgu0 |
| Atlas project | https://cloud.mongodb.com/v2/6b118616fce7bee0b9ee20c4#/clusters |

Provider dashboards require their respective owner accounts. The Atlas connection string is a secret, not a public application URL, and is deliberately omitted.

## Infrastructure

- Render Singapore: free Next.js web, free Express API, one 0.5c-512mb dedicated BullMQ worker and paid 256mb Key Value.
- Queue verified as Valkey 8.1.10 with `noeviction`, `journal_snapshot` persistence and an empty public IP allowlist (private-network access only).
- Atlas: separate LeadFlow project and free AWS Singapore cluster; database `leadflow`; application user restricted to readWrite on that database and the LeadFlow cluster.
- Atlas access list: `74.220.52.0/24` and `74.220.60.0/24`, the Singapore egress ranges used by the existing portfolio deployment. Public access from every address is not allowed. Live migration, transactions and application requests confirmed connectivity.
- Migration 001 completed. Web/API hosts are connected using Blueprint environment references. Database credentials stay in Render environment configuration and are shared privately with the worker.
- User approved the reviewed Render plan before application. Blueprint reached `in_sync`, and all three compute deployments reached `live`.

During the initial Blueprint sync, API startup preceded resolution of its frontend-host reference. Its strict production-origin check correctly rejected startup. The final environment-reference action automatically redeployed the API with the resolved hostname; the subsequent deployment is healthy. No production security check was weakened.

## Executed verification

- Local release: ESLint, strict TypeScript, API build, Next.js production build and current Render JSON Schema validation passed.
- GitHub-hosted Linux CI: clean dependency install, production dependency audit (zero vulnerabilities), lint, types, builds, real MongoDB replica-set/Redis tests (20 passed) and Chromium E2E (3 passed).
- Public HTTPS Chromium E2E: all 3 scenarios passed in 1 minute: enquiry → real worker steps → CRM note/stage/task → inbox → duplicate → controlled failure → safe retry; workflow builder/CSV/login permissions/mobile/dark mode; manual follow-up/native pipeline drag/embedded capture.
- Both direct and proxied API health returned HTTP200 with `status: ready`, `database: true`, `queue: true`.
- Live authorization: anonymous CRM 401, cross-workspace record 404, representative audit/workflow mutation 403.
- Live validation: malformed identifier, invalid role and invalid enquiry 400; missing mutation header and foreign Origin 403.
- Live cookie check: `Secure`, `HttpOnly`, `SameSite=Lax`, path `/api`.
- CSP present; no browser runtime errors; 390px mobile viewport had no document overflow. All five requested palette tokens matched exactly.
- No API/worker runtime error logs occurred during the live verification interval after successful deployment.
- A direct live reliability probe confirmed 3 automatic attempts before the controlled failure, a successful fourth attempt after manual retry, all 5 saved steps, exactly 1 acknowledgement and 1 follow-up task. Replaying the same idempotency key returned the original lead; resubmitting with a new key merged the duplicate, leaving exactly 1 matching lead.

Sanitized machine-readable evidence: [security](evidence/live-security.json), [retry and duplicate consistency](evidence/live-reliability.json). Browser screenshots and local Playwright reports remain under ignored `.demo` / `playwright-report` directories and contain only fictional demonstration workspaces.

## Visitor walkthrough

Open the public application and click **Try live demo**. Follow **Capture studio** to submit the fictional enquiry, inspect real execution steps, open its CRM record and read its internal acknowledgement. Submit it again to see duplicate merging. Use a new fictional email and phone with **Test a controlled failure**, then retry the failed execution. Settings permits role switching inside that visitor's private workspace.

Public fictional password: `LeadFlow-Demo-2026!`. Administrator `admin@leadflow.demo`; manager `manager@leadflow.demo`; representative `sofia@leadflow.demo`. Other representative accounts and the full walkthrough are in README.md.

## Operational limits

- Free web/API services can sleep, causing cold starts; worker and persistent queue incur ongoing hosting charges.
- Atlas free tier has no configured managed backups/PITR. Backup/restore procedures are documented; a cloud restore drill has not been executed.
- Local full-app restart and isolated Redis AOF crash recovery passed previously. The cloud queue persistence mode was inspected, but a destructive cloud datastore recovery test was not performed.
- Messages are stored internally; no real external email/SMS/WhatsApp delivery is configured.
- Visitor workspaces expire after 24 hours. One worker and one API instance are intentional; add a shared rate limiter before horizontally scaling the API.
