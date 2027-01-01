# Source and consent record

## Included

* **Visual identity.** The transparent ear and speech-bubble master was generated for MY-EAR. The web SVG and Android drawables are vector interpretations of it. Mitra's waving ear is drawn directly in the page and in Flutter.

* **Hindi input.** [AI4Bharat Aksharantar](https://huggingface.co/datasets/ai4bharat/Aksharantar), revision e418c1fc928d9f5393af33268472cf20c1891be8. Credit Yash Madhani, Sushane Parthan, Priyanka Bedekar, Ruchi Khapra, Anoop Kunchukuttan, Pratyush Kumar and Mitesh Shantadevi Khapra, *Aksharantar, Towards Building Open Transliteration Tools for the Next Billion Users*. The card specifies CC BY for manually collected pairs. Preserve this credit and the [CC BY 4.0 link](https://creativecommons.org/licenses/by/4.0/). Run `python tools/hindi.py hin.zip` against the original Hindi archive to reproduce the lookup. We select only AK-Freq training rows, restrict scripts and word length, lowercase keys, deduplicate and add 37 everyday spellings. The result contains 9,074 entries. This lookup cannot translate sentences or recognize speech.
* **Gestures.** [Google MediaPipe](https://github.com/google-ai-edge/mediapipe), Tasks Vision 0.10.21 and the [Gesture Recognizer model card](https://huggingface.co/litert-community/MediaPipe-GestureRecognizer), Apache 2.0. The model hash matches the card. Our English shortcut meanings are application choices. These poses do not represent an ISL vocabulary. No camera frames are submitted to the app server.
* **QR.** [cozmo/jsQR](https://github.com/cozmo/jsQR) 1.4.0, Apache 2.0, for scanning. Python qrcode and Flutter qr_flutter generate invitations. Runtime files downloaded by server/prepare.py are unmodified. License copies live under server/static/vendor.
* **Learning.** [ISLRTC](https://islrtc.nic.in/) lists the video dictionary, online basic ISL course and NCERT books in ISL. The website links to the official channel and resource pages. No course or dictionary video has been copied or used for training.
* **Prior work.** Reviewed [MY-EAR-F](https://github.com/DomanicBlaze040604/MY-EAR-F/tree/3884075) and [my-ear-co](https://github.com/DomanicBlaze040604/my-ear-co/tree/3b4e3c4) for contrast, emergency, learning and social flows. Implemented fresh controls. The prior empty detector and simulated coordinates are excluded. Landing illustrations were generated for this project.

## External access

* [iSign](https://huggingface.co/datasets/Exploration-Lab/iSign) by Exploration Lab is gated and marked CC BY-NC-SA 4.0. No video, annotations or weights were retrieved. Free distribution alone does not establish a noncommercial purpose. Use an approved account for authorized research, review attribution, share-alike and participant permissions, and secure separate rights before commercial training or deployment.
* [BHASHINI](https://dibd-bhashini.gitbook.io/bhashini-apis) describes its standard API as proof-of-concept only. tools/bhashini.py is an isolated translation experiment using a fixed synthetic sentence. With an authorized profile set BHASHINI_USER, BHASHINI_KEY, BHASHINI_PIPELINE and BHASHINI_HOST (expected inference hostname only), then run `python tools/bhashini.py`. No credentials were supplied. Only the mocked exchange was tested. Obtain production approval before integration.
* [IndicVoices](https://huggingface.co/datasets/ai4bharat/IndicVoices) and [Kathbath](https://huggingface.co/datasets/ai4bharat/Kathbath) both present access gates. No recordings were copied. The current speech engine is the device or browser recognizer.

Obtain separate explicit consent for recording, sharing, training, redistribution and synthetic voice creation. Respect withdrawal and retention limits. Include Deaf ISL users and qualified interpreters in evaluation across regions. Test speakers and signers disjoint from training data. Report errors by language, dialect, device and environment. Never infer consent from participation in a caption room.

## Experimental camera spelling

[Indian Sign Language Detection using MediaPipe](https://github.com/NaynaChavda/Indian-Sign-Language-Detection-using-Mediapipe/tree/c28139e8ff3f69414f35d87ddad8e2f5722d5e6c) by Nayna Chavda includes numeric hand coordinates and labels. The repository carries the [MIT notice](server/static/vendor/ISL-LICENSE.txt). The coordinate file has no separate license in the repository. The linked source photographs were neither downloaded nor bundled. Original image provenance and participant consent remain unverified. Review downstream rights before broader use.

To reproduce the experimental model use Python with NumPy 2.3.5 and scikit-learn 1.8.0. Obtain the pinned repository's data.pickle locally and run `OMP_NUM_THREADS=1 OPENBLAS_NUM_THREADS=1 python3 tools/fingerspell.py PATH_TO_FILE /tmp/examples.json`. The script checks the SHA-256 and reads only numeric data and labels without executing the pickle. Keep the optional evaluation file outside the repository. Use `SIGN_EXAMPLES=/tmp/examples.json node tools/translate.cjs` for a cross-check of predictions in JavaScript.

The model uses wrist-relative coordinates, per-hand normalization and nearest cluster centers. Each letter or digit with sufficient samples is split by hand count and source order. The last fifth is withheld. Of 4,825 held-out poses, 3,835 were classified correctly, 320 incorrectly and 670 rejected. The split does not establish independence across signers. Repeated frames, moving signs, lighting, dialect, camera angle and individual differences can affect accuracy. The UI waits for four consistent predictions and asks users to accept each character.

The dictionary reads English and Hindi word indexes on request or when a term is missing from [ISLRTC's iOS app](https://github.com/ISLRTC/iOSApp/tree/8a20cf3b5f74af1d15be060697f444b54048e626/assets/data/words_json). The app uses a sandboxed embedded player on user action. The player cannot open popups or navigate the top page. Search terms include aliases. Playback order follows the input text. Missing signs are marked.

## Local transcription

The browser uses [Transformers.js 3.7.2](https://github.com/huggingface/transformers.js) and ONNX Runtime Web with [Xenova/whisper-tiny](https://huggingface.co/Xenova/whisper-tiny/tree/5332fcc35e32a33b86612b9a57a89be7906102b1), a quantized conversion of [OpenAI Whisper](https://github.com/openai/whisper). The model card and Transformers.js specify Apache 2.0. The build copies the Transformers.js license alongside the runtime. See the [Apache 2.0 text](server/static/vendor/jsQR-LICENSE.txt), [Whisper notice](server/static/vendor/Whisper-LICENSE.txt) and [ONNX Runtime notice](server/static/vendor/ORT-LICENSE.txt). The build downloads and hash-checks the runtime and static model assets in server/prepare.py. It never downloads a user's recording. Inference runs in a Web Worker with remote model access disabled. No personal voice training or cloning is involved.


## Isolated ISL word recognition

A. Sridhar, R. G. Ganesan, P. Kumar and M. Khapra, [INCLUDE, a large scale dataset for Indian Sign Language recognition](https://doi.org/10.1145/3394171.3413528), ACM Multimedia 2020. [AI4Bharat dataset card](https://huggingface.co/datasets/ai4bharat/INCLUDE). N. K. Bahia and R. Rani provide the [SRTH-INCLUDE keypoints and recording-run protocol](https://github.com/nimratbahia/SRTH-INCLUDE/tree/017025324888838bdd3c49f451c2c77d484a9c51). The authors release the keypoints and protocol under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). MY-EAR selects hand landmarks, derives temporal features and trains and quantizes a small classifier. The resulting [weights and vocabulary](server/static/words.json) are available under the same license. Hindi glosses were added for review. No source videos, face data, signer identifiers or raw examples are bundled with the model.

From that pinned repository obtain data/kp_cache.npz and protocols/include_protocols.csv. The trainer verifies both file hashes, disallows pickle and fits only the training partition. With Node 24, NumPy 2.3.5 and scikit-learn 1.8.0 run the following from the MY-EAR root with the files in a separate private working directory.

```sh
OPENBLAS_NUM_THREADS=1 OMP_NUM_THREADS=1 python3 tools/train_words.py /tmp/incl.npz /tmp/protocol.csv /tmp/islpoints.json
WORD_EXAMPLES=/tmp/islpoints.json node tools/words.cjs
```

The second command needs the demo server on port 3000 and Playwright Chromium. Keep the optional example export out of Git. [Training](tools/train_words.py) and [browser prediction](server/static/isl.js) share the same feature extractor. Five time windows and variation over time capture movement and hand shape. A 512-unit hidden layer produces 262 scores. The model ignores facial expression, body position and grammar.

The P-RUN partition separates recording runs. It does not hold out every signer. Of 2,832 training clips, 2,831 had sufficient landmarks. The 382 validation clips and 1,070 test clips are excluded from fitting. Different training settings were compared on these splits, so results are exploratory. On the test split, unconstrained ranking placed the target first 401 times and in the first three 581 times. With all topics selected the app requires a top score of 0.50 before proposing three choices. This left 827 suggestions, 353 correct first choices, 486 with a correct option and 243 rejections. If the correct topic is supplied in advance, the 0.10 topic threshold left 701 suggestions including 612 with a correct option. Scores are uncalibrated. The camera also requires six visible frames. These tests use stored landmarks, with no claim of safety, generalization to new signers or continuous translation.

## ISL conversation model

Elakkiya R, [ISL-CSLTR, Indian Sign Language Dataset for Continuous Sign Language Translation and Recognition](https://doi.org/10.17632/kcmpdxky7p.1), Mendeley Data v1, [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). The frame files used here are from [drblack00's Kaggle distribution](https://www.kaggle.com/datasets/drblack00/isl-csltr-indian-sign-language-dataset), v1, listed under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). The derived [motion reference bank](server/static/sentences.json) and [bilingual label adaptations](tools/isl_phrases.json) are released under **CC BY-SA 4.0**. Preserve this credit, link the license, identify modifications and share adaptations under the same terms. No endorsement is implied.

MY-EAR selected 45 labels and edited the English and Hindi wording for conversation. These glosses need review by fluent Deaf ISL users. The [extractor](tools/extract_sentences.py) samples up to ten ordered frames from each numbered recording folder under the selected labels in Frames_Sentence_Level, skipping folders with fewer than eight frames. The [browser and training code](server/static/conversation.js) use the same 10-step normalized paths. Each step stores signed 8-bit values for wrist and elbow offsets from the shoulders, hand orientation and five fingertip distances per hand. No photos, face coordinates, names, recording IDs or audio are included in the bank. The derived vectors still encode movement. Do not use them to identify people.

For reproduction, obtain the v1 ZIP under its stated terms and use a private working directory **outside this checkout** for the archive, empty tracks folder and optional test fixture. Use Node 24 and Python 3.12 with NumPy, MediaPipe 0.10.32 and opencv-python-headless 4.12.0.88. The normal web build obtains the pinned Google [Pose Landmarker Lite](https://ai.google.dev/edge/mediapipe/solutions/vision/pose_landmarker) and Gesture Recognizer models. Only the precomputed reference bank is needed at runtime in addition to those trackers.

```sh
python server/prepare.py
python tools/extract_sentences.py "$ARCHIVE" server/static/vendor/dist/pose.task server/static/vendor/dist/gesture.task "$PRIVATE/tracks"
node tools/train_sentences.cjs "$PRIVATE/tracks" server/static/sentences.json "$PRIVATE/example.json"
SENTENCE_EXAMPLE="$PRIVATE/example.json" node tools/conversation.cjs
```

The last command needs a running demo and Playwright Chromium. The optional fixture checks the browser pipeline against a known example in the final bank. It is separate from the recording-folder evaluation. The test without a fixture still covers model integrity, turn-taking, speech requests, embedded playback, blank input and cleanup.

The [evaluation](tools/train_sentences.cjs) leaves out each of the seven numbered folders across all labels in turn. It compares the query with other folders using constrained dynamic time warping. For each label it weights the three nearest distances by 60%, 25% and 15%, then offers up to three labels with distance at most 0.70. The topic-filtered evaluation assumes the correct topic is known. Results include rejected recordings in the denominator. These are development cross-validation results. Folder numbering does not establish signer independence, and there is no separate test of unlisted phrases, regional variants or live devices. All usable references are included in the final bank. Session-only user examples use a separate 0.42 distance cutoff.


Of 308 clips, 305 produced usable features. Across all topics, the evaluation showed suggestions for 302 clips, with 74 correct first choices and 135 correct within the first three. Restricting candidates to the known topic showed suggestions for 299, with 148 correct first choices and 225 correct within the first three. Three clips with insufficient motion or tracking are counted as no suggestion in both settings.

## Combining signs

The [segmenter](server/static/sequence.js) and [live reader](server/static/live.js) reuse the licensed INCLUDE word classifier and vocabulary credited above. No additional source examples are shipped. The segmenter considers hand position changes and periodic cut points, scoring variable-length windows with a duration penalty and choosing the best path by dynamic programming. The live view instead runs a rolling classification window. The two readers have different behavior.

Run `python tools/eval_sequence.py /private/kp_cache.npz /private/include_protocols.csv test` using the same pinned files as the word model. The evaluation shuffles the selected split with seed 42, concatenates disjoint triples of isolated clips resampled to 8–16 frames and drops any incomplete last group. Duration and cut penalties were selected on the separate validation split. An interval matches when its overlap divided by its union with the reference interval exceeds one half.

On 356 synthetic test sequences, the segmenter returned exactly three spans 255 times. It returned 983 spans overall. Of 1,068 reference signs, 906 had a matching span, 192 also ranked first and 328 appeared in the top three. Only 4 sequences had exactly three predictions with every first choice right. The benchmark has artificial boundaries, lacks natural transitions, and does not measure live signing. Never extrapolate these counts to fluent signers.

The iSign T5 pose-to-text model card by manavdhamecha77 describes continuous translation but did not provide a license for redistribution of the weights when reviewed. No checkpoint from that model is included. Review the training data obligations and obtain permission before deployment.
