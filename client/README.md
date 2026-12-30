# MY-EAR for Android and iOS

Run from this directory with Flutter 3.35.7 and the appropriate native SDK.

```sh
flutter pub get
flutter run
```

The default client works independently for local captions, phrase cards, spoken replies, emergency dialling and SMS drafting. Speech services may process audio online. The contact number is stored in ordinary device preferences. Save an empty number to clear it.

Use **Connect to server** and enter `https://my-ear-access.vercel.app` for shared caption rooms and the web tools. Speech games and My progress open the connected server's web app and use the browser's local storage. The translator is available at [Translate](https://my-ear-access.vercel.app/#translate). To configure a server at build time, set MYEAR_URL to the reachable HTTPS origin of the running API without a trailing slash.

```sh
flutter run --dart-define=MYEAR_URL="$MYEAR_URL"
```

In a group, select **Use as reply** and review a caption before sending. Invitations open the web reader. Test real speech permissions, Hindi voices, SMS, TalkBack and VoiceOver on phones before distribution. The example debug workflow has no public server configured. Store signing and organizational identifiers require the publisher's accounts.
