# MY-EAR feature checklist

[Use the free web app](https://my-ear-access.vercel.app/) · [Run locally](README.md) · [32 production checks](ops/CHECKLIST.md) · [Data permissions](SOURCES.md)

The website is a pilot. Use fictional information to explore care and booking flows. A browser test with a simulated camera, microphone or sensor checks the software flow only. It cannot establish accuracy, clinical safety or support on your device.

## Guided speech practice

[Launch games](https://my-ear-access.vercel.app/#practice) · [View progress](https://my-ear-access.vercel.app/#progress)

Four Hindi and English exercises cover word order, listening to similar sounds, tapping a syllable rhythm and recording a phrase for self-review. Single-skill and mixed sessions offer 3, 5, 8 or 10 rounds. Saved results support pause, resume, early finish, retries, a daily goal, a seven-day activity chart, streaks, skill trends and JSON export. Skips are separate. Signed-in web sessions, goals, scores and lesson results sync across devices. Guest results stay local until explicitly imported. The app checks for conflicting changes. No recordings are stored in the history. These games are not diagnostic or therapist-supervised.

## Live conversation

- **[Live conversation](https://my-ear-access.vercel.app/#live)** runs in person and in MY-EAR calls. Choose from live sign suggestions, edit the text, speak selected words or the whole draft, and send confirmed text to call participants. Optional hands-free drafting appends repeated strong predictions. In person you can also opt into immediate speech for provisional words. Speech and typing update matching ISLRTC signs. Optional playback uses inline videos. Missing words are shown. The other person may enable spoken playback of received text.
- **[Combine signs](https://my-ear-access.vercel.app/#combine)** separates movements in a short recording without mandatory pauses. Replay, split, merge, correct and append words. Personal movement labels can be saved in an encrypted file. Only 4 of 356 artificially joined triples had every first choice correct. Review each word.
- **[Live signing](https://my-ear-access.vercel.app/#signcall)** lets you invite a trusted signer to an open-ended video conversation. The default video stream has no microphone. Type an interpretation and review it before speaking it. The service does not supply interpreters.

These tools do not automatically interpret unrestricted ISL or translate full spoken grammar into signing. The [README](README.md#live-conversation-for-two-people) covers controls, privacy and tests.

## Translate

[Open Translate](https://my-ear-access.vercel.app/#translate) on the web. No account required.

1. **Sign to text and voice** opens an experimental ISL fingerspelling reader for A–Z and 0–9. Start the camera and hold your hands in frame. Add a steady suggestion manually or turn on **Hands-free spelling**. Lower your hands briefly to repeat letters and for two seconds to separate words. Review, copy, speak or share the resulting draft. It cannot decode unrestricted conversation. Use **Match personal signs** for your own whole phrases.
2. **Speech or text to ISL** accepts English or Hindi dictation and typing. Missing words automatically request both ISLRTC indexes. **Load full ISLRTC index** also works manually. Try “water please” and select **Play matching signs**. The in-app player steps through the first video for each matched phrase in input order. Use Next sign, Previous sign, Replay or Close video. Games use the same player. Select individual words for alternate signs. Unknown words are flagged and skipped. YouTube access and browser playback permissions are required.
3. **Text to voice** reads English or Hindi aloud and can convert Roman Hindi before speaking. Voice availability depends on the device.
4. **[Read whole ISL signs](https://my-ear-access.vercel.app/#isl)** uses a separate on-device model with 262 isolated signs and 15 topics. Select English or Hindi, check the supported signs, tap **Read one sign**, then select a suggestion to append it. For up to ten signs choose **Start sign sequence**, lower both hands between words and confirm or edit the suggestions. No automatic speaking or sharing. In 1,070 held-out clips the unfiltered topic setting showed suggestions on 827 and included the correct answer on 486. It can mistake unrelated movements for known words.
5. **Show as signs** on Android and iPhone opens the in-app dictionary from a typed reply or caption. The message travels to the configured page after loading and stays out of the URL.
6. **[ISL conversation](https://my-ear-access.vercel.app/#conversation)** accepts one of 45 listed sentences, signed continuously within a single turn. Choose a topic and output language, start the camera, press **Record sentence** and sign after the countdown. Review suggestions, correct the text, speak and add the turn. Your partner can type or dictate a reply and play dictionary signs. Tap a listed sentence for camera-free use. Up to 20 personal motions and the thread stay in memory until cleared or closed. The clipboard button copies confirmed turns. In 308 recorded examples the correct sentence appeared among up to three suggestions 135 times across all topics and 225 times with the correct topic selected.

On 4,825 held-out coordinates the fingerspelling reader returned 3,835 correct suggestions, 320 incorrect suggestions and 670 rejections. These numbers describe one dataset, without an independent signer or physical camera study. [Source and evaluation method](SOURCES.md). The browser test in `tools/translate.cjs` checks the conversion flow with coordinate, dictation and voice fixtures. It verifies playlist construction without streaming the videos.

On iPhone, open the live site in Safari and choose **Share → Add to Home Screen**. Start the camera online in the installed web app to load its tracking files. Offline camera restart was exercised in Chromium with synthetic input. Safari on a physical phone still needs device testing.

## Local captioning

[Video subtitles](https://my-ear-access.vercel.app/#subtitles) supports browser-decodable files up to 120 MB and ten minutes. The local Whisper worker creates editable timed lines, with in-app playback, timestamp seeking, SRT and WebVTT. Two-channel mode labels speakers in recordings that already have isolated left and right tracks. Room users can select local Hindi and English detection for microphone or tab input. It chooses a dominant language per window. Mixed-language accuracy and performance on slower phones need evaluation.

## Communication

| Feature | What works | Verification and limits |
| --- | --- | --- |
| Live captions | English (India) or Hindi mic input, interim text, final lines and typing | Browser speech fixtures. Mixed Hinglish accuracy varies by engine. |
| Roman Hindi | Convert Roman spellings to Devanagari with 9,074 local entries | Browser and offline checks. This is transliteration. |
| Speak replies | Hindi and English device voices, editable large text | Simulated TTS. Requires installed voices. |
| Phrase cards | Hospital, police, travel and everyday conversation | Browser, Flutter widget and offline checks |
| Group rooms | Create without an account, copy invitation, generate or scan QR, join by code, leave or end for all | Two browsers and API. Links grant read and write access for up to one hour. |
| Speaker labels | Participants choose their own names | Browser. No automatic speaker identification. |
| Vocabulary | User-defined corrections to recognized speech | Browser fixture |
| Transcript | Latest 200 lines, speaker counts, question and action highlights, TXT and approximate SRT downloads | Browser. Rule-based highlights and arrival times. |
| Meetings | Share audio from an authorized browser tab, including a meeting or video | Synthetic audio track. Browser support varies. No native Zoom or Meet bot. Local files use the separate subtitle tool. |
| Classroom | Projector layout and large type | Browser |
| Personal video calls | Two seats, invitation link, camera, mic, chat, optional shared speech captions and host termination | Two Chromium sessions with synthetic media. Requires a viable direct network path. No telephone network integration. |
| [Mitra guide](https://my-ear-access.vercel.app/#guide) | Bilingual search, highlighted walkthrough, progress, optional speech outside rooms and separate phone guide | 34 home topics and 14 room stops. Local search over authored explanations. Flutter includes offline phone help. |
| Accessibility | Responsive layouts, contrast toggle, keyboard controls, live regions, reduced motion | Desktop and mobile viewport checks. No formal WCAG audit. |
| 3D visualizer | Rotate, drag, change height and respond to microphone volume | Browser |
| Offline | Cached web shell, phrase cards and local Hindi lookup after first load | Browser offline reload. Live sessions require connectivity. |

## Signs and learning

| Feature | What works | Verification and limits |
| --- | --- | --- |
| Sentence reader | Bilingual review, 45 fixed sentences across six topics, repeated turns, temporary personal matching and sign video replies | Simulated camera, motion fixture, speech stubs and real offline tracker startup. Open-ended translation and live signer validation remain outstanding. |
| ISL lookup | Hindi or English typing, dictation or caption lookup, multiword matching, related terms and embedded ISLRTC videos | Core links and external indexes. 16,181 normalized search terms observed, including aliases. External videos can change. |
| Camera gestures | Seven MediaPipe shortcuts, editable text and speech | Model startup with simulated camera. The shortcuts are separate from ISL. |
| Personal signs | Teach a motion, match isolated or repeated signs with pauses, edit and speak the text, animate taught hand movements in phrase order, save up to 20 examples in a passphrase-protected .myear file and reopen it for camera-free replay | Synthetic motion and browser tests cover file export, rejection of a wrong passphrase, replay and matching after import. Unsaved examples clear on close. No full ISL interpretation or signing avatar. |
| Courses and lectures | [Four in-app lessons](https://my-ear-access.vercel.app/#lessons), 20 ISLRTC clips, bilingual quizzes, saved unique correct answers and reset, external NCERT book directory, local short lessons on implants, care, ISL and interpreters | Browser. Externally hosted lessons depend on publishers. |
| Games | Lesson quizzes, vocabulary matching, scores, account or guest progress and reset | Browser |
| Speech practice | Example pronunciation, short recording and playback for comparison | Simulated microphone. Self-guided practice only. |

## Care, safety and devices

| Feature | What works | Verification and limits |
| --- | --- | --- |
| Scheduling | Staff publish audiology, ISL, combined or hearing aid review slots. Members book, cancel and download a FHIR R4 appointment | API, browser and concurrency guards. The public service has no seeded providers. |
| Interpreter-assisted visits | Provider assigns a verified interpreter. Patient, provider and interpreter join a scheduled WebRTC visit with chat, mute, captions and revocation | Three browsers with synthetic media. No staffed relay service or guaranteed connectivity. |
| Health history | Passphrase-encrypted local notes, lock, delete or erase | Browser. No cloud medical record or recovery if the key is lost. |
| Listening check | Left and right headphone tones and responses | Browser. Uncalibrated, no diagnosis. |
| Tinnitus support | Adjustable, timed masking noise | Browser. No treatment claims. |
| Battery | Read standard Bluetooth Battery Service on compatible devices | Simulated Bluetooth. No manufacturer fitting or tuning API. |
| Find hearing aid | Save, reopen in maps and forget a phone location | Simulated geolocation. Manual bookmark only. |
| Sound alerts | Adjustable volume threshold, meter, visual cue, vibration and optional browser notification | Synthetic mic. Foreground only. No hazard classification. A watch might mirror phone notifications. |
| Wear OS | Standalone local sound meter, adjustable limit, vibration and an optional impact check-in on the watch | Foreground only. Synthetic unit tests. No automatic emergency contact or clinical validation. |
| Impact check-in | Motion threshold, vibration, dismiss and SOS draft | Synthetic acceleration. Cannot reliably detect falls. |
| Emergency | Editable SMS with optional current location, open 112 dialler, saved contact in Flutter | Simulated location. No automatic dispatch or test calls. |
| Public resources | UDID, myScheme and National Career Service links | Link targets checked. Applications stay on official sites. |

## Accounts, community and operations

| Feature | What works | Verification and limits |
| --- | --- | --- |
| Accounts | Register, sign in, sign out, add or revoke passkeys, device PIN or biometrics through WebAuthn | API, password round trip and virtual authenticator. One-use password recovery codes work when generated in advance. Email ownership is not verified. |
| Google sign-in | Conditional Google Identity Services login and explicit linking after signing into an existing account | Requires an authorized Google Web client ID. Automated tests use signed fixtures and a simulated provider. Live Google login requires provider setup. |
| [Social](https://my-ear-access.vercel.app/#social) | Private-by-default profiles, people search, follow approvals, feed and caption search, photo albums, caption edits, follower removal, 24-hour stories, video clips, comments, likes, saves, links and activity | Web. Up to five photos or one video, 1.5 MB combined. |
| Feed controls | In-place likes, saves, edits and comments, link sharing to mutual followers, tappable hashtags, incremental pages and swipeable albums and stories | Web. Clip autoplay is opt-in and starts muted. |
| Reading Social | Read posts, comments, direct and group messages aloud, or browse matching Hindi and English ISL dictionary videos in place | Browser voice support and publisher playback permissions vary. Word matching only. |
| For you | Recent eligible posts ranked by follows, likes and saves, with reasons | Web. Ranked within pages of 12. Chronological feed remains available. |
| Groups | Private invitations to mutuals, accept or decline, paged history, messages, member removal, leave and owner deletion | Web. Up to 16 members including host. History persists after reload. |
| Social Live | Host camera and microphone, direct viewer stream, typed live captions | WebRTC. Up to four followers. Connectivity depends on network and ICE configuration. |
| Edit media | Crop, filter, overlay, trim, mute and mix user-supplied audio, including photo-to-video export | Web. Browser codec and recording support required. No commercial music catalogue. |
| Browser alerts | Opt in or out through Activity. Generic Web Push for follows, requests, messages, invitations, likes and replies | Web. Provider requests tested with a mock. Real device delivery requires permission and OS support. |
| Messaging and safety | Mutual followers can message, react, unsend, share posts, invite each other to video calls and start caption rooms. Search chat history and track private unread counts. Block, unblock, report, delete own items and admin review | Visible chats poll every four seconds. Server-stored messages have no end-to-end encryption. |
| Community | Post, read, paginate and remove own messages | API and browser. Admin can remove posts. |
| Jobs | Staff publish openings and members browse them, plus the NCS link | Role tests. No recruiting or placement service. |
| Clinic and admin | Staff schedule, see bookings on their own slots, assign interpreters and publish jobs. Admin sees account and booking totals. | API and browser. No enterprise tenant provisioning. |
| Mobile | Flutter captions, speech, phrase cards, SOS, trusted contact, server selection, caption rooms, embedded ISL lessons and video dictionary, Android Bluetooth and accessibility settings | Widget tests cover launch requests. Native playback still needs device checks. No store release. Other tools run in the web app. |
| Infrastructure | Vercel FastAPI and static CDN, Supabase PostgreSQL, expiry jobs and private daily snapshots, Redis in Compose, paginated appointments, OpenTelemetry logs and scheduled public performance checks | [Deployment and recovery](ops/README.md). No paid services or subscriptions. |

## Outstanding integrations

Unrestricted ISL conversation and avatar translation, trained Hinglish models, voice cloning, automatic diarization, a meeting bot, carrier calls, family account management, Auracast, full hearing aid tracking and clinician tuning, Apple Watch support, validated fall and alarm detection, staffed medical and interpreter services, insurance claims assistance and job placement are unavailable. iSign data and live BHASHINI services need authorization. Clinical validation, independent backups of the hosted project, moderation operations, accessibility evaluation and store publishing remain open.

## Evidence

* [Recovery tests](ops/test_hosted_backup.py) encrypt fictional records and check the simulated email attachment after decryption. [Restore checks](tools/rehearse_restore.py) cover the five tables on isolated PostgreSQL. No production records are used.
* `server/test_api.py` exercises rooms, expiry, privacy, replay protection, booking, roles, call credentials, signaling and revocation on demo, PostgreSQL with Redis, and PostgreSQL with shared expiring state.
* `tools/browser.cjs`, `family.cjs`, `visit.cjs`, `daily.cjs`, `device.cjs` and `signs.cjs` contain the browser and motion checks. Use `LIVE=1` with the browser suite to omit demo bookings and community writes.
* `tools/test_bhashini.py` uses a mock. Flutter tests live under `client/test`.
