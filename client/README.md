# MY-EAR for Android and iOS

Run from this directory with Flutter 3.35.7 and the appropriate native SDK.

```sh
flutter pub get
flutter run
```

Tap the smiling ear in the app bar to open **Ask Mitra**. Browse the offline Hindi and English phone guide, search for a feature or resume the tour. Use **All web features** for the complete browser walkthrough. Opening a web feature uses the configured server or the live MY-EAR site.

The default client works independently for local captions, phrase cards, spoken replies, emergency dialling and SMS drafting. Speech services may process audio online. The contact number is stored in ordinary device preferences. Save an empty number to clear it.

Type a reply or use a caption, then choose **Show as signs** beside **Speak**. This opens the in-app dictionary with the text ready for review. The configured MY-EAR page receives the message after it loads. The web address stays free of reply text. Only configure servers you trust.

Under **Indian Sign Language**, tap **ISL conversation** to open the browser camera reader on the configured host. It compares one of 45 complete sentences at a time and offers editable English or Hindi suggestions. Conversation turns and remembered motions disappear when you close the panel. It cannot interpret open-ended signing. Review any result with the signer.

**ISL course** and **Video dictionary** open inside MY-EAR. Android uses WebView and iOS uses WKWebView. Both use the configured MY-EAR origin or the live site by default. Choosing a lesson loads embedded ISLRTC videos from YouTube. Quizzes save correct answers locally in this web view. Use Back to MY-EAR or Done to leave. Android also offers shortcuts to system Bluetooth and accessibility settings.

Use **Connect to server** and enter `https://my-ear-access.vercel.app` for shared caption rooms and the web tools. Speech games and My progress open the connected server's web app and use the browser's local storage. The translator is available at [Translate](https://my-ear-access.vercel.app/#translate). To configure a server at build time, set MYEAR_URL to the reachable HTTPS origin of the running API without a trailing slash.

```sh
flutter run --dart-define=MYEAR_URL="$MYEAR_URL"
```

In a group, select **Use as reply** and review a caption before sending. Invitations open the web reader. Test real speech permissions, Hindi voices, SMS, TalkBack and VoiceOver on phones before distribution. The example debug workflow has no public server configured. Store signing and organizational identifiers require the publisher's accounts.

The [Wear OS module](android/wear/) runs local sound and motion checks on a watch without connecting to the phone. See [build and safety notes](../README.md#wear-os). The watch and phone use separate debug APKs.

## iPhone simulator

On macOS with Xcode and a simulator runtime installed, run these commands from this directory.

```sh
flutter pub get
swift tool/ios_icons.swift
flutter build ios --debug --simulator
```

The [iPhone workflow](../.github/workflows/ios.yml) generates the icon catalog from the MY-EAR mark, builds the debug application, launches it on an iPhone simulator and runs native tests for the embedded player. The workflow uploads the launch screenshot as `my-ear-iphone-launch` and the zipped app as `my-ear-ios-simulator` before running native tests. The ZIP runs in Xcode’s simulator on a compatible Mac. Distribution to physical devices needs Apple signing and device checks.
