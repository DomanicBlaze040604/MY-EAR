# MY-EAR

Free Hindi and English communication tools. The working mobile project lives in [client](client) and the API and website in [server](server). The repository root retains the earlier experimental Flutter sources for comparison. Run Flutter commands inside client.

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
* Use fictional details only. Sign up with a test email and a password of 10 or more characters. Reserve and cancel a slot, share community messages or draft an SOS. SMS transmission and emergency calls require confirmation on a suitable phone.
* In a separate private browser, sign in as **clinic@example.org** with **TryMYEAR2026!** for demo admin counts, scheduling and job publishing. This demo account is shared. Slots are fictional and no provider is contacted.

## Postgres and Redis

```sh
export DB_PASSWORD=$(openssl rand -hex 24)
export ADMIN_EMAIL=operator@example.org
export ADMIN_PASSWORD=$(openssl rand -hex 24)
docker compose up --build
```

Keep these values in a private secret store for subsequent starts. Browse http://localhost:8090. For a different installation set PUBLIC_URL and terminate TLS at the reverse proxy. This mode runs main:app. Demo accounts, SQLite and in-process Redis are confined to demo:app or explicit DEMO=1. Admin creation occurs on first start. Shared rooms require no login. Sessions expire after 24 hours. Appointments disclose the account email to the slot owner. Account and booking records persist. Staff can post jobs and manage their own schedule. Admins can also remove posts and see aggregate counts. Grant the staff role only to verified operators in Postgres.

## Verification

* Run `pytest server tools` for local API and mocked BHASHINI tests. For a fresh isolated Postgres and Redis setup see [.github/workflows/access.yml](.github/workflows/access.yml).
* Run `node tools/browser.cjs` with Playwright installed, a fresh demo server running, and CHROME set to a Chromium executable. The suite uses simulated media. It never sends SMS or places calls.
* Run `cd client && flutter pub get && flutter analyze && flutter test` with Flutter 3.35.7. See [mobile instructions](client/README.md).
* See [source permissions](SOURCES.md) and [pilot scope](PILOT.md). This is a pilot. Do not use it to collect medical records or provide emergency monitoring.
