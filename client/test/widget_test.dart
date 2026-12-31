import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:myear/main.dart';

Future<void> checkReply(WidgetTester tester, String expected) async {
  // A long ListView may unmount the field while the user is on the actions.
  // Return to the editor and verify the text in the rebuilt widget.
  final field = find.byKey(const ValueKey('replyField'));
  await tester.scrollUntilVisible(field, -150,
      scrollable: find.descendant(
        of: find.byType(ListView), matching: find.byType(Scrollable),
      ).first);
  await tester.pumpAndSettle();
  expect(tester.widget<TextField>(field).controller!.text, expected);
  expect(find.descendant(of: field, matching: find.text(expected)), findsOneWidget);
}

void main() {
  testWidgets('iPhone typed reply opens the ISL player without text in the URL',
      (tester) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1.0;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    const channel = MethodChannel('in.myear/device');
    final calls = <MethodCall>[];
    final messenger = tester.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(channel, (call) async {
      calls.add(call);
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    await tester.pumpWidget(const MyEar());
    await tester.pumpAndSettle();
    const reply = 'पानी please "now"';
    await tester.enterText(find.byType(TextField).first, reply);
    await tester.pumpAndSettle();
    final action = find.text('Show as signs');
    await tester.ensureVisible(action);
    await tester.pumpAndSettle();
    await tester.tap(action);
    await tester.pumpAndSettle();
    expect(calls.single.method, 'signReply');
    expect(calls.single.arguments, {
      'page': 'https://my-ear-access.vercel.app/?player=1#dictionary',
      'text': reply,
    });
    await checkReply(tester, reply);
  }, variant: TargetPlatformVariant.only(TargetPlatform.iOS));

  testWidgets('Mitra supports Hindi, search and returning to an offline tour', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MyEar());
    await tester.pumpAndSettle();
    Future<void> tap(Finder target) async {
      await tester.ensureVisible(target);
      await tester.tap(target);
      await tester.pumpAndSettle();
    }

    await tap(find.byTooltip('Ask Mitra'));
    await tap(find.text('Start tour'));
    expect(find.textContaining('Live captions'), findsOneWidget);
    await tap(find.text('Next step'));
    expect(find.textContaining('Speak a reply'), findsOneWidget);
    await tap(find.text('हिन्दी').last);
    expect(find.textContaining('संदेश बोलें'), findsOneWidget);
    await tap(find.byType(CloseButton));
    await tap(find.byTooltip('Ask Mitra'));
    await tap(find.text('Resume tour'));
    expect(find.textContaining('Speak a reply'), findsOneWidget);
    await tap(find.text('All topics'));
    await tester.enterText(find.byType(TextField).last, 'dictionary');
    await tester.pumpAndSettle();
    await tap(find.text('Video dictionary').last);
    expect(find.textContaining('Type a word in Hindi'), findsOneWidget);
    await tap(find.text('All topics'));
    await tester.enterText(find.byType(TextField).last, 'ISL conversation');
    await tester.pumpAndSettle();
    await tap(find.text('ISL conversation').last);
    expect(find.textContaining('check the 45 sentences'), findsOneWidget);
    expect(find.text('Open in browser'), findsOneWidget);
  });

  testWidgets('course and video dictionary use our player without a room', (tester) async {
    SharedPreferences.setMockInitialValues({});
    const channel = MethodChannel('in.myear/device');
    final pages = <String>[];
    final messenger = tester.binding.defaultBinaryMessenger;
    messenger.setMockMethodCallHandler(channel, (call) async {
      expect(call.method, 'lessons');
      pages.add(call.arguments as String);
      return null;
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    await tester.pumpWidget(const MyEar());
    await tester.pumpAndSettle();
    for (final label in ['ISL course', 'Video dictionary']) {
      await tester.scrollUntilVisible(find.text(label), 200,
          scrollable: find.descendant(of: find.byType(ListView), matching: find.byType(Scrollable)).first);
      await tester.ensureVisible(find.text(label));
      await tester.pumpAndSettle();
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
    }
    expect(pages, [
      'https://my-ear-access.vercel.app/?player=1#lessons',
      'https://my-ear-access.vercel.app/?player=1#dictionary',
    ]);
  });
  testWidgets('offline reply works in Hindi without a login', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MyEar());
    await tester.tap(find.text('हिन्दी'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Hospital'));
    await tester.tap(find.text('Hospital'));
    await tester.pumpAndSettle();
    await checkReply(tester, cards.first.$3);
  });
  testWidgets('server settings reject plaintext endpoints', (tester) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(const MyEar());
    await tester.tap(find.byTooltip('Connect to server'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.descendant(
        of: find.byType(AlertDialog),
        matching: find.byType(TextField),
      ),
      'http://example.org',
    );
    await tester.tap(find.text('Save server'));
    await tester.pumpAndSettle();
    expect(find.text('Use an HTTPS origin without a path.'), findsOneWidget);
  });
}
