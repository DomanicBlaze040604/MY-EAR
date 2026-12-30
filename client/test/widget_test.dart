import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:myear/main.dart';

void main() {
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
    expect(
      tester.widget<TextField>(find.byType(TextField).first).controller!.text,
      cards.first.$3,
    );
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
