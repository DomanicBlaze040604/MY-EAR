# MY-EAR

[Open the web app](https://my-ear-access.vercel.app/) · [Try Translate](https://my-ear-access.vercel.app/#translate) · [All features and test limits](FEATURES.md) · [Deployment and recovery](ops/README.md)

Choose **Translate** for experimental camera fingerspelling to editable text and speech, spoken Hindi or English to ISLRTC word videos, or text to voice. The camera model recognizes individual letters and digits. Check each suggestion. Full-sentence ISL interpretation still requires an interpreter.

Free Hindi and English communication tools. The working mobile project lives in [client](client) and the API and website in [server](server). The repository root retains the earlier experimental Flutter sources for comparison. Run Flutter commands inside client.

## How the full stack works

The public deployment runs FastAPI on Vercel and uses Supabase PostgreSQL in Mumbai. It stores short-lived state in a private PostgreSQL table with expiry jobs. The Compose setup below uses Redis for the same purpose. No payment, trial or subscription is required. Personal video calls use a one-hour guest invitation. For clinical visits a verified operator must first offer a slot.

The browser and mobile app send JSON over HTTP to FastAPI. The server owns database access. Use HTTPS outside localhost. No database credentials belong in a browser, APK or mobile build.

```mermaid
flowchart TD
    B["Web app · tools, accounts, bookings, board"] -->|JSON| A["FastAPI · /api"]
    F["Flutter · shared rooms"] -->|JSON| A
    F --> L["Device · offline cards, speech, SOS draft"]
    A -->|SQLAlchemy| D[("PostgreSQL · users, slots, posts")]
    A --> R[("Redis · sessions, rooms, rate limits")]
    A -->|serves| W["Web assets · HTML, CSS, JS, models"]
```

| Data | Full stack | Local demo | Retention |
| --- | --- | --- | --- |
| Email, Argon2 password hash and role | PostgreSQL users | SQLite users | Until removed by an operator |
| Schedule, provider and reservation | PostgreSQL slots | SQLite slots | Cancelling clears the patient reference. Past rows remain. |
| Community messages and jobs | PostgreSQL posts | SQLite posts | Author or admin can remove a post |
| Session token digest and account ID | Redis | In-process FakeRedis | Up to 24 hours or logout |
| Room owner key, captions and speaker labels | Redis | In-process FakeRedis | One hour from creation or until the host ends the room |
| Trusted phone number | Flutter preferences | Same | Until cleared on device |

PostgreSQL stores data in the Compose volume named **data**. Redis persistence is disabled in Compose, so restarting Redis clears rooms and sessions. Restarting the API alone preserves them if Redis stays up. In demo mode the SQLite database is **demo.db** in the server process's working directory. Restarting the demo clears its in-memory rooms and sessions. The two modes have independent accounts and data. There is no automatic synchronization.

### A conversation from start to finish

1. The host calls `POST /api/rooms`. The server creates a random invitation and a separate owner key. The QR contains the invitation in a URL fragment. Treat the link as private.
2. A participant accepts the invitation. Their browser or device turns speech into text. The browser sends finalized lines, while Flutter lets the speaker review the text first. `POST /api/say` sends the name and message. MY-EAR does not store microphone audio. The speech provider may process it online.
3. Clients poll `POST /api/read` about every one to two seconds. The server returns the latest 200 lines. Highlights and exports are generated in the browser. `POST /api/end` requires the owner key.
4. Booking and posting use a separate account flow. `POST /api/auth/register` or `POST /api/auth/login` sets an HttpOnly session cookie. Only the current patient can cancel their booking. A conditional SQL update protects against double-booking. Staff can publish jobs and appointments. Admins also see counts at `GET /api/metrics`.

The [API implementation](server/main.py) defines the tables and routes. Local demo and Compose create missing tables on startup. The hosted service requires the explicit SQL migrations in ops. Existing installations need explicit migrations for future schema changes.

## Try the website

Use Python 3.12. Run these commands from the repository root.

```sh
python -m venv .venv
. .venv/bin/activate
pip install -r server/requirements.txt pytest
python server/prepare.py
uvicorn --app-dir server demo:app --port 3000
```

Open http://localhost:3000. The first preparation downloads checksum-verified MediaPipe and jsQR assets. Use HTTPS for remote access to cameras and microphones. Set PUBLIC_URL to the externally reachable address ending in / for remote QR invitations.

* Choose **Start a room**. Invite a second browser with the QR code or the copied link. Each device supplies its own speaker name. Type or use a compatible browser's speech recognizer. Choose English (India) or Hindi. Try typing “namaste” and pressing **Roman → हिन्दी**. Only explicit text or finalized speech is shared.
* Use large type, custom corrections, question and action highlights, TXT or approximate SRT export. These subtitles use message arrival times relative to the first line. Room owners can delete the shared history with **End for all**. Anyone with the link can read and write. Redis keeps the latest 200 lines for at most an hour. Exported copies are outside the host's control.
* Try phrase cards offline after an initial load. Device voices and speech recognition depend on browser support and may use a network provider. Sound cues use foreground volume only. The interactive 3D waveform, QR scanner and seven gesture shortcuts process media locally. Gesture messages require review before speech.
* In local demo mode use fictional details only. Sign up with a test email and a password of 10 or more characters. Reserve and cancel a slot, share community messages or draft an SOS. SMS transmission and emergency calls require confirmation on a suitable phone.
* In a separate private browser, sign in as **clinic@example.org** with **TryMYEAR2026!** for demo admin counts, scheduling and job publishing. This demo account is shared. Slots are fictional and no provider is contacted.

## Run the full stack with Docker Compose

On first setup, create a private .env file. Choose an operator email you control. The following Bash example refuses to overwrite an existing .env file. Save the generated credentials securely and use the same file for later starts.

```sh
(
  set -euC
  umask 077
  printf 'DB_PASSWORD=%s\nADMIN_EMAIL=%s\nADMIN_PASSWORD=%s\n' \
    "$(openssl rand -hex 24)" "operator@example.org" "$(openssl rand -hex 24)" > .env
)
docker compose up --build -d
docker compose ps
curl -fsS http://localhost:8090/api/config
```

The configuration endpoint should include `"demo":false`. Open http://localhost:8090 and sign in with the operator email and generated admin password. Create a slot, register a separate test account in a private browser, then book the slot. The operator sees the booking and contact email. There are no seeded demo users in this mode. Changing the bootstrap password in .env does not rotate existing credentials.

Check persistence without printing personal information or caption content.

```sh
docker compose exec postgres psql -U postgres -c 'SELECT count(*) AS accounts FROM users;'
docker compose exec postgres psql -U postgres -c 'SELECT count(patient) AS bookings FROM slots;'
docker compose exec redis redis-cli ping
docker compose logs --tail=30 api
```

Use `docker compose stop` to stop the services and `docker compose up -d` to resume. Preserve the PostgreSQL volume. For an externally reachable installation set PUBLIC_URL to the HTTPS origin ending in / and configure a TLS reverse proxy. Keep the database and Redis private. Grant the staff role only to verified operators. For Flutter rooms run `flutter run --dart-define=MYEAR_URL="$MYEAR_URL"` inside client with the same HTTPS origin **without** the trailing slash. A phone's localhost points to the phone.

## Verification

* Run `pytest server tools` for local API and mocked BHASHINI tests. For a fresh isolated Postgres and Redis setup see [.github/workflows/access.yml](.github/workflows/access.yml).
* Run the browser suites listed in [the checklist](FEATURES.md), starting with `node tools/browser.cjs`, with Playwright installed, a fresh demo server running, and CHROME set to a Chromium executable. The suite uses simulated media. It never sends SMS or places calls.
* Run `cd client && flutter pub get && flutter analyze && flutter test` with Flutter 3.35.7. See [mobile instructions](client/README.md).
* See [source permissions](SOURCES.md) and [pilot scope](PILOT.md). This is a pilot. Do not use it to collect medical records or provide emergency monitoring.
