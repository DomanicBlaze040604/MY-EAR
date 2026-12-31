import 'dart:async';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_tts/flutter_tts.dart';
import 'package:http/http.dart' as http;
import 'package:qr_flutter/qr_flutter.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:speech_to_text/speech_to_text.dart';
import 'package:url_launcher/url_launcher.dart';

import 'mitra.dart';

void main() => runApp(const MyEar());

const cards = [
  ('Hospital', 'I need an interpreter.', 'मुझे दुभाषिया चाहिए।'),
  (
    'Police',
    'Please write down what happened.',
    'कृपया लिखकर बताएं कि क्या हुआ।',
  ),
  (
    'Travel',
    'Which platform is my train on?',
    'मेरी ट्रेन किस प्लेटफ़ॉर्म पर है?',
  ),
  (
    'Conversation',
    'Please face me when speaking.',
    'बात करते समय कृपया मेरी ओर देखें।',
  ),
  (
    'Help',
    'I need help. Please stay with me.',
    'मुझे मदद चाहिए। कृपया मेरे साथ रहें।',
  ),
];

class MyEar extends StatelessWidget {
  const MyEar({super.key});
  @override
  Widget build(BuildContext context) => MaterialApp(
    debugShowCheckedModeBanner: false,
    title: 'MY-EAR',
    theme: ThemeData(
      colorScheme: ColorScheme.fromSeed(seedColor: const Color(0xff284fe4)),
      scaffoldBackgroundColor: const Color(0xfffaf9f5),
      inputDecorationTheme: const InputDecorationTheme(
        border: OutlineInputBorder(),
      ),
    ),
    home: const Conversation(),
  );
}

class Conversation extends StatefulWidget {
  const Conversation({super.key});
  @override
  State<Conversation> createState() => _ConversationState();
}

