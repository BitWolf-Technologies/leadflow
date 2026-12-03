# Deployment, backup and recovery

The primary release uses **Render web + API + persistent worker + Key Value, with MongoDB Atlas**. Source: https://github.com/BitWolf-Technologies/leadflow. Cloud provisioning and live verification are tracked in DEVELOPMENT_PROGRESS.md.

## Publish and CI

Push main to GitHub. The supplied Actions workflow runs lint, strict type checks, production builds, real MongoDB replica-set/Redis integration tests and Playwright E2E. Render services use checksPass for subsequent automatic releases. Keep API and worker on the same release when changing workflow semantics.

## Atlas

Use a dedicated replica-set-backed cluster in Singapore and database leadflow. The application user has readWrite access only to leadflow and is scoped to the LeadFlow cluster. Restrict the Atlas network access list to Render Singapore egress ranges. Keep credentials exclusively in provider environment settings. Transactions require a replica set. Migration 001 idempotently creates indexes and records the schema version.

## Render Blueprint

Import render.yaml from main. It provisions two free web services (Next.js and Express), a 0.5c-512mb dedicated worker and a 256mb persistent Key Value instance, all in Singapore. Free web services can sleep and have cold starts. The worker and queue incur provider compute charges. Key Value uses noeviction and private-network-only ingress. Paid queue persistence is required; do not replace it with an ephemeral free cache.

Supply MONGODB_URI on the API. The worker references that secret. WEB_HOST/API_HOST automatically reference each web service's RENDER_EXTERNAL_HOSTNAME. Explicit WEB_ORIGIN/API_URL override these when using custom domains. The browser uses same-origin /api rewrites; no MongoDB credentials enter browser code. Secure HTTP-only cookies remain on the frontend origin.

Node24 is pinned for Render. API startup runs the compiled idempotent migration before binding 0.0.0.0:$PORT. Next.js honors Render's PORT via its start command. MONGOMS_DISABLE_POSTINSTALL disables development-only MongoDB downloads in cloud builds. A dedicated worker runs BullMQ outside HTTP requests and drains on SIGTERM. It has no inbound URL. Health checks verify the database and queue; test a real execution separately.

Run npm run validate:deployment for structural validation against Render's current JSON Schema. Resource/account validation is also performed by Render's Blueprint planner. CLI validation requires the separately installed Render CLI; it is not installed in this workspace.

## Optional Vercel frontend

The supplied apps/web/vercel.json remains available for independent frontend deployment. Set project root apps/web, include files outside that directory, and set API_URL to the HTTPS API origin without /api. Set WEB_ORIGIN on the API to the exact new frontend HTTPS origin without a trailing slash. Redeploy frontend rewrites after changing API_URL. Keep preview databases and queues separate.

## Live verification

Run PLAYWRIGHT_BASE_URL=https://YOUR-WEB.onrender.com npm run test:e2e against the deployed app. PowerShell: set $env:PLAYWRIGHT_BASE_URL before running. PLAYWRIGHT_CHANNEL may select an installed browser such as msedge. Tests create independent fictional workspaces and cover enquiry, actual queue processing, CRM, inbox, duplicates, controlled failure and safe retry, CSV, permissions, mobile, theme, tasks, drag and embed capture. Inspect /api/health and cookie security separately. Never point integration tests at a production database.

## Backups

- **Atlas:** enable the backup/PITR capability available on the selected cluster plan. Schedule snapshots, set retention and rehearse a restore into a separate cluster. Monitor failed backup alerts. For a manual logical backup, use MongoDB Database Tools with the URI supplied through a protected environment, not pasted into shell history or logs: `mongodump --uri "$MONGODB_URI" --archive=leadflow.archive --gzip`. Encrypt and access-control archives; they contain session digests and fictional CRM data.
- **Redis:** use a paid persistence-enabled broker and provider-supported backups. Local Redis is configured with AOF and `appendfsync always`. Do not use an evicting/free ephemeral cache for the automation broker. Queue data stores execution IDs; MongoDB stores the authoritative effects and checkpoints.
- Back up configuration, migration version and the reviewed source commit alongside the datastore restore timestamp. Never store plaintext credentials in backup manifests.

## Restore and recovery

1. Stop writers/worker and record the current deployment commit.
2. Restore MongoDB into a **new cluster/database**. Run the migration and verify collection counts, indexes, workspace scoping and integer financial fields before switching URIs.
3. Restore Redis from a compatible queue backup, then point API and worker to the recovered dependencies. Do not start old and recovered workers against the same database with different Redis brokers.
4. If Redis is completely lost, stop all workers and run `npm run db:recover` after configuring the intended database. This explicitly reconciles interrupted running execution records to queued state. It requires `RECOVERY_CONFIRM=REQUEUE_INTERRUPTED_EXECUTIONS`. The regular outbox dispatcher rebuilds missing jobs; checkpointed effects are preserved.
5. Keep completed/skipped executions unchanged. Review failed executions through the authorized retry interface. Never delete effect keys to force a resend.
6. Invalidate sessions/webhook keys if a backup could have exposed credentials; switch traffic only after the walkthrough succeeds.

`db:recover` is an operator procedure for a broker-loss incident, not a routine web button. Recovery cannot reconstruct writes that happened after the restored MongoDB snapshot. Document the recovery point and rerun read-only integrity checks before releasing traffic.

## Operational boundaries

Keep a single scheduler worker for this portfolio deployment. API rate-limit counters are process-local; add a shared Redis rate-limit store before scaling API instances. Monitor 24-hour cleanup and database size. Resource limits bound public demos, but aggregate hosting capacity still needs normal monitoring. Do not use the development launcher or its community Windows binary in a cloud production service.

No Android APK, iOS or Flutter Web build is included: this specification explicitly requests only technologies relevant to a browser CRM, and adding a mobile app would be unnecessary scope.
