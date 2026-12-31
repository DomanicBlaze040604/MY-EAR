import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// The phone tour remains usable offline, even before a server is selected.
class MitraFace extends StatelessWidget {
  const MitraFace({super.key, this.size = 38});
  final double size;
  @override
  Widget build(BuildContext context) => SizedBox.square(
    dimension: size,
    child: const CustomPaint(painter: _Face()),
  );
}

class _Face extends CustomPainter {
  const _Face();

  @override
  void paint(Canvas canvas, Size size) {
    canvas.scale(size.width / 104, size.height / 100);
    const ink = Color(0xff172e69);
    final brush = Paint()
      ..strokeJoin = StrokeJoin.round
      ..strokeCap = StrokeCap.round;
    void line(Path path, double width, Color color) {
      brush
        ..style = PaintingStyle.stroke
        ..strokeWidth = width
        ..color = color;
      canvas.drawPath(path, brush);
    }

    line(Path()
      ..moveTo(12, 22)..quadraticBezierTo(6, 29, 10, 38)
      ..moveTo(6, 15)..quadraticBezierTo(-2, 26, 3, 41),
      3, const Color(0xff2a56dc));
    line(Path()
      ..moveTo(38, 83)..lineTo(30, 92)..lineTo(25, 92)
      ..moveTo(56, 83)..lineTo(61, 92)..lineTo(66, 92)
      ..moveTo(27, 61)..quadraticBezierTo(12, 58, 12, 74)
      ..moveTo(65, 64)..quadraticBezierTo(86, 78, 93, 57), 6, ink);
    line(Path()
      ..moveTo(88, 49)..lineTo(93, 57)..lineTo(95, 46)
      ..moveTo(93, 57)..lineTo(101, 52), 5, const Color(0xff284dda));

    final ear = Path()
      ..moveTo(20, 48)
      ..cubicTo(10, 23, 27, 5, 50, 5)
      ..cubicTo(81, 5, 92, 35, 75, 55)
      ..cubicTo(66, 65, 67, 76, 59, 84)
      ..cubicTo(47, 97, 26, 91, 26, 76)
      ..cubicTo(26, 66, 33, 63, 25, 55)
      ..quadraticBezierTo(21, 52, 20, 48)
      ..close();
    canvas.drawPath(ear, Paint()..shader = const LinearGradient(
      begin: Alignment.topLeft, end: Alignment.bottomRight,
      colors: [Color(0xfffff4b5), Color(0xffffcf73), Color(0xffff996a)],
    ).createShader(ear.getBounds()));
    line(ear, 4, ink);
    line(Path()
      ..moveTo(28, 35)
      ..cubicTo(27, 17, 51, 10, 65, 21)
      ..cubicTo(78, 31, 73, 46, 65, 54)
      ..cubicTo(58, 61, 59, 70, 53, 74)
      ..cubicTo(46, 79, 39, 76, 40, 70)
      ..moveTo(65, 54)
      ..quadraticBezierTo(70, 34, 54, 32)
      ..quadraticBezierTo(44, 31, 42, 38), 4.5, const Color(0xffb45144));
    line(Path()..moveTo(25, 24)..quadraticBezierTo(32, 12, 47, 12),
      4, const Color(0xfffffce5));
    for (final x in [33.0, 53.0]) {
      canvas.drawOval(Rect.fromCenter(center: Offset(x, 46), width: 7.2, height: 10.4), Paint()..color = ink);
    }
    line(Path()..moveTo(37, 55)..quadraticBezierTo(43, 63, 50, 55), 3.4, ink);
  }

  @override
  bool shouldRepaint(_Face oldDelegate) => false;
}

typedef _Tip = (String, String, String, String, String);

class Mitra extends StatefulWidget {
  const Mitra({super.key, required this.hindi, required this.android});
  final bool hindi, android;
  @override
  State<Mitra> createState() => _MitraState();
}

