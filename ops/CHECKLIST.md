# MY-EAR production review

These 32 checks cover the free MY-EAR pilot. The [live app](https://my-ear-access.vercel.app/) uses Vercel and Supabase. [Compose](../compose.yaml) runs an independent deployment. [MY-EAR checks](https://github.com/DomanicBlaze040604/MY-EAR/actions/workflows/access.yml) runs the regression suite. [Public availability and latency](https://github.com/DomanicBlaze040604/MY-EAR/actions/workflows/monitor.yml) runs independently.

## Speed

| # | Check | What runs and how to check it |
| --- | --- | --- |
| 1 | Redis caching | Compose runs Redis 7 for short-lived sessions, room traffic, limits and signaling. Hosted runs use [expiring PostgreSQL state](../server/pgcache.py) to avoid another service. API responses containing personal data are never CDN cached. |
| 2 | Debounced search | [Sign lookup](../server/static/signs.js) waits 170 ms and cancels the previous timer. Mitra searches a small in-memory list without network requests. |
| 3 | Lazy loading | [Landing page](../server/static/index.html) loads the hero immediately and defers the clinic illustration. Camera and speech models load on demand. |
| 4 | WebP | Both large illustrations use WebP. The logo uses a scalable SVG. |
| 5 | API pagination | Community uses the last post ID. Slots use a stable start time and ID cursor. Each returns up to 20 records. See [API tests](../server/test_api.py) for identical timestamps and cursor validation. |
| 6 | N+1 queries | The slot query joins patient and visit in one statement per page. The regression test counts these statements. |
| 7 | Brotli | Vercel returned `Content-Encoding: br` on HTML, guide JS and CSS for a supporting client. Configure compression at the reverse proxy for self-hosting. |

## Usability

| # | Check | What runs and how to check it |
| --- | --- | --- |
| 8 | Skeleton loaders | Schedule and community use a reserved loading panel with an accessible status and reduced-motion handling. |
| 9 | Optimistic updates | Posts appear as pending during submission and are removed on failure. The draft remains editable. Bookings, emergency actions and device permissions require actual confirmation. |
| 10 | Layout stability | The initial conversation and tour button reserve space before scripts load. [Browser tests](../tools/guide.cjs) enforce initial shift below 0.01 in two Chromium viewports. Field CLS and every device remain unmeasured. |
| 11 | Responsive layouts | Resource links, 112 and the docked guide have geometry checks at 320, 375, 390, 430, 768, 1024 and 1280 CSS pixels. The full walkthrough runs at 390 and 1280. |
| 12 | Empty states | Empty rooms, no appointments, no posts, missing dictionary words, new progress history and unmatched guide queries offer next actions. |
| 13 | Transitions | The [main styles](../server/static/style.css) and [guide styles](../server/static/mitra.css) use short entrances and respect reduced motion. |

## Security

| # | Check | What runs and how to check it |
| --- | --- | --- |
| 14 | Argon2id | Explicit Argon2id selection. The server suite verifies the generated hash type. |
| 15 | Server keys | Database and operator credentials come from the environment. The public configuration endpoint returns no API keys. Never put long-lived TURN secrets into browser-facing ICE configuration. |
| 16 | Role checks | [FastAPI](../server/main.py) enforces member, staff, owner and admin permissions on the server. The private schema also restricts the runtime role. |
| 17 | SQL injection defenses | SQLAlchemy expressions and parameterized values handle user data. The shared cache selects SQL operations from fixed alternatives. This is code review and regression coverage, not an independent security assessment. |
| 18 | Rate limiting | Shared per-minute counters bound login, passkeys, calls, QR, room creation, captions and posts. Keep the proxy trust boundary configured. |
| 19 | Secure cookies | Production sessions use Secure, HttpOnly, SameSite=Lax and a one-day lifetime. Cross-origin writes are rejected. Only local HTTP demo sessions omit Secure. |

## Scale

| # | Check | What runs and how to check it |
| --- | --- | --- |
| 20 | Horizontal scaling | Vercel functions share PostgreSQL state through the pooler. Keep database connection limits in view as concurrency rises. Capacity has not been load-tested. |
| 21 | Job queues | Signaling uses bounded short-lived queues. Supabase Cron handles cleanup and snapshots. Transcription runs in a browser worker. The current app has no server transcription jobs that require a dedicated worker fleet. |
| 22 | Stateless servers | Durable records, room state and sessions live outside hosted workers. The circuit breaker's cooldown is process-local. The single-process demo uses FakeRedis. |
| 23 | Load balancing | Vercel routes traffic to functions in Mumbai. A separate balancer is unnecessary for the current hosted pilot. Compose defaults to one API instance. |
| 24 | Circuit breaker | Storage errors start a three-second local cooldown with a 503 response. Configuration stays available for anonymous requests. Tests exercise the cooldown and the configuration exception. |
| 25 | Idempotency | The UI sends a booking action key. Claim and reservation share a transaction. Duplicate, conflicting and cancelled replays are covered by tests. |

## Reliability

| # | Check | What runs and how to check it |
| --- | --- | --- |
| 26 | Automated backups | Daily [owner-only snapshot](recovery.sql) at 20:30 UTC with seven-day retention. [Read-only verification](check-snapshots.sql) checks freshness, section presence, access and job success. The latest metadata check passed. Same-project copies do not protect against project loss. [Encrypted export](README.md#encrypted-hosted-exports) has a simulated mail round-trip test. Independent delivery and an isolated hosted restore still need setup. |
| 27 | Structured logs | JSON includes route template, trace ID, span ID, response code and elapsed time. No form bodies, raw request URLs or account names in this exporter. Infrastructure logs have separate retention policies. |
| 28 | OpenTelemetry | [Server spans](../server/telemetry.py) export selected fields locally and correlate with X-Request-ID. There is no external trace collector or paid observability service. |
| 29 | Timeouts | Browser API fetches, mobile HTTP, Redis, database connection and pool waits have bounds. Vercel caps the function duration at 30 seconds. |
| 30 | Integration tests | CI runs the demo, PostgreSQL with Redis and PostgreSQL with the hosted cache implementation. Chromium, Flutter and Wear OS tests run separately from physical device and clinical evaluation. |
| 31 | Rollback | [Release guard](guard.py) can revert a named failed release after three failed checks. Tests simulate healthy, transient, failed and superseded releases. It requires authenticated release-time execution. No unattended Vercel token is stored in GitHub. Failed builds retain the previous production alias. A live rollback drill remains outstanding. |
| 32 | p95 monitoring | [Public monitor](monitor.py) checks availability, then measures 20 anonymous configuration requests every six hours. A failure or p95 over 1,500 ms fails the workflow. The first push-triggered probe measured 373.8 ms. Use [p95.py](p95.py) for per-route server logs. These are different measurements. |

See [the runbook](README.md) for verification, transfer of operator credentials and recovery limits. No automated test makes a clinical or uptime guarantee.
