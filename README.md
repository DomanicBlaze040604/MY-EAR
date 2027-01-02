# MY-EAR

<img src="server/static/my-ear.svg" alt="MY-EAR ear and speech bubble logo" width="96" height="96">

[32 production checks](ops/CHECKLIST.md) · [Availability and response time](https://github.com/DomanicBlaze040604/MY-EAR/actions/workflows/monitor.yml)

**Free Hindi and English communication tools for Deaf and hard-of-hearing people, families, classrooms and clinics in India.**

[Open MY-EAR](https://my-ear-access.vercel.app/) · [Ask Mitra](https://my-ear-access.vercel.app/#guide) · [Live conversation](https://my-ear-access.vercel.app/#live) · [ISL conversation](https://my-ear-access.vercel.app/#conversation) · [Try Translate](https://my-ear-access.vercel.app/#translate) · [Speech games](https://my-ear-access.vercel.app/#practice) · [My progress](https://my-ear-access.vercel.app/#progress) · [Social](https://my-ear-access.vercel.app/#social) · [Feature checklist](FEATURES.md) · [Mobile setup](client/README.md) · [Build results](https://github.com/DomanicBlaze040604/MY-EAR/actions/workflows/access.yml)

**First visit?** Tap the smiling ear **Ask Mitra** or choose **New here? Take a tour**. Browse 34 topics in English or हिन्दी. Search by feature, try “How do I play speech games?” or “बैटरी”, or follow the highlighted controls. Open a tool only when ready. Inside a caption room the guide switches to 14 room-specific controls. Close with Escape or × and resume from the saved step. Optional read-aloud outside rooms uses your device's speech service. The guide itself uses local keyword matching and saves language and tour position, without recording questions. Its content is in the offline cache after the first successful load.

**On iPhone**, open [MY-EAR](https://my-ear-access.vercel.app/) in Safari. Choose **Share → Add to Home Screen**, enable **Open as Web App** if prompted and tap **Add**. Launch from the new icon and open **Translate → Read whole ISL signs**. Start the camera once while online and grant permission. The installed web app may have separate browser storage and permissions. This route works independently of native app signing and App Store review.

**Everyday resources** links to the official National Career Service, UDID and myScheme sites. The emergency row opens the 112 dialler for confirmation. Mitra moves into the footer to keep that action clear on narrow screens.

Start a shared caption room, type a reply to speak aloud, fingerspell a message or look up Indian Sign Language (ISL) videos. These tools work without an account. Sign in for appointments and the community board. **There are no payments, subscriptions or paid tiers.**

[![MY-EAR home page with Start a room, Join room and Translate beside a sample conversation in Hindi and English](docs/my-ear-web.png)](https://my-ear-access.vercel.app/)

<p>
  <a href="https://my-ear-access.vercel.app/#guide"><img src="docs/mitra-guide.png" width="275" alt="Bilingual guide with topic filters and a question box"></a>
  <a href="https://my-ear-access.vercel.app/#resources"><img src="docs/resources.png" width="275" alt="Mobile links for jobs, UDID, government benefits and 112"></a>
</p>

> [!IMPORTANT]
> MY-EAR is a public pilot. Use fictional details for care and booking demonstrations. Confirm important messages with the speaker or a qualified interpreter. A listening exercise cannot diagnose hearing loss. Motion and volume cues cannot reliably detect danger. An SOS draft requires you to send the message or place the call.

## Find your way

| I want to… | Go to |
| --- | --- |
| Try the new translator | [Translate step by step](#translate-step-by-step) · [Recognition results](#how-the-camera-reader-works) |
| Join a conversation | [Caption rooms](#caption-rooms) · [Video calls and appointments](#video-calls-and-appointments) |
| See what the app covers | [Feature guide](#feature-guide) · [Language support](#language-support) · [Remaining work](#remaining-work) |
| Understand the implementation | [Architecture](#architecture) · [Languages and libraries](#languages-and-libraries) · [Repository map](#repository-map) |
| Understand data collection | [Data and retention](#data-and-retention) · [Security and permissions](#security-and-permissions) |
| Run or extend MY-EAR | [Local demo](#local-demo) · [Docker Compose](#docker-compose) · [Flutter](#flutter) · [API reference](#api-reference) |
| Test or operate the service | [Verification](#verification) · [Deployment and recovery](#deployment-and-recovery) · [Troubleshooting](#troubleshooting) · [Sources and contributions](#sources-and-contributions) |

## Translate step by step

Open [Translate](https://my-ear-access.vercel.app/#translate) or select **Translate** on the home page. Choose the direction you need.

### Live conversation for two people

[Open Live conversation](https://my-ear-access.vercel.app/#live) to use the tool in person. Inside a MY-EAR video call or visit, select **Live conversation** after joining. Each person controls their own camera analysis, microphone, voice playback and sign videos. This feature works inside MY-EAR. It cannot capture another app’s private call.

1. Select English or हिन्दी. Choose **Start live signs** and show one of the 262 listed signs. Suggestions change as your hands move. Choose the word you meant and correct the draft. **Speak each word I choose** reads selected suggestions immediately. **Add repeated predictions to my draft** is optional. It appends a guess after three successive strong predictions. Lower your hands briefly before repeating a word. For in-person use, **Speak automatic guesses aloud** also voices these provisional words without a tap. Even strong predictions can be wrong. Automatic voice stops when you start dictation or turn off the camera. **Speak signed message** reads the whole draft. The camera never sends a prediction automatically.
2. Your partner can type or choose **Start live speech**. With microphone permission, interim text appears as speech is recognized. Matching dictionary signs appear as buttons. The short list works immediately. **Load extended dictionary** fetches the full English and Hindi indexes from GitHub. Unmatched words are listed.
3. Tap a sign or enable **Play matching ISLRTC videos automatically via YouTube**. Matching clips play inline in input order for finalized speech, typed text or incoming call messages. Use **Next sign** if automatic playback is blocked. A new turn can replace the previous player. These dictionary clips do not convey full ISL grammar.
4. In a call, **Send signed text** and **Send reply** send reviewed text over the peer connection. Each participant can open **Live conversation** to see matching signs for incoming text and shared captions. **Read incoming messages aloud** is optional. For ongoing spoken captions use the existing **Share live captions** control with everyone's consent. Local live dictation and shared captioning use separate controls. A speech provider may process audio or text.
5. **Stop live signs** releases the in-person camera. During a call it stops just the reader. Use the call controls to turn off the camera or leave. **Close live conversation** clears the live drafts. The call's existing message log remains until the call is closed.

**Accuracy matters.** The real-time reader reuses the isolated word model with rolling windows of up to 18 frames. Its guesses can be wrong even on a supported sign. No live accuracy figure has been established. Use a qualified interpreter for consequential conversations.

### Combine signs and invite a fluent signer

- [Combine signs](https://my-ear-access.vercel.app/#combine) records up to nine seconds. You can keep your hands up between words. Follow the countdown, sign at a steady pace and choose **Finish**. Inspect each suggested movement, replay the tracked hands, split or merge segments, remove extras, choose a word or type a correction. **Use reviewed words** appends the result to your editable draft. For a few reviewed pronoun and description pairs, an optional English or Hindi sentence is available. The system cannot infer open-ended grammar, negation, facial expression or intent.
- **Remember** links a movement to your corrected label in this session. Use **Personal signs** to save or open up to 20 examples in an encrypted .myear file. The file contains labels and hand positions. Keep the passphrase separate. Clearing the conversation or closing it discards the in-memory library.
- [Live signing with a partner](https://my-ear-access.vercel.app/#signcall) opens a one-hour, two-person invitation for a fluent signer you know. Share the guest link privately. Joining requests video only. Both participants can sign freely and send text. Choose **Use in speech draft** on an incoming interpretation, verify the words, then **Speak interpretation**. No interpreter is supplied or verified. The optional live reader and dictation are available in this call as well.

In a [synthetic boundary test](SOURCES.md#combining-signs), the reader detected three movements in 255 of 356 three-clip sequences. Only four had all three first choices correct. These were isolated clips joined for testing. Real conversational accuracy remains unmeasured.

### ISL conversation

**[Open the two-way reader](https://my-ear-access.vercel.app/#conversation)** on the web or tap **ISL conversation** in the Flutter client to launch the browser. No login is required. This experimental tool recognizes patterns from **45 fixed sentences** across six topics. It often makes mistakes and cannot interpret unrestricted ISL. For medical, legal and emergency decisions, involve a qualified interpreter.

1. Choose **English** or **हिन्दी**. Select a topic such as **Needs**. Open **Supported sentences** to see the choices. Tap a phrase like “I need water” to use it without a camera.
2. Select **Start camera**. Frame your shoulders and both hands. Press **Record sentence**, wait for “Sign now” and sign the whole listed phrase without a pause between words. Select **Finish** when done or wait up to six seconds. The camera uses a two-second countdown.
3. Check the suggestions with the signer. Select only a correct one, or type a correction. Choose **Speak message** for audio and **Add signed turn** to place the text in the conversation. Neither happens automatically.
4. To try a personal movement, enter its meaning after capture and choose **Remember this motion** before adding the turn. Up to 20 examples can be matched again during this session. A personal match appears alongside the standard suggestions. It stays in the language you entered.
5. The other person can type or choose **Dictate reply** if the browser supports speech input. **Show reply as signs** lists missing words and offers ISLRTC videos in the order typed. Select **Play** to load the embedded player. This lookup cannot supply grammatical ISL. Choose **Add reply** to keep the written turn.
6. Use **Copy conversation** to copy confirmed turns to the system clipboard. **Clear conversation** or closing the panel discards the thread and personal motions. Clipboard copies remain under device control. Camera snapshots stay in memory during recognition. Switching tabs stops the camera and dictation. Microphone input may use a browser speech service.

**How often did it work?** On 308 recorded examples, selecting the correct topic helped substantially. The first suggestion was wrong more often than it was right, even with a topic. These are development results from one dataset. They do not measure live camera accuracy. [Method and limitations](SOURCES.md#isl-conversation-model).

| Topic setting | First suggestion correct | Correct among up to three | No suggestion |
| --- | ---: | ---: | ---: |
| All topics | 74/308 | 135/308 | 6/308 |
| Correct topic supplied | 148/308 | 225/308 | 9/308 |

### Sign to text and voice

1. Select **Sign to text and voice** and **Start camera**. Allow camera access. Keep your hands well lit and fully in the frame.
2. Hold one ISL letter or digit steady. The reader waits for four consistent suggestions. If the pose is unclear, adjust your position or lighting.
3. Choose **Add** for the suggested character, or enable **Hands-free spelling**. Hold each letter steady. Lower both hands for a second to repeat a character, or for two seconds to start a new word. An uncertain pose alone cannot repeat a letter. Nothing is automatically spoken or sent. Use **Space**, **Backspace** or the editable text box to correct it.
4. Choose **Speak message**, **Copy text** or **Show as signs**. In a caption room, **Sign a reply** also lets you move the text into the message field for review before sending.
5. Select **Stop camera** or close the panel. Image processing runs on the device.

The reader covers **A–Z and 0–9** as individual hand shapes. A static pose can lose meaning conveyed by movement, facial expression, body position or context. Full conversational signing still needs a fluent signer or interpreter.

### Whole signs to English or Hindi

1. Open [Read whole ISL signs](https://my-ear-access.vercel.app/#isl) or select it under **Translate**. Pick the output language. Choose one of 15 topics to narrow the suggestions. Open **Supported signs** to check the vocabulary.
2. Start the camera. Tap **Read one sign** and perform one supported movement during the 2.5-second capture. Keep your hands in view. The browser uses hand positions locally.
3. Pick a suggestion or **None of these**. Repeat to build an editable message. Switching to fingerspelling preserves the draft and stops the camera. **Speak message** requests a voice in the language of the text. Mixed-language playback depends on the device.
4. Confirm the meaning with the signer. The model has 262 classes and often misidentifies signs, including unfamiliar movements. Use a qualified interpreter for medical, legal or emergency decisions.

**Hands-free sequences.** Choose **Start sign sequence** and show one supported sign at a time. Lower both hands out of view for one second between signs. Choose **Finish and review** or stop automatically at ten segments. Choose or type a word in each box, skip unwanted guesses and select **Add reviewed signs**. The message stays editable. Very brief movements are ignored. A movement lasting more than about 4.5 seconds needs manual correction. The camera splits on pauses and does not infer grammar, facial cues or uninterrupted sentences. No suggestion is spoken automatically.

In a test of 1,070 isolated recordings, **All topics** showed suggestions on 827, with the correct label among the three choices on 486 and first on 353. These figures use stored landmarks. They do not measure real-time camera accuracy or sentence translation. See [source and evaluation](SOURCES.md#isolated-isl-word-recognition).

### Speech or text to ISL

1. Select **Speech or text to ISL**. Type `water please` or `पानी कृपया`. For audio input, select English or Hindi, choose **Dictate** and grant microphone access.
2. Inspect the recognized words. **Roman → हिन्दी** converts known Roman Hindi spellings. Missing terms trigger the extended English and Hindi index download from GitHub. Use **Load full ISLRTC index** to request it manually. The request contains no search text.
3. Review the matches. A phrase can have several sign variants. Select a word to view an individual entry, or choose **Play matching signs** to step through the first video for each match, up to 30 matches.
4. Check every skipped word. Unknown terms are marked. The sequence follows the input word order and does not apply ISL grammar. Use **Next sign**, **Previous sign**, **Replay** and **Close video** inside MY-EAR. If a publisher blocks embedding, try a different word or variant.

**[Basic ISL course](https://my-ear-access.vercel.app/#lessons)** groups 20 dictionary entries into everyday conversation, hospital visits, symptoms, and reading and planning. Choose **Watch** to start a set of five. Use **Try this quiz** to identify the signs in random order. The score shows correct answers this round. Course progress counts distinct signs answered correctly across attempts. The app stores those IDs in account progress when signed in or locally as a guest. MY-EAR created these exercises. The NCERT book directory is a separate external resource.

The embedded videos come from the **Indian Sign Language Research and Training Centre (ISLRTC)**. The extended lookup produced **16,181 normalized search terms** in testing. This includes aliases and variants. Several terms can point to one sign. Video availability, network access and browser playback settings affect the result.

### Text to voice

Choose **Text to voice**, enter a message and select **Speak text**. Try `नमस्ते` or `Please write that down.` Choose **Stop voice** to interrupt playback. The web app requests a Hindi voice when it detects Devanagari and an Indian English voice otherwise. The device decides which voices are available.

### Personal signs and gesture shortcuts

| Tool | How to use it | What it recognizes |
| --- | --- | --- |
| **Match personal signs** | Enter a phrase, record a two-second example and repeat it with **Match sign**. Review the text before **Speak reply**. Choose **Start continuous matching** to combine repeated signs. Move both hands out of frame for at least half a second between signs. Choose **Stop continuous matching**, edit the reply and select **Animate my reply** to replay taught hand movements in sequence. Missing words are listed. Replay or remove individual examples. | Your own movements. The app compares one or two hands over time using dynamic time warping. Up to 20 examples stay in memory until the panel closes. You can save an encrypted file for later. |
| **Gesture shortcuts** | Hold a pose until a message appears. Edit the reply before speaking it. | Seven preset shortcuts, including thumbs up, open palm and pointing up. Their meanings are app conventions, separate from the ISL dictionary. |

#### Save your own signs privately

1. Open **Translate → Match personal signs**, name a phrase and record an example. Choose **Stop camera** to keep working without the camera.
2. Expand **Save or open my signs**. Enter a unique passphrase of at least 12 characters and choose **Save encrypted file**. Keep the passphrase separate. MY-EAR cannot reset it.
3. Open an empty sign panel, choose the downloaded .myear file, enter the same passphrase and select **Open saved signs**. Replay works without a camera. Start the camera to match new movements.

The browser encrypts labels and two-dimensional hand coordinates using AES-256-GCM with a random nonce and a key derived using PBKDF2-SHA-256 with 600,000 iterations and a random salt. No video, passphrase or sign file is sent to the API. Treat the files as private. Deleting an example from the panel leaves existing downloads unchanged. Device speech services may process text when you choose to speak.

## MY-EAR Social

[Open Social](https://my-ear-access.vercel.app/#social) and sign in. Pick a handle and optional bio. The handle and bio are visible to other members. New profiles require follower approval by default. Uncheck that option to let signed-in social members see your posts. The original community and jobs board has its own audience and permissions.

- Choose **+ Create** for a text post, an album of up to five photos, a short video clip or a 24-hour story. Include a written description or transcript. Only upload content you have permission to share. Remove location and other private metadata from videos first. Images are converted to WebP. Video playback depends on browser codecs.
- Choose **People** to search handles, follow, approve requests, remove followers or block a profile. Mutual followers can send text messages. Open **Activity** for recent events and **Saved** for bookmarks. Open **Inbox** to see the latest message in each conversation. Unread counts sync across devices and stay private to the reader. The inbox refreshes every ten seconds and the open chat checks every four seconds while visible. Search chat history, heart a message, unsend your own text, or use Ctrl/⌘ + Enter to send. Unsend removes the message for both participants but cannot recall what someone has already read or copied. From a chat, choose **Invite to video call** or **Start group caption room**. Confirm before sharing a one-hour invitation. Anyone with a forwarded link can use it. The invitation is saved in the message thread. Leaving or blocking someone does not revoke a previously shared link. End the room or call to cancel access.
- **Feed** lists visible posts newest first. Scroll the tabs or expand **All social tabs**. Search updates after a short typing pause. Select a hashtag to search for it. The next two pages load as you scroll on supported browsers with data saving off. Use **Older** after that. Like or save without leaving your place. If the server rejects a change the button returns to its original state. Double-tap a photo to like it. Open comments or share a link to a mutual follower within the post. Comments share the post’s audience. Links still require permission.
- **Speak or show signs** opens below captions, comments and messages. Use **Read aloud** for the device’s Hindi or English speech service. Check the matched and missing words before choosing **Play matching signs**. The optional full word list comes from GitHub. Matching runs locally. Opening a sign video contacts YouTube. These are dictionary videos and do not translate complete ISL grammar.
- **Stories** displays one story at a time. Swipe or use the previous and next controls. Albums support the same gestures. Under **Clips**, choose **Play on scroll** to start visible clips muted. Use **Stop autoplay** to return to manual playback. Videos pause when you scroll past them, hide the tab or leave the feed.
- **Delete** removes your item. **Report** submits an item for admin review. Blocking removes both follow connections and hides each other’s profiles and conversations within Social. Unblocking can restore access to old messages. Messages are stored on the server without end-to-end encryption. Admins can review reported items. Keep medical and identifying information out of posts and chats.
- **Edit caption** updates your own post or clip unless it is under review. Albums have one shared caption and previous/next controls. A post can contain up to five photos or one video, up to 1.5 MB combined. The free deployment allows 4 MB of encoded media per account and 10 MB total. Text posts remain available when media storage fills.
- **For you** ranks each batch of 12 visible posts by other members. A follow contributes five points, a save three and a like one. Each interaction type counts up to four times per author. Ties use newest first. Each card shows why it appeared. Unfollow, unlike or unsave to change future rankings. Health records, calls, groups and messages are excluded.
- **Groups** → **Create group** lets you name a conversation and invite up to 15 mutual followers by handle. Invitees can decline or join. Joining grants access to earlier messages. The newest page refreshes every five seconds while visible. Use **Earlier messages** for older pages. Owners can remove members or delete the thread. Leaving keeps previous messages in the group. Blocking hides the other member’s messages. The group has a fixed invitation list at creation.
- **Live** → **Start live broadcast** shares your camera and microphone with up to four followers who choose **Watch**. Enter a title first. Hosts can send typed live captions. Viewers receive the stream without granting camera or microphone access. Direct WebRTC can reveal network addresses and viewers can record. Use **End broadcast** or **Leave broadcast** to disconnect. Restrictive networks may require a relay configured through `CALL_ICE_SERVERS`.
- **+ Create** → select one photo or video → **Edit media**. Centre-crop to a square, portrait or landscape frame. Add text, choose a filter on compatible devices, trim a video to 1–12 seconds or mute its original sound. You can mix in your own audio, set its volume or turn a still photo into a short video. **Apply edits** renders a preview locally. Review it before **Publish** or choose **Use original**. Video export requires browser recording and codec support. There is no licensed commercial music catalogue.
- **Activity** → **Browser alerts** → **Enable alerts** requests Web Push permission on this device. On compatible iPhones, add MY-EAR to the Home Screen and open it there first. Alerts cover follows, follow requests, likes, comments, direct messages, group invitations and group messages. The notification is generic. No names or message content are included. Turn off alerts on shared devices before signing out. Delivery depends on the browser, network and operating system.

## Speech games and progress

Open [Speech games](https://my-ear-access.vercel.app/#practice) under Practice and daily care. Select **English** or **हिन्दी**, then choose 3, 5, 8 or 10 rounds. A mixed session cycles through the games in order. A shorter session may include only some of them.

| Game | How to play | What counts |
| --- | --- | --- |
| Build a phrase | Arrange shuffled words, undo a choice or hear a prompt. Read your sentence aloud. | Exact word order when you submit |
| Steady syllables | Say each syllable as you tap at a comfortable pace. Restart the rhythm to retry. | Every tap interval within 25% of your average. Speech itself is not scored. |
| Sound pairs | Hear one of two similar words and choose what you heard. Reveal the word for visual review. | Correct selection. Revealing skips the scored round. |
| Speak and compare | Listen to an example, record up to 15 seconds and play your own voice back. You can record again before rating it. | Your choice of comfortable or needs more practice |

**Pause and resume.** Each submitted round saves immediately in this browser. Reopen Speech games after closing the panel or refreshing the page. Finish early to keep completed rounds. Skipped rounds count towards neither the daily goal nor skill scores.

**[My progress](https://my-ear-access.vercel.app/#progress)** shows a seven-day chart, a goal of 3–20 practiced rounds, consecutive practice days and separate skill totals. After ten attempts per skill, compare the last five with the preceding five. The last ten sessions offer retries for missed, skipped or unfinished rounds. Export the full history as JSON or clear speech progress separately from lesson progress.

**Progress and privacy.** Signed-in users save goals, session history, unfinished rounds, scores, lesson completions and ISL quiz results to a private account record. Open **Account → My progress** on another signed-in browser to reload them. Daily charts and streaks are calculated from the saved results. The account limit is 200 speech sessions or 490 KB. Export and clear completed history before reaching the limit.

Guest progress is shared within the browser profile and can disappear if site data is cleared. **Import guest results** copies completed guest sessions and lessons after confirmation. The guest copy remains on the device. If a write fails, the app keeps an account-specific pending draft in browser storage. Reopen progress online to retry. A newer revision from another device blocks stale writes. Download your pending copy before choosing the saved account version. Clearing synced progress affects the signed-in account. Raw recordings are discarded when the round closes. Use a personal profile. The activities are self-guided practice and do not measure clinical improvement or replace a speech-language professional.

## Video subtitles and local multilingual captions

[Video subtitles](https://my-ear-access.vercel.app/#subtitles) processes a local audio or video file in a browser worker. Select a file you have permission to caption, choose automatic Hindi or English detection or force a language, then choose **Create subtitles**. Activate two-speaker mode only when the recording has a different speaker on each stereo channel. Select any timestamp to review it, edit text in place and download SRT or WebVTT. Closing the panel discards the working copy. The file stays on your device.

The current limits are 10 minutes and 120 MB. Codec support varies. A first run downloads roughly 65 MB of static software and model data. A desktop browser with sufficient memory is recommended. Quiet or overlapping speech, background noise and code-switching can cause omissions or invented text. Review every caption.

For a shared conversation, select **Hindi + English · local** in a caption room before starting the mic or tab capture. The model compares English and Hindi likelihoods for each speech window. The mode is experimental. It chooses a language per window and can miss changes within a single phrase. Only the recognized lines are sent to the room. Microphone access, HTTPS and support for AudioWorklet and WebAssembly are required.

## Caption rooms

**Try a two-person conversation with two browsers.** Ask everyone before sharing speech or exporting a transcript.

1. The host selects **Start a room** and **Invite with QR**. Share the QR code or copy the private invitation link.
2. The other person opens the link or selects **Join room** and scans the QR or pastes the code. Each person enters a name. Labels are self-reported.
3. Choose **English (India)** or **हिन्दी** and **Start mic**, or type a message and choose **Send**. The browser shows interim speech locally and posts finalized lines automatically. Flutter lets the speaker review text before posting.
4. Under **Custom vocabulary**, enter one literal replacement per line, such as `my ear=MY-EAR`. These corrections apply to finalized web speech results. Use **Roman → हिन्दी** on a typed reply to convert `namaste` to `नमस्ते`.
5. Select **Large type** or **Classroom view** for a shared display. **Look up signs** uses your draft or the latest line. **Sign a reply** opens the camera reader.
6. **Highlights** counts lines and speaker names and extracts recent questions or possible actions using keyword rules. **Save text** exports TXT. **Save SRT** exports approximate subtitle timings based on message arrival.
7. **Leave** exits one device. The host can select **End for all** to remove the shared history. Exported copies remain on the recipients’ devices.

Anyone with the link can read and post to the room. The room expires **one hour after creation** and keeps at most **200 lines**. The host key stays in that browser tab's session storage. Keep the original tab available if you need to end the room early.

**For meetings or videos**, choose **Caption a tab** in a compatible desktop browser. Select the tab and include its audio. Confirm which input is being transcribed. Older browsers may fall back to the microphone. This workflow requires permission from participants and does not install a Zoom or Google Meet bot.

## Video calls and appointments

| | Personal call | Scheduled visit |
| --- | --- | --- |
| Start | **Tools → Captioned video call** | **Clinics → Open schedule** |
| Access | Host and one guest with a private link | Signed-in patient, slot owner and optionally an assigned interpreter |
| Time | Invitation expires after one hour | From 15 minutes before the scheduled time until one hour after it starts. The local demo relaxes the time window. |
| Controls | Camera, microphone, typed chat, optional shared captions, leave or end for both | Camera, microphone, chat, optional captions, leave and appointment management |

**Personal call.** Share the guest link with one trusted person. Someone else with the link can take a vacant guest seat. Verify who joined before speaking. Each person starts their own camera and can opt in to sharing finalized captions. Use **End call for both** to invalidate the invitation.

**Appointment.** A staff member offers a future slot for audiology, an ISL interpreter, audiology with ISL or a hearing aid fitting review. A member books the slot and shares their email address with its owner. The member can cancel before the start or download a minimal FHIR R4 Appointment JSON file. The file contains appointment details and no clinical observations.

**Interpreter.** For an ISL booking, the provider can assign a separate staff account before the appointment. A change invalidates the previous connection and participants must rejoin. The public app does not supply clinicians or interpreters on demand. An empty schedule means no matching openings are available.

Both call types use WebRTC. Peers may learn each other's network addresses. Media and chat travel between peers. MY-EAR does not record the call. A speech provider may process audio when captions are enabled. A direct connection can fail on restrictive networks because the hosted pilot has no dedicated TURN relay.

## Feature guide

| Area | Available today | Important limit |
| --- | --- | --- |
| [Communication tools](https://my-ear-access.vercel.app/#tools) | Large editable Hindi and English phrase cards for hospital, police, travel and everyday situations | Voice playback depends on installed voices. |
| Sound alerts | Foreground volume meter, adjustable threshold, screen highlight, vibration and optional phone notifications | Measures loudness only. A paired watch may mirror notifications. The separate Wear OS app also measures local audio. |
| Emergency help | Editable SMS, optional current location and a link to open India's 112 dialler. Flutter can save a trusted contact. | The user confirms sending or dialling. No automatic dispatch. |
| [Learning](https://my-ear-access.vercel.app/#learn) | ISLRTC video lookup, [four short video lessons](https://my-ear-access.vercel.app/#lessons) with replay and recall quizzes, plus the external NCERT book directory | External materials require internet access. |
| Lessons and games | Short lessons about cochlear implants, device care, ISL and working with interpreters. Quizzes, word matching, scores and progress reset. | Signed-in completion syncs. Guest progress stays local. |
| [Speech practice](https://my-ear-access.vercel.app/#health) | Hear an example, record up to 15 seconds and compare playback | Self-guided practice without clinical scoring. |
| Health journal | Date and encrypt local notes, lock, remove entries or erase the journal | No cloud sync or passphrase recovery. Use fictional entries in the pilot. |
| Listening and masking | Left and right headphone tone exercises and timed background noise | Uncalibrated exercises. Keep listening levels comfortable. |
| Motion check-in | Foreground impact cue, vibration, dismiss and SOS draft | Device motion permission is required. A dropped phone can trigger a cue. |
| [Hearing aid support](https://my-ear-access.vercel.app/#care) | Read a compatible Bluetooth Battery Service, save a phone location, reopen it in maps or forget it, and request a fitting review | A bookmark cannot locate a moving device. The app cannot change hearing aid settings. |
| [Social](#my-ear-social) | Profiles, follows, feed, stories, short clips, comments, likes, saves, messages and reporting. | Sign in and create a profile. |
| Community and jobs | Members browse and post discussions. Staff publish jobs. Authors and admins can remove posts. | Members can read posted information. Keep personal and medical details private. |
| Public services | [National Career Service](https://www.ncs.gov.in/), [UDID](https://www.swavlambancard.gov.in/) and [myScheme](https://www.myscheme.gov.in/) | Applications and eligibility decisions remain with the official services. |
| Accessibility and visuals | Contrast toggle, larger captions, keyboard controls, live regions, reduced-motion styles and a draggable 3D sound visualization with optional mic input | Formal WCAG evaluation and assistive technology studies remain open. |
| Accounts and admin | Email and password, passkeys, staff scheduling, job publishing and admin account and booking counts | Counts include test activity and are unsuitable as evidence of traction. |

## Language support

| Input or output | Implementation |
| --- | --- |
| Hindi and Indian English speech | Browser speech recognition or the mobile operating system's speech service. Choose one language for device recognition, or use local Hindi and English detection on the web. Mixed Hinglish accuracy varies. |
| Roman Hindi | A local 9,074-entry spelling lookup built from selected AI4Bharat Aksharantar pairs and common spellings. Unrecognized words stay unchanged. Transliteration changes the writing system and preserves the original words. |
| Spoken replies | Browser speech synthesis or Flutter text-to-speech. Check the voice packs available on the device. |
| Indian Sign Language | Live word suggestions, 45 predefined sentences, reviewable multi-sign drafts, personal movements, dictionary clips and two-person video signing. Automatic unrestricted interpretation and a signing avatar remain open. |
| Interface | Primarily English, with Hindi input, captions, examples and phrase choices. Full interface localization remains open. |

**Offline use.** After a successful first load, the [service worker](server/static/sw.js) caches the page, scripts, styles, illustrations and local Hindi dictionary. Try opening phrase cards after disconnecting. Rooms, sign-in, visits, the board and external videos need connectivity. After the service worker takes control, starting the camera online caches the public MediaPipe runtime and model on demand. Open each reader once while connected to prepare it. The offline check loads the real tracker in Chromium with a synthetic camera, disconnects the network and repeats capture after reload. Storage pressure, a model update or browser restrictions can require reconnecting. Video frames, signed drafts and API responses stay out of this cache. The extended ISLRTC index and remote speech services need network access.

## Architecture

One FastAPI application serves the web and mobile clients. The web app uses the same origin for pages and API requests. The Flutter client can work independently for local tasks and connect over HTTPS for group rooms. Only the API connects to the database.

```mermaid
flowchart TB
    Web["Browser · desktop or mobile"]
    Phone["Flutter · Android or iOS"]
    Local["Local processing · hand tracking, journal, phrase cards"]
    RTC["WebRTC peers · audio, video, chat"]
    External["Optional services · speech provider, ISLRTC index, YouTube"]
    API["FastAPI · JSON under /api"]
    DB[("PostgreSQL · durable records")]
    Cache[("Shared temporary state")]
    Web --> Local
    Web <--> RTC
    Web --> External
    Web -->|HTTPS| API
    Phone -->|Room requests| API
    Phone -->|Open web tools| Web
    API -->|SQLAlchemy| DB
    API --> Cache
    Cache --> Hosted["Hosted · PostgreSQL with expiry jobs"]
    Cache --> Self["Compose · Redis"]
```

| Environment | Web and API | Durable records | Temporary state |
| --- | --- | --- | --- |
| Public pilot | Vercel static files and Python function | Supabase PostgreSQL in Mumbai, private schema | PostgreSQL rows with expiry checks and scheduled cleanup |
| Self-hosted | Docker Compose and Uvicorn | PostgreSQL 16 in the `data` volume | Redis 7 with persistence disabled |
| Local demo | Single Uvicorn process | SQLite file | In-process FakeRedis |

The environments have independent accounts and content. Restarting the demo clears active rooms and sessions. Restarting Redis does the same in Compose. Several API instances can share the same database and temporary store. The single-process demo cannot share its in-memory state across workers.

### How a caption reaches another person

```mermaid
sequenceDiagram
    participant H as Host
    participant A as FastAPI
    participant S as Temporary store
    participant G as Guest
    H->>A: Create room
    A->>S: Save owner key with one-hour expiry
    A-->>H: Room code and separate owner key
    H-->>G: Share invitation link or QR
    G->>A: Send speaker name and final text
    A->>S: Append line and retain the latest 200
    H->>A: Poll for room lines
    A->>S: Check room and read history
    A-->>H: Speaker, text and timestamp
    H->>A: End room with owner key
    A->>S: Remove room and lines
```

The code travels in a URL fragment such as `#room=…`. The clients submit it in JSON and poll about every one to two seconds. The API receives finalized text. The browser generates highlights and exports. Calls use a separate signaling queue to negotiate WebRTC connections.

### How the camera readers work

**Sentence matching.** The [conversation reader](server/static/conversation.js) samples ten frames and runs MediaPipe pose and hand tracking locally. It measures positions relative to the shoulders, matches detected hands to wrists, estimates fingertip spread and compares the movement with [normalized references](server/static/sentences.json) using dynamic time warping. Low movement, missing landmarks and distant matches can produce no suggestion. Facial expressions and grammar are outside the model. [Model provenance and evaluation](SOURCES.md#isl-conversation-model).

**Fingerspelling**

1. [MediaPipe](server/prepare.py) runs in the browser and identifies landmarks on up to two hands. The [reader](server/static/translate.js) expresses each hand relative to its wrist and normalizes for size.
2. The reader checks mirrored orientations and hand order against [learned cluster centers](server/static/fingers.json). It rejects distant or ambiguous candidates.
3. Four consistent predictions produce a suggestion. The user confirms each character before it enters the message.
4. The [training script](tools/fingerspell.py) groups examples by label and hand count, withholds the last fifth in source order and trains K-means on the rest. Raw photographs are absent from the app.

| Result on held-out hand poses | Count | Share of all examples |
| --- | ---: | ---: |
| Correct suggestion | 3,835 | 79.5% |
| Incorrect suggestion | 320 | 6.6% |
| No suggestion | 670 | 13.9% |
| **Total** | **4,825** | **100%** |

This evaluates stored coordinates from one dataset. The split does not establish performance on new signers or live cameras. Lighting, framing, hand movement and regional variation matter. See [sources, consent limits and reproduction steps](SOURCES.md).

## Languages and libraries

| Layer | Language and tools | Responsibility |
| --- | --- | --- |
| Web UI | HTML, CSS, JavaScript, Canvas, Web Audio | Accessible controls, responsive layouts, captions, visualizations and local exercises |
| Browser capabilities | Web Speech, MediaDevices, WebRTC, WebAuthn, Web Crypto, Web Bluetooth, service workers | Speech, camera, calls, authentication, encrypted notes, compatible devices and offline assets |
| Camera and QR | MediaPipe Tasks Vision, WebAssembly, jsQR, Python qrcode | Hand tracking, invitation scanning and SVG generation |
| Mobile | Dart 3.9-compatible project, Flutter 3.35.7 in CI | Native views, offline phrases, speech services, HTTP rooms, QR invitations and phone actions |
| API | Python 3.12, FastAPI, Pydantic, Uvicorn | Validation, permissions, scheduling, sessions and signaling |
| Persistence | SQL, PostgreSQL, SQLAlchemy, psycopg, Redis, SQLite | Relational records, booking transactions, expiry, rate limits and demo storage |
| Model preparation | Python, NumPy, scikit-learn, MediaPipe, OpenCV and Node.js | Build the fingerspelling, isolated word and sentence models offline. Training packages are unnecessary for serving the app. |
| Delivery and tests | Docker Compose, Vercel, Supabase, GitHub Actions, pytest, Playwright, Flutter Test | Packaging, database setup, API integration, browser and widget tests |

Exact dependencies live in [server/requirements.txt](server/requirements.txt), [the hosted requirements](requirements.txt), [client/pubspec.yaml](client/pubspec.yaml) and [client/pubspec.lock](client/pubspec.lock).

## Repository map

| Path | Start here for |
| --- | --- |
| [client/lib/main.dart](client/lib/main.dart) · [client/test](client/test) | Active Flutter entry point and widget tests. Run Flutter commands inside `client/`. The older root Flutter prototype is retained for reference. |
| [server/main.py](server/main.py) · [server/pgcache.py](server/pgcache.py) | API routes, authentication, SQLAlchemy models and shared PostgreSQL temporary storage |
| [server/demo.py](server/demo.py) · [server/prepare.py](server/prepare.py) | Isolated demo and pinned browser asset downloads |
| [index.html](server/static/index.html) · [style.css](server/static/style.css) · [app.js](server/static/app.js) | Web page, styles, rooms, accounts, alerts, schedule and community |
| [live.js](server/static/live.js) · [sequence.js](server/static/sequence.js) | On-device rolling sign windows, dictionary playback, video call controls, movement splitting and correction |
| [conversation.js](server/static/conversation.js) · [sentence trainer](tools/train_sentences.cjs) | Whole-sentence motion comparison, editable turns, local examples and folder-based evaluation |
| [translate.js](server/static/translate.js) · [signs.js](server/static/signs.js) | Camera spelling, speech output, dictionary search and video selection |
| [camera.js](server/static/camera.js) · [motion.js](server/static/motion.js) | QR recognition, gesture shortcuts and personal motion templates |
| [visit.js](server/static/visit.js) · [wellness.js](server/static/wellness.js) · [practice.js](server/static/practice.js) | Calls, appointments, device support, journal, hearing exercises, lessons and games |
| [api/index.py](api/index.py) · [vercel.json](vercel.json) | Serverless entry point, routing, headers and static build |
| [compose.yaml](compose.yaml) · [server/Dockerfile](server/Dockerfile) · [ops](ops) | Self-hosting, SQL migrations, recovery and latency reporting |
| [server/test_api.py](server/test_api.py) · [tools](tools) · [CI workflow](.github/workflows/access.yml) | API tests, browser suites, source preparation and automated checks |
| [FEATURES.md](FEATURES.md) · [SOURCES.md](SOURCES.md) · [PILOT.md](PILOT.md) | Evidence by feature, permissions, pilot assumptions and evaluation goals |

## Data and retention

| Record | Where it lives | Contents and lifecycle |
| --- | --- | --- |
| `users` | Application database | Email, Argon2id password hash, role and optional hashed Google subject. Operator-managed removal. |
| `recovery_codes` | Application database | One SHA-256 digest per password account that opted in. Never exported in hosted snapshots. |
| `passkeys` | Application database | Credential identifier, owner, public key and counter. Users can revoke all enrolled passkeys. Biometrics stay with the authenticator. |
| `slots` and `visits` | Application database | Provider, service, time, patient, participant assignment and signaling key. Cancellation clears the patient and deletes the visit. Past appointments can remain. |
| `booking_requests` | Application database | Request digest, slot, action and time. Hosted cleanup runs hourly for entries older than a day. Other modes prune periodically during booking requests. |
| `posts` | Application database | Author, type, text and time. The author or an admin can remove a post. |
| Sessions and challenges | Temporary store | Hashed session token mapped to account for up to 24 hours or logout. Passkey challenges are single-use and expire after two minutes. |
| Rooms and calls | Temporary store | Room messages, owner keys and call invitations expire within one hour. Participant presence lasts 15 seconds between refreshes. Signaling queues hold up to 100 messages for 20 seconds. |
| Journal | Browser local storage | AES-256-GCM encrypted notes. A separate passphrase of at least 12 characters derives the key with PBKDF2. Losing it or clearing site data can make notes unrecoverable. |
| `circles`, `circle_members`, `circle_messages` | Application database | Group owners, invitations, membership and chat history included in private snapshots. |
| `broadcasts`, `audience` | Application database | Short-lived WebRTC signalling only. No media recording. Excluded from snapshots. |
| `push_keys`, `push_devices` | Restricted application tables | VAPID signing key and browser endpoints. Excluded from snapshots. Re-enable after a full restore. |
| `social_reads` | Application database | Last incoming message opened for each reader and sender. Private to the reader and included in snapshots. |
| `profiles`, `social_items`, `social_edges` | Application database | Social membership, posts, media, messages and interactions. Daily snapshots retain up to seven days of records and exclude stories. |
| `progress` | Application database | Private account history, practice scores, goals, lessons and ISL quiz state. Optimistic revision checks protect concurrent edits. |
| Other device data | Browser storage or Flutter preferences | Contrast, guest progress, optional saved location and mobile preferences such as trusted contact and server address. These are separate from the encrypted journal. |
| Exports and media | User device | Downloaded TXT, SRT and appointment files remain until deleted. Personal sign examples clear on close. Any saved .myear file remains on your device. Call media is not saved by the API. |

Daily hosted recovery snapshots can retain older database records for up to seven days. Temporary state and local journal data are excluded. The snapshots share the database's failure risk. See [recovery procedures](ops/README.md).

### Permissions and external services

| Permission | Used for | If unavailable |
| --- | --- | --- |
| Microphone or shared tab audio | Speech input, volume monitoring, calls and practice | Type captions or show phrase cards |
| Camera | QR scanning, hand tracking and video calls | Paste an invitation or type a reply |
| Location | Optional SOS location or hearing aid bookmark | Enter a meeting point manually in the message |
| Bluetooth | Read a selected device's battery | Check the manufacturer's app |
| Motion, vibration and notifications | Optional foreground cues | Use the on-screen controls and independent safety equipment |

Speech services may send audio to a platform provider. Loading the extended index contacts GitHub. Playing an ISL video contacts YouTube. Opening a saved map location sends the coordinates to the map service. Ask participants before capturing, captioning or sharing a conversation.

## Sign-in options

**Sign in** supports email and password, plus enrolled passkeys on supported browsers. Create a free account with at least ten password characters. Enter submits the password login. Sign out removes the session on the server. Authentication cookies are HttpOnly, SameSite Lax and Secure in hosted mode, with a 24-hour lifetime.

**Forgotten passwords.** While you still know your password, choose **Account → Create recovery code**. Verify the current password and save the code in a private password manager. A new code cancels the old one. The server keeps only the digest. A code expires in one year or after one successful use. On the sign-in screen choose **Use recovery code**, enter the email, saved code and a new password. Sign in again and generate a replacement code. Reset keeps progress and the Google link, ends previous sessions and revokes all enrolled passkeys. This does not recover a lost health journal passphrase. No support agent can retrieve your code. There is no email reset link.

**Google sign-in** requires a Web OAuth client registered to the exact site origin. Check the `googleEnabled` flag in /api/config. When configured, choose **Continue with Google** and select an account in Google's own chooser. The first login creates a member account. If you have a password account, sign in normally first and choose **Account → Link Google account** using the same verified email. MY-EAR never combines accounts solely by email. The provider SDK loads only on a separate page.

[Google deployment and verification](ops/README.md#google-sign-in) covers the database migration, Google configuration and rollout checks. The [API tests](server/test_api.py) verify signed fixtures with an ephemeral test key. The [browser tests](tools/account.cjs) exercise the email flow and simulate the Google button. Only an actual provider login establishes that a deployed origin is authorized.

## Security and permissions

| Role | Access |
| --- | --- |
| Visitor | Public tools, caption rooms with an invitation and personal calls with a valid key |
| Member | Own account and passkeys, scheduling, own bookings, community reading and posting |
| Staff | Member access plus opening slots, managing their own appointments, publishing jobs and joining assigned visits |
| Admin | Staff access plus aggregate counts and moderation of other users' posts |

- Registration creates members. Verify identity and account control outside the app before granting staff privileges. Password registration does not verify email ownership. Password recovery requires a previously saved code.
- The API uses a `myear` cookie with `HttpOnly`, `SameSite=Lax` and `Secure` outside local demo mode. Logout invalidates the server-side session. POST requests check browser origin and cross-site metadata when supplied.
- The hosted database uses a private schema, row-level security and restricted grants. FastAPI checks each user's role and record access. Only the server needs database credentials.
- SQLAlchemy uses bound values. A conditional database update protects against competing bookings. Repeated requests with the same idempotency key can safely return the earlier result.
- Selected endpoints have per-IP limits. Storage failures trigger a three-second pause on the affected API instance. The normal API client has a 20-second timeout. Request logs use route templates, status, elapsed time and a request ID.
- Never commit passwords, full database URLs, API tokens, user records, backup passphrases or personal recordings. Keep secrets in the hosting provider's secret settings or a protected, ignored local `.env` file. Treat room and call invitations as private.

## Local demo

Use Git, Python 3.12 with `venv` and pip, and a current browser. The following examples use Bash. Start in a new checkout. Run later commands from the repository root unless a section changes directories.

```bash
git clone https://github.com/DomanicBlaze040604/MY-EAR.git
cd MY-EAR
python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r server/requirements.txt pytest
python server/prepare.py
python -m uvicorn --app-dir server demo:app --host 127.0.0.1 --port 3000
```

Open [localhost:3000](http://localhost:3000/). The preparation step downloads checksum-verified MediaPipe, WebAssembly, model and jsQR assets. It needs internet access. The demo creates `demo.db` in the working directory and uses a single process. Keep it bound to localhost.

### Try a three-person appointment

Use three separate browser profiles. Tabs in the same profile normally share a session cookie. The demo credentials below are public fixtures for `demo:app` only. Never reuse these passwords anywhere else.

| Profile | Local login | Steps |
| --- | --- | --- |
| Member | Create a fictional member account with a password of 10–128 characters | Open the schedule, book **Audiology + ISL** and optionally download the appointment. |
| Clinic | `clinic@example.org` with `TryMYEAR2026!` | Open the booked slot and assign the interpreter email below. |
| Interpreter | `interpreter@example.org` with `TryMYEAR2026!` | Open the assigned appointment and select **Join visit**. |

Refresh the schedule in each profile and join from the booking. Camera and microphone access are real, even with fictional accounts. Try chat, captions and mute. Leave the visit and cancel the future booking as the member. Use **Ctrl+C** in the terminal to stop the server.

## Docker Compose

Use this mode to test PostgreSQL and Redis together. Install Docker with Compose v2 and OpenSSL. On first setup, use the following in Bash to create a private `.env` without replacing an existing file. Choose an operator email you control.

```bash
(
  set -euC
  umask 077
  read -r -p 'Operator email: ' operator_email
  test -n "$operator_email"
  printf 'DB_PASSWORD=%s\nADMIN_EMAIL=%s\nADMIN_PASSWORD=%s\n' \
    "$(openssl rand -hex 24)" "$operator_email" "$(openssl rand -hex 24)" > .env
)
```

Store the generated credentials securely. Keep the same database password for the existing volume. The initial admin password creates the account on first startup. Editing it later does not rotate an existing account's password.

```bash
docker compose config --quiet
docker compose up --build -d
docker compose ps
curl -fsS http://localhost:8090/api/config
docker compose exec redis redis-cli ping
docker compose exec postgres psql -U postgres -d postgres -c 'SELECT count(*) FROM users;'
```

Open [localhost:8090](http://localhost:8090/). Expect `"demo":false` and a Redis `PONG`. The SQL example assumes the default database name. Sign in as the operator to publish a slot. Try booking it from a separate member profile. For remote access, configure HTTPS, a trusted reverse proxy and `PUBLIC_URL`. Keep database and Redis ports private.

Use `docker compose stop` to stop and `docker compose up -d` to resume. Preserve the PostgreSQL volume. A fresh local deployment creates missing tables at startup. Existing tables need explicit migrations when their structure changes.

## Wear OS

The [standalone watch app](client/android/wear/) uses Java 11 and Android APIs on Wear OS watches with Android API 28 or newer. It runs without a network, phone, account or subscription. After setting up Flutter and running a phone build, use these commands from the repository root.

```bash
cd client/android
./gradlew :wear:testDebugUnitTest :wear:assembleDebug
adb install -r ../build/wear/outputs/apk/debug/wear-debug.apk
```

1. Choose **Start sound alerts**, grant microphone access and tap Start again. The watch computes relative sound level from mono 16 kHz samples. Two loud windows trigger vibration with a five-second cooldown. Tap the limit to cycle between −25, −15 and −35 dBFS. This measures the audio signal relative to digital full scale. Microphone gain affects it.
2. **Start impact check** watches for low acceleration followed by an impact and stillness. A matching event stops that check, vibrates and asks whether you are OK. Tap the message to dismiss it. This experimental heuristic can miss falls and trigger on ordinary arm movements. It never sends an SOS. Do not rely on it for emergency protection.
3. Leaving the activity stops both checks. Monitoring keeps the screen awake and consumes extra battery. No audio or motion history is saved.

The watch tests use generated inputs for threshold, cooldown and motion sequence checks. Real watch fit, sensitivity, haptics, battery use and accessibility still require device testing.

## Flutter

Use Flutter **3.35.7**, an Android SDK with Java 17 or macOS with Xcode for iOS, and a connected device or emulator. The active Flutter project is [client/](client/).

```bash
cd client
flutter doctor
flutter pub get
flutter analyze
flutter test
flutter run
```

The standalone client supports local speech input, spoken replies, offline phrase cards, trusted contact preferences, SMS drafting and opening the emergency dialler. Speech processing can still require internet access.

For shared rooms, choose **Connect to server**, enter `https://my-ear-access.vercel.app` and save. A trusted self-hosted HTTPS origin also works. Omit the trailing slash. A phone's `localhost` refers to the phone itself. **Show as signs** beside **Speak** opens the typed reply in the configured in-app dictionary without putting the text in the URL. **Indian Sign Language → ISL course** and **Video dictionary** use an Android WebView or iOS WKWebView. They default to the live MY-EAR site even without a room. A configured server replaces that origin. The player blocks new windows and outside top-level navigation. The native Back or Done control closes it. Quiz progress stays in the embedded browser, separate from other browsers. Playback needs a connection and a publisher that permits embedding. On Android, **Pair a device** opens Bluetooth and **Hearing settings** opens Accessibility. Available controls depend on the phone. **Visits**, **Speech games**, **My progress**, **Video subtitles** and **Daily care** open web features.

To set a default server at build time or create a debug APK, run inside `client/`.

```bash
flutter run --dart-define=MYEAR_URL=https://my-ear-access.vercel.app
flutter build apk --debug
```

A debug APK is for testing. Store signing, distribution and real-device checks remain separate. See [mobile instructions](client/README.md).

## API reference

Routes are relative to the app origin. Use JSON request bodies and same-origin cookies. The [FastAPI source](server/main.py) defines the contract. Interactive OpenAPI pages are disabled. Slot times are Unix seconds. The web UI displays local time.

<details>
<summary><strong>All endpoints, request fields and access rules</strong></summary>

| Method and path | Purpose and access |
| --- | --- |
| `GET /api/config` | Returns `demo`, `signedIn` and optional `demoHelp`. A signed-out request alone does not prove database connectivity. |
| `GET /api/ready` | Verifies database schema access and the shared session store with no personal data in the response. |
| `POST /api/recovery/issue`, `POST /api/recovery/reset` | Generate a private one-use code or redeem it with an email and new password. |
| `GET/POST /api/social/groups`, `GET/POST /api/social/groups/{gid}` | List, invite, join, leave, read, send, remove members or delete a group. |
| `GET/POST /api/social/live`, `POST /api/social/live/{sid}` | List followed hosts, start, watch, signal, refresh, leave and end. |
| `POST /api/social/push/key`, `POST /api/social/push` | Get the public VAPID key and register or remove this device endpoint. |
| `POST /api/social/read/{message}`, `POST /api/social/messages/search` | Advance a private incoming message marker or search one conversation. The UI sends private searches in the request body. |
| `GET /api/social/inbox`, `POST /api/social/edit` | Page through recent conversations or edit your own post or clip caption. |
| `POST /api/auth/{action}` | `register` or `login` with `email` and `password`. Sets the session cookie. |
| `POST /api/google/start` | Issue a five-minute challenge for login or authenticated linking. |
| `POST /api/google/verify` | Consume the challenge and validate a signed Google ID token before issuing a session. |
| `GET /api/social/me`, `POST /api/social/profile` | Load membership or set the handle, bio and privacy. |
| `GET /api/social/people`, `GET /api/social/activity` | Search and page through relationships, or read recent notifications. |
| `POST /api/social/publish`, `GET /api/social/feed` | Create an item or read an authorized page of posts, conversations, comments or reports. |
| `GET /api/social/media/{item_id}`, `POST /api/social/action` | Read authorized media, follow, react, block, report or moderate. |
| `GET /api/progress` | Current account’s learning record, revision and update time. |
| `POST /api/progress` | Save validated results for the current owner and revision. Stale writes return 409. |
| `GET /api/me` | Current email, admin, staff and Google link flags. |
| `POST /api/logout` | Removes the server session and browser cookie. |
| `POST /api/passkeys/enroll` | Signed-in member requests registration options and a challenge ticket. Shared demo staff cannot enroll. |
| `POST /api/passkeys/save` | Verify the registration `ticket` and WebAuthn `credential`. |
| `POST /api/passkeys/start` | Request authentication options and a login ticket. |
| `POST /api/passkeys/verify` | Verify the login ticket and credential, then issue a session. |
| `POST /api/passkeys/remove` | Revoke all stored passkeys for the signed-in account. |
| `POST /api/rooms` | Create random `room` and `owner` keys. Share only the room invitation. |
| `POST /api/qr` | Send `room` to receive a QR image in SVG format. |
| `POST /api/say` | Send `room`, `speaker` (1–32 characters) and `text` (1–500 characters). |
| `POST /api/read` | Send `room` for an array of lines containing speaker, text and time. |
| `POST /api/end` | Send `room` and the private `X-Owner` header to end the room. |
| `POST /api/calls` | Create separate host and guest keys for a personal call. |
| `POST /api/calls/end` | Invalidate both keys using the host's `X-Call` header. |
| `GET /api/slots` | Signed-in schedule filtered by availability and participant. Up to 20 slots ordered by start and ID. Pass the response header `X-Next-Cursor` as `?after=` for the next page. The slot owner can see the booked member's email. |
| `POST /api/slots` | Staff submit `provider`, `service` and `start` for a future opening within one year. |
| `POST /api/slots/{sid}/{action}` | `book` or `cancel` a future slot. A slot owner cannot book their own opening. |
| `POST /api/visits/{sid}/interpreter` | Provider assigns a separate staff member by email or sends a null email to remove the assignment. |
| `POST /api/visits/{sid}/join` | Acknowledge interpreter presence with a Boolean `interpreter` value. Returns peer ID, role and ICE configuration. |
| `POST /api/visits/{sid}/signal` | Route an offer, answer or ICE candidate with `peer`, `target`, `event` and serialized `data`. |
| `POST /api/visits/{sid}/poll` | Refresh presence, receive peers and queued signals or leave using `peer` and `leave`. |
| `GET /api/posts` | Signed-in users receive up to 20 posts, newest first. Pass `?before=` with the last post ID for the next page. |
| `POST /api/posts` | Submit `kind` as `Community` or `Job` and up to 500 characters of `text`. Publishing a job requires staff access. |
| `POST /api/posts/{pid}/remove` | Author or admin removes a post. |
| `GET /api/metrics` | Admin-only counts of accounts and slots with a patient assigned. |

Personal calls use `sid=0` and the caller's `X-Call` key for join, signal and poll. A personal call key grants no access to scheduled visits. Scheduled visits require the correct account, booking and time window.

For booking and cancellation, use an `Idempotency-Key` of 16–80 letters, digits, underscores or hyphens. Reuse the same key only when retrying the same action on the same slot. Generate a fresh key for a new operation.

Per-IP limits per minute are 12 password operations, 20 passkey login starts, 15 room creations, 30 QR requests, 120 caption submissions, 8 personal call creations and 8 post submissions. Shared networks can hit these limits collectively.

</details>

### Try the room API locally

Keep the demo running and run this example in another terminal with the Python environment activated. It sends fictional text, checks what came back and closes the room without printing invitation keys.

```python
import httpx

with httpx.Client(base_url="http://localhost:3000/api/", timeout=15) as api:
    keys = api.post("rooms").raise_for_status().json()
    room = {"room": keys["room"]}
    try:
        line = {**room, "speaker": "Asha", "text": "नमस्ते"}
        api.post("say", json=line).raise_for_status()
        lines = api.post("read", json=room).raise_for_status().json()
        assert lines[-1]["text"] == "नमस्ते"
        print(lines[-1]["speaker"], lines[-1]["text"])
    finally:
        api.post("end", json=room, headers={"X-Owner": keys["owner"]}).raise_for_status()
    assert api.post("read", json=room).status_code == 410
```

## Verification

From the repository root with the Python environment activated, run the API and source adapter checks.

```bash
python -m pytest -q server tools ops
node tools/signs.cjs
```

For browser checks, first start a fresh [local demo](#local-demo) on port 3000. In another terminal, use Node.js and npm. Linux CI also installs browser system dependencies with `--with-deps`.

```bash
npm install --no-save --package-lock=false playwright@1.56.1
npx playwright install chromium
export CHROME="$(node -p 'require("playwright").chromium.executablePath()')"
export BASE=http://localhost:3000/
for suite in translate browser visit family daily device
do
  node "tools/$suite.cjs" || break
done
```

| Evidence | Scope |
| --- | --- |
| [Account browser tests](tools/account.cjs) and [inbox](tools/inbox.cjs) | Recovery, independent-browser sync and conflict recovery, interrupted saves, albums, caption edits and mutual invitations |
| [Social browser tests](tools/social-plus.cjs) | Group history, stable reactions, inline comments, unread messages, sharing, search, simulated speech and sign playback, stories, edited photos, ranking, audio export, autoplay and live captions |
| [API tests](server/test_api.py) | Room expiry, booking contention and replay, roles, sessions, visit access, call separation and signaling |
| [Offline camera](tools/offline-reader.cjs) | Home Screen metadata, real MediaPipe startup, synthetic camera, asset cache checks and disconnected reload |
| [Live exchange](tools/live.cjs) · [combined signs](tools/sequence.cjs) | Synthetic hand tracking and speech, two browser peers, message delivery, muted autoplay selection, protected personal sign files and camera cleanup |
| [ISL conversation](tools/conversation.cjs) and [offline reader](tools/offline-reader.cjs) | English and Hindi turns, speech and video fixtures, real tracker startup, blank capture, local examples with optional fixture, camera release and offline restart |
| [Isolated ISL words](tools/words.cjs) | Model vocabulary, topics, capture, no-hand rejection, draft review and dictionary download. Optional held-out clips exercise predictions and Hindi output. |
| [Translation](tools/translate.cjs) and [motion](tools/signs.cjs) | Character suggestions, simulated dictation and voice requests, video selection, course progress, continuous matching and hand animation using synthetic landmarks |
| [Browser flows](tools/browser.cjs) | Two viewport sizes, QR, captions, glossary corrections, classroom mode, exports, postings, booking and offline reload |
| [Visits](tools/visit.cjs) and [personal calls](tools/family.cjs) | Two- and three-party WebRTC with synthetic media, text, captions and disconnection |
| [Daily tools](tools/daily.cjs) and [device tests](tools/device.cjs) | Journal, lessons, voice practice, virtual passkeys, simulated location, Bluetooth, vibration and impact |
| [BHASHINI adapter](tools/test_bhashini.py) | Mocked request and response only. No live provider authorization is implied. |
| [Flutter tests](client/test) | Offline Hindi replies, rejection of plaintext server addresses and routing to the in-app video player |

[GitHub Actions](.github/workflows/access.yml) runs on pushes and pull requests. It tests the local demo, an isolated PostgreSQL and Redis setup, browser workflows, Flutter analysis, widget tests and an Android debug build. The separate [iPhone workflow](.github/workflows/ios.yml) builds a simulator app, checks launch and tests the native lesson player’s navigation rules. See [simulator instructions](client/README.md#iphone-simulator). The phone and watch artifacts are named `my-ear-debug` and `my-ear-wear-debug`. PostgreSQL-only temporary storage was also tested separately. Browser fixtures cannot establish real-world accuracy, hardware compatibility, video availability or clinical safety.

**Keep demo and integration tests away from the public service.** They create accounts and modify records. For a limited deployed-site check, follow the `LIVE=1` instructions for the designated suites in [operations](ops/README.md).

## Deployment and recovery

The public web app was deployed to **Vercel Hobby** with a **Supabase Free** PostgreSQL project in Mumbai. These hosting plans have usage limits. GitHub's `main` branch is the source of record. The current Vercel project uses manual uploads, so pushing to GitHub does not automatically change the running application.

### Configuration reference

| Setting | Where it belongs | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | API secret | SQLAlchemy PostgreSQL connection using `postgresql+psycopg`. Use the restricted runtime login with TLS and the project's transaction pooler for the hosted service. |
| `REDIS_URL` | Redis-backed API only | Shared sessions, room lines, short queues and rate limits. Compose supplies it internally. |
| `DB_PASSWORD`, `PGDATABASE` | Compose environment | PostgreSQL password and optional database name, defaulting to `postgres`. |
| `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Initial self-hosted bootstrap | Optional operator account. Use a random password of at least 12 characters. Hosted startup skips bootstrap. |
| `GOOGLE_CLIENT_ID` | API | Public Google Web client ID. Omit to disable Google sign-in. |
| `PUBLIC_URL` | API | Canonical public origin with a trailing slash for QR links, origin checks and passkeys. Use HTTPS beyond localhost. |
| `VERCEL`, `VERCEL_PROJECT_PRODUCTION_URL` | Vercel platform | Select hosted behavior and derive the default public origin. |
| `DEMO`, `DEMO_DB` | Local demo only | `demo:app` sets the demo flag. An optional SQLite URL selects a separate demo file. Never publish demo credentials as live users. |
| `PG_STATE` | Isolated PostgreSQL integration testing | Set to `1` to use the private schema and PostgreSQL temporary store without Vercel. Use an isolated database with setup privileges. |
| `WEBRTC_ICE_SERVERS`, `CALL_ICE_SERVERS` | API | JSON arrays for clinical and personal WebRTC connections respectively. The supplied Compose configuration passes the clinical setting. Avoid permanent relay credentials in client-visible configuration. |
| `MYEAR_URL` | Flutter build | Optional HTTPS origin without a trailing slash. The user can also select a server at runtime. |
| `BACKUP_KEY_FILE`, `BACKUP_DIR` | Self-hosted backup process | Protected passphrase file outside the repo and optional encrypted archive destination. |
| `P95_MS` | Log analysis | Per-route latency threshold in milliseconds. Default 1,000. |

### Publish a fresh installation

1. Provision an isolated PostgreSQL project. As the database owner apply [schema and grants](ops/supabase.sql), [account recovery](ops/account_recovery.sql), [temporary state expiry](ops/expire.sql), [booking keys](ops/booking.sql), [progress](ops/progress.sql), [social](ops/social.sql), [groups, broadcasts and push](ops/social_plus.sql), [private unread markers](ops/social_reads.sql), [booking key expiry](ops/request_expiry.sql) and [daily snapshots](ops/recovery.sql) in that order. These are initial migrations. Check migration history before applying anything to an existing database.
2. Enable the restricted runtime login with a fresh secret via a secure admin session. Keep the private schemas outside the public Data API. Store the pooler connection string in Vercel's sensitive production settings. Use transaction pooling on port 6543 with TLS.
3. Follow the deployment file list in [operations](ops/README.md). [Vercel configuration](vercel.json) builds the static directory, requests the Mumbai region, routes `/api/*` to the Python function and sets a 30-second function limit. Keep local databases, private environment files and archives out of uploads.
4. Check [the configuration endpoint](https://my-ear-access.vercel.app/api/config) on the public pilot or its equivalent on your host. Verify demo mode is off. Create and close a temporary room to check database writes. Confirm anonymous requests to member endpoints are rejected.
5. Test the final HTTPS origin for QR links, passkeys, permissions and calls. To roll back, promote a known-good deployment, check schema compatibility and repeat the smoke checks. Application rollback does not reverse database changes.

### Backups and observability

- **Hosted database.** Scheduled jobs remove expired temporary rows every minute, prune older booking keys hourly and run an owner-only snapshot at 20:30 UTC daily. Check job outcomes in `cron.job_run_details`. The seven-day snapshots help recover accidental changes. The optional [encrypted export and restore tools](ops/README.md#encrypted-hosted-exports) include fictional-data tests. External delivery and a recovery drill with production records remain unconfigured.
- **Self-hosted database.** After configuring `BACKUP_KEY_FILE`, run `ops/database backup` and save the returned path. Run `ops/database restore PATH_TO_ARCHIVE` with a trusted archive to restore into a new database. The script checks row counts and leaves the active database unchanged. A local encrypted backup and isolated restore was exercised. See [the runbook](ops/README.md) before switching databases.
- **Monitoring.** The [public monitor](.github/workflows/monitor.yml) checks the homepage, production configuration and anonymous account response every six hours. Its p95 covers only the configuration probe. OpenTelemetry server spans emit a limited JSON field set for each API route. See [operations](ops/README.md) for release checks and rollback.
- **Latency.** Run `docker compose logs --no-log-prefix api | python3 ops/p95.py` to summarize JSON request logs. Exit 1 indicates a route above the configured threshold, and exit 2 indicates no samples. This measures API handling time, which excludes speech recognition and most network delay.
- **Performance.** The app uses WebP illustrations with dimensions, lazy loading for the clinic image, on-demand camera assets, debounced sign lookup, loading states, paginated community posts and joined schedule queries. The board shows a pending post while saving. The live CDN served Brotli for HTML, scripts and styles. Browser tests measure initial layout shifts. Database capacity and real-user tail latency still need representative traffic.

## Troubleshooting

| Symptom | Check first |
| --- | --- |
| No microphone or camera prompt | Use HTTPS or localhost. Review site permissions, close competing camera apps and retry. Typing still works without a microphone. |
| Camera opens but a letter cannot be added | Wait for the model download. Hold hands steady in good light. Try a different distance or edit the text directly. |
| QR scanner or hand tracker cannot load | Run `python server/prepare.py` locally. For deployments inspect build logs and verify the generated `/vendor/dist/` assets are served. |
| Hindi text sounds wrong | Check the device's Hindi voice pack. Convert Roman spellings to Devanagari first and review the result. |
| Missing signs or stalled video | Load the full index, try an individual sign variant and check GitHub and YouTube access. Missing terms are skipped. |
| A room returns `410` | The host ended it or its hour elapsed. Create a new room and share a new link. |
| Sign-in fails with `401` or `403` | Check session expiry, permissions, HTTPS, browser cookies and the configured public origin. Local demo accounts do not exist on the hosted service. |
| `409`, `413`, `422` or `429` | Refresh conflicting bookings or calls, reduce payload size, correct invalid fields or wait for the next rate-limit window respectively. |
| `503` from the API | Wait briefly, check the request ID and storage logs, then confirm pooler credentials, database grants or Redis reachability for the selected mode. |
| Video remains on “Connecting” | Verify who joined, allow camera and mic, and try a network that permits peer connections. Restricted networks may need a managed TURN relay. |
| No appointments appear | Confirm staff published a future opening in the same environment. The live site has no fictional schedule. |
| Changes appear on GitHub but not on the site | Check the latest production deployment. After publishing, reload online and let the service worker update. Clearing site data can erase journal entries and settings. |

## Remaining work

The [full checklist](FEATURES.md) distinguishes software tests from device, provider and clinical validation. These gaps matter when deciding whether to use MY-EAR in a real setting.

| Area | What remains |
| --- | --- |
| Language and signs | Open-ended continuous ISL beyond the 45 supported sentences, grammatical translation, a signing avatar, independent signer evaluation, measured Hinglish recognition, automatic speaker identification and consent-based voice cloning |
| Calls and meetings | Managed relay coverage, carrier phone captions, native meeting integrations, a meeting bot, speaker separation from a mixed microphone and shared family accounts |
| Care and hardware | Verified clinician and interpreter networks, staffed relay coverage, calibrated hearing assessment, manufacturer-approved remote tuning, active hearing aid location, Auracast and Apple Watch support |
| Safety | Validated sound classification, background monitoring, reliable fall detection and emergency service integrations |
| Community and clinics | Identity checks, moderation staffing and abuse response, clinic tenant isolation, job placement and insurance claims assistance |
| Operations and release | Email verification, independent hosted backups, disaster recovery exercises, load and failover tests, on-call escalation, privacy review, accessibility evaluation with users, real-device testing and store distribution |

The project remains free. Payments and subscriptions are intentionally outside the product scope. [Pilot goals](PILOT.md) describe what to measure before claiming adoption or clinical benefits.

## Logo and mascot

The [web mark](server/static/my-ear.svg) combines a cobalt speech bubble, a white ear and mint sound bars. Use this SVG for the web and the [transparent master PNG](client/assets/my-ear.png) in Flutter. Preserve its square proportions. The Android phone and Wear OS packages use matching vector drawables. The smiling gold ear named Mitra is the interactive help guide, separate from the app icon.

## Sources and contributions

- [SOURCES.md](SOURCES.md) records licenses, credits, data provenance and reproduction instructions for AI4Bharat Aksharantar, MediaPipe, jsQR, the fingerspelling coordinates, INCLUDE hand motion data, ISL-CSLTR sentence frames and ISLRTC resources. Third-party notices are in [server/static/vendor](server/static/vendor).
- iSign and other gated data require authorization. The BHASHINI adapter is a mocked experiment in the test suite. Free access to MY-EAR does not grant rights to train on or redistribute third-party content.
- For a bug report, include the affected feature, device, browser version, language, steps to reproduce, expected result and actual result. Use synthetic examples. Remove credentials, room links, recordings, medical details and personal information before sharing logs or screenshots.
- For changes, test the affected flows, update [the feature checklist](FEATURES.md) and record any new data source or permission. When cached web assets change, review the version and asset list in [sw.js](server/static/sw.js). Check the deployment separately after a release.
