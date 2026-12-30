# Operations

Production serves https://my-ear-access.vercel.app/ on Vercel Hobby with a Supabase Free PostgreSQL project in Mumbai. The deployed web application uses private schema myear and a restricted login. The browser receives no database keys. Accounts use Argon2id and HttpOnly cookies with Secure in production. No demo logins or staff are seeded. Only promote staff after verifying identity and control of the account. The application does not verify email ownership.

## Reproduce

1. For a fresh project, apply [supabase.sql](supabase.sql), [expire.sql](expire.sql), [booking.sql](booking.sql), [request_expiry.sql](request_expiry.sql) and [recovery.sql](recovery.sql) as owner. Set a random password for myear_runtime and grant LOGIN separately using a secure admin session. Do not commit credentials.
2. Put the shared transaction pooler URI for that role in the sensitive production variable DATABASE_URL. Use postgresql+psycopg, the project-specific pooler hostname, port 6543 and sslmode=require. Vercel sets VERCEL_PROJECT_PRODUCTION_URL. For a custom domain set PUBLIC_URL to its HTTPS origin with trailing slash.
3. Deploy api/index.py, server/main.py, server/pgcache.py, server/prepare.py, server/static excluding generated vendor/dist, root requirements.txt, .python-version and vercel.json. The build downloads and checks pinned browser components. Use identical files for redeploys. The project was deployed by upload. Branch pushes do not publish automatically.
4. Check /api/config for demo false, create and close a disposable room and verify permission denial on private endpoints. Set BASE to the trailing-slash URL, LIVE=1 and CHROME to Playwright Chromium. Run node tools/browser.cjs and node tools/translate.cjs. Never run demo account tests on the public service.
5. To roll back, promote a previously verified deployment in Vercel. Retain compatible additive database migrations. Recheck the smoke tests. The public instance uses PostgreSQL for expiring state to avoid a paid Redis service. The Compose stack uses Redis. Both support several API processes sharing a state store. The separate WEBRTC_ICE_SERVERS and CALL_ICE_SERVERS settings accept ICE server arrays. No TURN service is provisioned. Never expose permanent relay secrets.

## Recovery and monitoring

Hosted snapshots run at 20:30 UTC. Confirm jobs in cron.job_run_details. A private daily snapshot holds accounts, passkeys, posts, slots and appointments for a rolling seven days. The application role has no access to the recovery schema. Expired room and session rows are purged every minute and excluded from snapshots. Booking replay keys are pruned hourly after one day. Snapshots share project storage and failure risk. For accidental deletion, review the selected snapshot with an owner, restore into an isolated copy, reconcile deletions and revoked credentials, and rotate sessions before changing the live database. Independent encrypted off-site backups for Supabase are outstanding.

For Compose, set BACKUP_KEY_FILE to the absolute path of a protected file containing a random passphrase of at least 32 characters. Store another copy separately. Run `ops/database backup` then `ops/database restore PATH_TO_ARCHIVE`. The latter checks row counts in a newly created database and leaves the active database unchanged. To switch after review set PGDATABASE to the recovered name, clear stale sessions and restart the API. Retain the old database for rollback. Optional systemd unit files assume /srv/myear and /etc/myear/backup.env. They are examples for self-hosting. A local backup and isolated restore was exercised.

Each completed API request logs route template, request ID, status and elapsed milliseconds. Pipe structured log lines to `python ops/p95.py`. Exit 1 flags a route above P95_MS and exit 2 means no samples. The [32-point review](CHECKLIST.md) maps checks to the running environments.

## Monitoring and recovery

Run `python3 ops/monitor.py` for the same anonymous checks as the six-hour [GitHub workflow](../.github/workflows/monitor.yml). It makes no writes and sends no credentials. The default end-to-end probe threshold is 1,500 ms. Configure GitHub Actions notifications for the intended operators. A failed probe is a signal to investigate network, database and regional health. No automatic rollback runs on a scheduled latency spike.

As owner run [check-snapshots.sql](check-snapshots.sql) in the MY-EAR project. All five columns should be true. This read-only check returns no account data. Verify restores in isolation. Stress and failover testing, independent off-site backup monitoring and disaster-recovery rehearsal are outstanding.

## Release guard

For an authenticated operator-controlled release, capture the currently healthy production deployment ID before deploying. Supply VERCEL_ORG_ID, VERCEL_PROJECT_ID and VERCEL_TOKEN through a trusted local environment or a protected release runner. Never expose the token to an untrusted workflow. After deploying, run `python3 ops/guard.py "$NEW_DEPLOYMENT_ID" "$PREVIOUS_DEPLOYMENT_ID"` while that release has exclusive deployment access. Use the immediate predecessor on Hobby. The script verifies the project, production alias, order and readiness. It retries smoke checks and rechecks the live ID before requesting rollback, then verifies the restored alias and health. Exit status 1 means the new release failed even if the prior release recovered. Application rollback never changes database records. See [Vercel rollback behavior](https://vercel.com/docs/deployments/rollback-production-deployment).