class _MitraState extends State<Mitra> {
  late bool hindi = widget.hindi;
  int? index;
  String? saved;
  final search = TextEditingController();
  final scroll = ScrollController();
  static const memoryKey = 'mitra.phone.tip';
  late final List<_Tip> tips = [
    ('captions', 'Live captions', 'लाइव कैप्शन',
      'Pick Hindi or English. Ask everyone for permission, then tap Start captions. Stop ends listening. Speech recognition may use online services.',
      'हिन्दी या अंग्रेज़ी चुनें। सबकी अनुमति लेकर Start captions दबाएँ। Stop से माइक रोकें। आवाज़ ऑनलाइन संसाधित हो सकती है।'),
    ('reply', 'Speak a reply', 'संदेश बोलें',
      'Type a reply or select Use as reply below a caption. Check the text. Show the screen or tap Speak. A voice for your selected language must be installed.',
      'लिखें या कैप्शन के नीचे Use as reply दबाएँ। संदेश जाँचें। स्क्रीन दिखाएँ या Speak दबाएँ। चुनी भाषा की आवाज़ डिवाइस में होनी चाहिए।'),
    ('cards', 'Offline phrase cards', 'ऑफ़लाइन वाक्य',
      'Choose Hospital, Police, Travel, Conversation or Help. Edit the suggested message before showing it. These cards work without signing in or using the internet.',
      'Hospital, Police, Travel, Conversation या Help चुनें। संदेश दिखाने से पहले बदल सकते हैं। बिना खाते और इंटरनेट के भी कार्ड काम करते हैं।'),
    ('server', 'Connect to MY-EAR', 'सर्वर से जुड़ें',
      'Use the settings icon and enter a trusted HTTPS server. Save to reveal room and web controls. Save a blank address to disconnect. Local tools remain available.',
      'सेटिंग में भरोसेमंद HTTPS पता डालकर सहेजें। कमरे और वेब के बटन दिखेंगे। अलग होने के लिए खाली पता सहेजें। स्थानीय सुविधाएँ चलती रहेंगी।'),
    ('room', 'Group captions and QR', 'समूह और QR',
      'After connecting, enter a display name and choose Create or paste an invitation and Join. Share the QR privately. Anyone with the code can read and post for up to an hour. Review your draft before Send to room.',
      'कनेक्ट होने पर नाम भरें। Create दबाएँ या लिंक डालकर Join करें। QR निजी रखें। कोड से एक घंटे तक संदेश पढ़ और भेज सकते हैं। भेजने से पहले जाँचें।'),
    ('conversation', 'ISL conversation', 'इशारों में बातचीत',
      'Open the browser, choose a topic and check the 45 sentences. Start the camera, tap Record sentence and sign after the countdown. Check the suggested meaning before speaking. Your partner can type a reply.',
      'ब्राउज़र खोलें और विषय चुनकर वाक्य देखें। कैमरा चालू करें और Record sentence दबाएँ। गिनती के बाद पूरा वाक्य दिखाएँ। बोलने से पहले सुझाव जाँचें। साथी जवाब लिख सकता है।'),
    ('lessons', 'ISL video lessons', 'ISL वीडियो पाठ',
      'Watch a set of five signs. Use Replay or Next sign, then try a quiz. Progress stays on this device. Videos play here and need internet access to YouTube.',
      'पाँच संकेत देखें। Replay या Next sign दबाएँ। फिर प्रश्न हल करें। प्रगति यहाँ सहेजी जाएगी। वीडियो यहीं चलेंगे और YouTube तक इंटरनेट चाहिए।'),
    ('dictionary', 'Video dictionary', 'वीडियो शब्दकोश',
      'Type a word in Hindi or English. Select a result to play the sign. Try the extended index for more words. Finger spelling and personal motion matching are in the web guide.',
      'हिन्दी या अंग्रेज़ी में शब्द लिखें और परिणाम चुनें। और शब्दों के लिए पूरा सूचकांक खोलें। संकेत से अक्षर और व्यक्तिगत इशारे वेब गाइड में हैं।'),
    ('practice', 'Speech games and progress', 'बोलने के खेल और प्रगति',
      'Choose a language, exercise and round count. Pause and resume in the same browser. My progress shows goals, streaks and retries. Recordings stay out of your score history.',
      'भाषा, खेल और राउंड चुनें। उसी ब्राउज़र में फिर से शुरू करें। My progress में लक्ष्य और प्रगति देखें। आवाज़ का रिकॉर्ड स्कोर में नहीं रहता।'),
    ('subtitles', 'Video subtitles', 'वीडियो कैप्शन',
      'Choose a local clip up to 10 minutes and 120 MB. Generate subtitles, review the wording and download SRT or VTT before leaving. First use downloads the speech model.',
      '10 मिनट और 120 MB तक की फ़ाइल चुनें। कैप्शन बनाकर जाँचें और बंद करने से पहले SRT या VTT लें। पहली बार मॉडल डाउनलोड होगा।'),
    ('care', 'Appointments and interpreters', 'मुलाकात और दुभाषिया',
      'Check the web schedule for audiology or interpreter slots. Sign in to book. The provider sees your email. This pilot cannot guarantee an available professional.',
      'वेब पर विशेषज्ञ या दुभाषिए का समय देखें। बुकिंग के लिए साइन इन करें। प्रदाता को ईमेल दिखता है। उपलब्धता तय नहीं है।'),
    if (widget.android)
      ('devices', 'Hearing device settings', 'श्रवण यंत्र सेटिंग',
        'Pair a device opens Bluetooth. Hearing settings opens Android Accessibility. Options vary by phone. Consult your audiologist for adjustments.',
        'Pair a device ब्लूटूथ खोलता है। Hearing settings से Android की सुलभता सेटिंग खुलेगी। बदलाव के लिए विशेषज्ञ से पूछें।'),
    ('sos', 'Emergency help', 'आपातकालीन मदद',
      'Save a Trusted contact, then choose Draft SOS text. Verify the recipient and send in your SMS app. Dial 112 opens the phone dialler in India. You confirm each action.',
      'Trusted contact सहेजकर Draft SOS text चुनें। नंबर जाँचकर SMS ऐप में भेजें। भारत में Dial 112 से फ़ोन खुलेगा। पुष्टि आप करेंगे।'),
    ('guide', 'All web features', 'वेब की सभी सुविधाएँ',
      'Explore sign recognition, private calls, hearing checks, alerts, jobs, schemes, community, health notes and more. In a caption room, Ask Mitra switches to room controls.',
      'संकेत पहचान, निजी कॉल, सुनने की जाँच, अलर्ट, नौकरी, योजनाएँ, समुदाय और डायरी देखें। कमरे में मित्र वहाँ के बटन समझाता है।'),
  ];

