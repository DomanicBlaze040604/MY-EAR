import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:myear/main.dart';

void main() {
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