class _ConversationState extends State<Conversation>
    with WidgetsBindingObserver {
  final message = TextEditingController(),
      speaker = TextEditingController(),
      code = TextEditingController();
  final speech = SpeechToText();
  FlutterTts? voice;
  String caption = '', error = '', room = '', owner = '', contact = '';
  bool hindi = false, listening = false, busy = false;
  List<dynamic> lines = [];
  Timer? poll;
  static const configured = String.fromEnvironment('MYEAR_URL');
  String base = configured;

  Future<void> chooseServer() async {
    if (room.isNotEmpty || busy) {
      warn('Leave the room before changing servers.');
      return;
    }
    final field = TextEditingController(text: base);
    final value = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Connect to MY-EAR'),
        content: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Enter a trusted MY-EAR HTTPS address for group captions and web tools. The server receives messages you send. Leave blank for standalone use.',
              ),
              TextField(
                controller: field,
                keyboardType: TextInputType.url,
                decoration: const InputDecoration(labelText: 'Server address'),
              ),
            ],
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, field.text.trim()),
            child: const Text('Save server'),
          ),
        ],
      ),
    );
    if (value == null) return;
    final uri = Uri.tryParse(value);
    if (value.isNotEmpty &&
        (uri == null ||
            uri.scheme != 'https' ||
            uri.host.isEmpty ||
            uri.userInfo.isNotEmpty ||
            uri.hasQuery ||
            uri.hasFragment ||
            (uri.path.isNotEmpty && uri.path != '/'))) {
      warn('Use an HTTPS origin without a path.');
      return;
    }
    final address = value.isEmpty ? '' : uri!.origin;
    if (address.isNotEmpty) {
      final check = await http
          .get(Uri.parse('$address/api/config'))
          .timeout(const Duration(seconds: 8));
      if (check.statusCode != 200 || jsonDecode(check.body)['demo'] is! bool) {
        throw 'MY-EAR server unavailable';
      }
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('server', address);
    if (mounted) {
      setState(() {
        base = address;
        code.clear();
      });
    }
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    SharedPreferences.getInstance().then((prefs) {
      if (mounted) {
        setState(() {
          contact = prefs.getString('contact') ?? '';
          base = prefs.getString('server') ?? configured;
        });
      }
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.paused) {
      speech.cancel();
      voice?.stop();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    poll?.cancel();
    speech.cancel();
    voice?.stop();
    for (final c in [message, speaker, code]) {
      c.dispose();
    }
    super.dispose();
  }

  void warn(String value) {
    if (mounted) setState(() => error = value);
  }

  Future<void> attempt(Future<void> Function() work) async {
    warn('');
    try {
      await work();
    } catch (e) {
      warn('Could not complete action. $e');
    }
  }

  String get locale => hindi ? 'hi-IN' : 'en-IN';
  Future<void> listen() async {
    if (listening) {
      await speech.stop();
      return;
    }
    final ok = await speech.initialize(
      onStatus: (s) {
        if (mounted) setState(() => listening = s == 'listening');
      },
      onError: (e) => warn(e.errorMsg),
    );
    if (!ok) {
      warn(
        'Speech recognition unavailable. Check microphone access or type a message.',
      );
      return;
    }
    await speech.listen(
      listenOptions: SpeechListenOptions(
        localeId: locale,
        listenMode: ListenMode.dictation,
      ),
      onResult: (r) {
        if (mounted) setState(() => caption = r.recognizedWords);
      },
    );
  }

  Future<void> speak() async {
    if (message.text.trim().isEmpty) return;
    final engine = voice ??= FlutterTts();
    await speech.stop();
    await engine.setLanguage(locale);
    if (await engine.speak(message.text) != 1) {
      warn('Install a voice for $locale.');
    }
  }

  static const device = MethodChannel('in.myear/device');

  Future<void> guide() async {
    final destination = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      builder: (context) => Mitra(
        hindi: hindi,
        android: Theme.of(context).platform == TargetPlatform.android,
      ),
    );
    if (!mounted || destination == null) return;
    if (destination == 'server') return chooseServer();
    if (destination == 'lessons' || destination == 'dictionary') {
      return lessons(destination);
    }
    if (const {'guide', 'practice', 'care', 'subtitles', 'conversation'}.contains(destination)) {
      final host = base.isEmpty ? 'https://my-ear-access.vercel.app' : base;
      await open('$host/#$destination');
    }
  }

  Future<void> signsForReply() async {
    final text = message.text.trim();
    if (text.isEmpty) {
      warn('Type a reply or choose a phrase first.');
      return;
    }
    FocusManager.instance.primaryFocus?.unfocus();
    final host = base.isEmpty ? 'https://my-ear-access.vercel.app' : base;
    await device.invokeMethod<void>('signReply', {
      'page': '$host/?player=1#dictionary',
      'text': text,
    });
  }

  Future<void> lessons(String page) async {
    final host = base.isEmpty ? 'https://my-ear-access.vercel.app' : base;
    await device.invokeMethod<void>('lessons', '$host/?player=1#$page');
  }

  Future<void> open(String uri) async {
    if (!await launchUrl(Uri.parse(uri))) warn('No app can open this action.');
  }

  Future<dynamic> request(String path, Map<String, String> payload) async {
    final r = await http
        .post(
          Uri.parse('$base/api/$path'),
          headers: {
            'Content-Type': 'application/json',
            if (path == 'end') 'X-Owner': owner,
          },
          body: jsonEncode(payload),
        )
        .timeout(const Duration(seconds: 10));
    if (r.statusCode == 410) {
      leave();
      throw 'Room expired.';
    }
    if (r.statusCode != 200) throw 'Check your connection, name and message.';
    return jsonDecode(utf8.decode(r.bodyBytes));
  }

  void leave() {
    poll?.cancel();
    if (mounted) {
      setState(() {
        room = '';
        owner = '';
        lines = [];
      });
    }
  }

  Future<void> refresh() async {
    final id = room;
    try {
      final result = await request('read', {'room': id});
      if (mounted && room == id) setState(() => lines = result);
    } finally {
      if (mounted && room == id && id.isNotEmpty) {
        poll = Timer(const Duration(seconds: 2), () => attempt(refresh));
      }
    }
  }

  Future<void> connect(bool create) async {
    if (busy) return;
    if (speaker.text.trim().isEmpty) {
      warn('Enter your name first.');
      return;
    }
    setState(() => busy = true);
    try {
      final data = create
          ? await request('rooms', {})
          : {'room': code.text.trim().split('#room=').last};
      if (!RegExp(r'^[a-zA-Z0-9_-]{32}$').hasMatch(data['room'])) {
        throw 'Invalid invitation';
      }
      if (!mounted) return;
      setState(() {
        room = data['room'];
        owner = data['owner'] ?? '';
      });
      await refresh();
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> send() async {
    final text = message.text.trim();
    if (text.isEmpty) return;
    await request('say', {'room': room, 'speaker': speaker.text, 'text': text});
    if (message.text.trim() == text) message.clear();
  }

  Widget action(String label, Future<void> Function() work) =>
      OutlinedButton(onPressed: () => attempt(work), child: Text(label));
  Future<void> editContact() async {
    final c = TextEditingController(text: contact);
    final result = await showDialog<String>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Trusted phone number'),
        content: TextField(
          controller: c,
          keyboardType: TextInputType.phone,
          decoration: const InputDecoration(labelText: 'Saved on this device'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, c.text.trim()),
            child: const Text('Save'),
          ),
        ],
      ),
    );
    if (result == null) return;
    if (result.isNotEmpty && !RegExp(r'^\+?[0-9]{7,15}$').hasMatch(result)) {
      throw 'Enter digits with optional + prefix';
    }
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString('contact', result);
    if (mounted) setState(() => contact = result);
  }

  @override
  Widget build(BuildContext context) {
    final heading = Theme.of(context).textTheme.titleLarge;
    return Scaffold(
      appBar: AppBar(
        titleSpacing: 12,
        title: FittedBox(
          fit: BoxFit.scaleDown,
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Image.asset('assets/my-ear.png', width: 38, height: 38, excludeFromSemantics: true),
              const SizedBox(width: 6),
              const Text('MY-EAR', style: TextStyle(fontWeight: FontWeight.w800)),
            ],
          ),
        ),
        actions: [
          IconButton(
            tooltip: hindi ? 'मित्र से पूछें' : 'Ask Mitra',
            onPressed: () => attempt(guide),
            icon: const MitraFace(),
          ),
          IconButton(
            tooltip: 'Connect to server',
            onPressed: () => attempt(chooseServer),
            icon: const Icon(Icons.settings),
          ),
          TextButton(
            onPressed: () => attempt(() => open('tel:112')),
            child: const Text('Dial 112'),
          ),
        ],
      ),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(18),
          children: [
            Text(
              'Follow every word.',
              style: Theme.of(context).textTheme.headlineMedium,
            ),
            const SizedBox(height: 14),
            SegmentedButton<bool>(
              segments: const [
                ButtonSegment(value: false, label: Text('English')),
                ButtonSegment(value: true, label: Text('हिन्दी')),
              ],
              selected: {hindi},
              onSelectionChanged: (v) {
                speech.stop();
                setState(() => hindi = v.first);
              },
            ),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(20),
              decoration: BoxDecoration(
                color: const Color(0xffffe4a0),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Semantics(
                liveRegion: true,
                child: Text(
                  caption.isEmpty ? 'Captions appear here' : caption,
                  style: heading,
                ),
              ),
            ),
            const Text(
              'Ask before listening. Speech recognition may use online services. Review captions before sharing.',
            ),
            Wrap(
              spacing: 8,
              children: [
                FilledButton(
                  onPressed: () => attempt(listen),
                  child: Text(listening ? 'Stop' : 'Start captions'),
                ),
                if (caption.isNotEmpty)
                  action('Use as reply', () async {
                    message.text = caption;
                  }),
              ],
            ),
            if (error.isNotEmpty)
              Semantics(
                liveRegion: true,
                child: Text(
                  error,
                  style: TextStyle(color: Theme.of(context).colorScheme.error),
                ),
              ),
            const SizedBox(height: 16),
            TextField(
              key: const ValueKey('replyField'),
              controller: message,
              maxLength: 500,
              minLines: 2,
              maxLines: 5,
              style: heading,
              decoration: const InputDecoration(
                labelText: 'Reply or show this message',
              ),
            ),
            Wrap(
              spacing: 8,
              children: [
                action('Speak', speak),
                action('Show as signs', signsForReply),
                action('Clear', () async {
                  message.clear();
                  setState(() => caption = '');
                }),
                if (room.isNotEmpty) action('Send to room', send),
              ],
            ),
            Text('Offline phrases', style: heading),
            Wrap(
              spacing: 6,
              children: [
                for (final card in cards)
                  ActionChip(
                    label: Text(card.$1),
                    onPressed: () => message.text = hindi ? card.$3 : card.$2,
                  ),
              ],
            ),
            if (base.isNotEmpty) ...[
              const Divider(),
              Text('Group room', style: heading),
              const Text(
                'Anyone with the code can read or post. Last 200 lines for one hour.',
              ),
              TextField(
                controller: speaker,
                maxLength: 32,
                decoration: const InputDecoration(labelText: 'Display name'),
              ),
              if (room.isEmpty) ...[
                TextField(
                  controller: code,
                  decoration: const InputDecoration(
                    labelText: 'Code or invitation link',
                  ),
                ),
                Wrap(
                  spacing: 6,
                  children: [
                    action('Create', () => connect(true)),
                    action('Join', () => connect(false)),
                    action('Visits', () => open('$base/#care')),
                    action('Daily care', () => open('$base/#health')),
                    action('Speech games', () => open('$base/#practice')),
                    action('My progress', () => open('$base/#progress')),
                    action('Video subtitles', () => open('$base/#subtitles')),
                  ],
                ),
              ] else ...[
                Center(
                  child: QrImageView(
                    data: '$base/#room=$room',
                    size: 185,
                    backgroundColor: Colors.white,
                  ),
                ),
                Wrap(
                  children: [
                    action(
                      'Copy link',
                      () => Clipboard.setData(
                        ClipboardData(text: '$base/#room=$room'),
                      ),
                    ),
                    action('Leave', () async => leave()),
                    if (owner.isNotEmpty)
                      action('End room', () async {
                        await request('end', {'room': room});
                        leave();
                      }),
                  ],
                ),
                for (final line in lines.reversed)
                  ListTile(
                    title: Text(line['text']),
                    subtitle: Text(line['speaker']),
                  ),
              ],
            ],
            const Divider(),
            Text('Indian Sign Language', style: heading),
            const Text(
              'Try 45 whole sentences in your browser. Review every match.',
            ),
            action('ISL conversation', () async {
              final host = base.isEmpty ? 'https://my-ear-access.vercel.app' : base;
              await open('$host/#conversation');
            }),
            const Text(
              'Online videos play in MY-EAR. Playing a sign contacts YouTube.',
            ),
            Wrap(
              spacing: 8,
              children: [
                action('ISL course', () => lessons('lessons')),
                action('Video dictionary', () => lessons('dictionary')),
              ],
            ),
            if (Theme.of(context).platform == TargetPlatform.android) ...[
              const Divider(),
              Text('Hearing devices', style: heading),
              const Text('Open Android settings to pair a device or adjust supported hearing options.'),
              Wrap(
                spacing: 8,
                children: [
                  action('Pair a device', () async {
                    await device.invokeMethod<void>('bluetooth');
                  }),
                  action('Hearing settings', () async {
                    await device.invokeMethod<void>('hearing');
                  }),
                ],
              ),
            ],
            const Divider(),
            Text('Get help', style: heading),
            const Text(
              'Opens your phone or SMS app. You must confirm the call or send the message.',
            ),
            Wrap(
              spacing: 8,
              children: [
                action('Trusted contact', editContact),
                if (contact.isNotEmpty)
                  action(
                    'Draft SOS text',
                    () => open(
                      'sms:$contact?body=${Uri.encodeComponent("I need help. Please text me now.")}',
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