  @override
  void initState() {
    super.initState();
    SharedPreferences.getInstance().then((prefs) {
      if (mounted) setState(() => saved = prefs.getString(memoryKey));
    });
  }

  @override
  void dispose() {
    scroll.dispose();
    search.dispose();
    super.dispose();
  }

  Future<void> move(int? next) async {
    FocusScope.of(context).unfocus();
    setState(() {
      index = next;
      if (next != null) saved = next < tips.length ? tips[next].$1 : null;
    });
    if (scroll.hasClients) scroll.jumpTo(0);
    if (next == null) return;
    final prefs = await SharedPreferences.getInstance();
    if (saved == null) {
      await prefs.remove(memoryKey);
    } else {
      await prefs.setString(memoryKey, saved!);
    }
  }

  String t(String en, String hi) => hindi ? hi : en;
  String label(_Tip tip) => t(tip.$2, tip.$3);

  @override
  Widget build(BuildContext context) {
    final n = index;
    final recent = tips.indexWhere((tip) => tip.$1 == saved);
    final query = search.text.trim().toLowerCase();
    final matches = [
      for (int i = 0; i < tips.length; i++)
        if (tips[i].toString().toLowerCase().contains(query)) i,
    ];
    final title = Theme.of(context).textTheme.titleLarge;
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.only(bottom: MediaQuery.viewInsetsOf(context).bottom),
        child: FractionallySizedBox(
          heightFactor: .84,
          child: Column(children: [
            Row(children: [
              const SizedBox(width: 12),
              const MitraFace(),
              const SizedBox(width: 8),
              Expanded(child: Text(t('Mitra', 'मित्र'), style: title)),
              TextButton(
                onPressed: () => setState(() => hindi = !hindi),
                child: Text(t('हिन्दी', 'English')),
              ),
              CloseButton(onPressed: () => Navigator.pop(context)),
            ]),
            const Divider(),
            Expanded(child: ListView(
              controller: scroll,
              padding: const EdgeInsets.all(18),
              children: [
                if (n == null) ...[
                  Text(t('What would you like to do?', 'आप क्या करना चाहते हैं?'), style: title),
                  const SizedBox(height: 12),
                  FilledButton(
                    onPressed: () => move(recent >= 0 ? recent : 0),
                    child: Text(recent >= 0 ? t('Resume tour', 'जारी रखें') : t('Start tour', 'गाइड शुरू करें')),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: search,
                    autocorrect: false,
                    enableSuggestions: false,
                    onChanged: (_) => setState(() {}),
                    decoration: InputDecoration(labelText: t('Find a feature', 'सुविधा खोजें')),
                  ),
                  if (matches.isEmpty) Text(t('Try a shorter word.', 'छोटा शब्द आज़माएँ।')),
                  for (final i in matches)
                    ListTile(
                      title: Text(label(tips[i])),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => move(i),
                    ),
                ] else if (n < tips.length) ...[
                  LinearProgressIndicator(value: (n + 1) / tips.length),
                  const SizedBox(height: 14),
                  Semantics(
                    liveRegion: true,
                    child: Text('${n + 1} / ${tips.length}   ${label(tips[n])}', style: title),
                  ),
                  const SizedBox(height: 12),
                  Text(t(tips[n].$4, tips[n].$5), style: Theme.of(context).textTheme.bodyLarge),
                  const SizedBox(height: 20),
                  if (['server','lessons','dictionary','practice','care','subtitles','guide','conversation'].contains(tips[n].$1))
                    OutlinedButton(
                      onPressed: () => Navigator.pop(context, tips[n].$1),
                      child: Text(t(['server','lessons','dictionary'].contains(tips[n].$1) ? 'Open in app' : 'Open in browser',
                        ['server','lessons','dictionary'].contains(tips[n].$1) ? 'ऐप में खोलें' : 'ब्राउज़र में खोलें')),
                    ),
                  FilledButton(
                    onPressed: () => move(n + 1),
                    child: Text(n == tips.length - 1 ? t('Finish', 'समाप्त') : t('Next step', 'आगे')),
                  ),
                  if (n > 0) TextButton(onPressed: () => move(n - 1), child: Text(t('Back', 'पीछे'))),
                  TextButton(onPressed: () => move(null), child: Text(t('All topics', 'सभी विषय'))),
                ] else ...[
                  Text(t('Tour complete', 'गाइड पूरी हुई'), style: title),
                  FilledButton(onPressed: () => move(0), child: Text(t('Replay tour', 'फिर से देखें'))),
                ],
              ],
            )),
          ]),
        ),
      ),
    );
  }
}
