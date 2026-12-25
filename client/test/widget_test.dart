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
}
