import 'dart:async';
import 'dart:convert';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import 'common.dart';
import 'gift_effects.dart';
import 'queue.dart';

/// ทุกอย่างที่เกิดสดในห้อง คือแชต ป้ายของขวัญ และเอฟเฟกต์ ใช้สายเชื่อมต่อเดียวกัน
class RoomFeed extends StatefulWidget {
  const RoomFeed({super.key, required this.roomId, required this.onGift, this.onLogin, this.beside, this.below});
  final String roomId;
  final void Function(GiftEvent gift) onGift;

  /// ใส่เมื่อยังไม่ได้เข้าสู่ระบบ ช่องพิมพ์จะกลายเป็นปุ่มเข้าสู่ระบบ
  final VoidCallback? onLogin;

  /// ปุ่มข้างช่องพิมพ์
  final Widget? beside;
  final Widget? below;

  @override
  State<RoomFeed> createState() => _RoomFeedState();
}

class _RoomFeedState extends State<RoomFeed> with WidgetsBindingObserver {
  var _messages = <ChatMessage>[];
  final _banners = ShowQueue<GiftEvent>(atOnce: 3, show: (_) => const Duration(milliseconds: 3500), maxWaiting: 200);
  // เอฟเฟกต์เป็นของประกอบ คิวจึงสั้น ไม่ให้เล่นค้างนานหลังคนส่งรัว ๆ
  final _small = ShowQueue<GiftEvent>(atOnce: 3, show: effectTime, maxWaiting: 10);
  final _big = ShowQueue<GiftEvent>(atOnce: 1, show: effectTime, maxWaiting: 20);
  StreamSubscription<String>? _events;
  Timer? _retry;
  bool _away = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _connect();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // ระบบตัดสายเมื่อแอปอยู่เบื้องหลัง จึงปิดเองแล้วต่อใหม่ตอนกลับมา
    if (state == AppLifecycleState.paused) {
      _away = true;
      _disconnect();
    } else if (state == AppLifecycleState.resumed && _away) {
      _away = false;
      _connect();
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _disconnect();
    _banners.dispose();
    _small.dispose();
    _big.dispose();
    super.dispose();
  }

  void _disconnect() {
    _retry?.cancel();
    unawaited(_events?.cancel());
    _events = null;
  }

  void _connect() {
    void again() {
      if (mounted && !_away) _retry = Timer(const Duration(seconds: 3), _connect);
    }

    // โหลดประวัติหลังต่อสายแล้ว จึงไม่มีช่วงที่ข้อความตกหล่น
    _events = app.api.events('/api/rooms/${widget.roomId}/events', onOpen: _loadHistory).listen(_receive, onError: (_) => again(), onDone: again, cancelOnError: true);
  }

  Future<void> _loadHistory() async {
    try {
      _add(await app.api.messages(widget.roomId));
    } on ApiError {
      return;
    }
  }

  void _add(List<ChatMessage> added) {
    if (mounted) setState(() => _messages = mergeMessages(_messages, added));
  }

  void _receive(String data) {
    final event = jsonDecode(data) as Json;
    if (event['type'] == 'chat') _add([ChatMessage.fromJson(event['message'])]);
    if (event['type'] != 'gift') return;
    final gift = GiftEvent.fromJson(event['gift']);
    widget.onGift(gift);
    _banners.add(gift);
    _add([ChatMessage.ofGift(gift)]);
    unawaited(_play(gift));
  }

  /// รอภาพโหลดเสร็จก่อนเริ่มเอฟเฟกต์ แต่ไม่รอนานถ้าเน็ตช้า
  Future<void> _play(GiftEvent gift) async {
    final image = NetworkImage('${app.api.url(gift.animation ?? gift.image)}');
    await precacheImage(image, context, onError: (_, _) {}).timeout(const Duration(seconds: 4), onTimeout: () {});
    if (mounted) (gift.big ? _big : _small).add(gift);
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    return Stack(
      fit: StackFit.expand,
      children: [
        for (final queue in [_small, _big])
          IgnorePointer(
            child: ValueListenableBuilder(
              valueListenable: queue,
              builder: (_, gifts, _) => Stack(
                fit: StackFit.expand,
                children: [for (final gift in gifts) GiftEffect(gift, key: ValueKey(gift.id))],
              ),
            ),
          ),
        Positioned(
          left: 12,
          right: 12,
          bottom: media.viewInsets.bottom > 0 ? media.viewInsets.bottom + 10 : media.viewPadding.bottom + 16,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            spacing: 10,
            children: [
              ValueListenableBuilder(
                valueListenable: _banners,
                builder: (_, gifts, _) => Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  spacing: 6,
                  children: [for (final gift in gifts) _Banner(gift, key: ValueKey(gift.id))],
                ),
              ),
              if (_messages.isNotEmpty) _Log(_messages),
              Row(
                spacing: 8,
                children: [
                  Expanded(
                    child: widget.onLogin == null ? _Input(roomId: widget.roomId, onSent: (m) => _add([m])) : _login(),
                  ),
                  ?widget.beside,
                ],
              ),
              ?widget.below,
            ],
          ),
        ),
      ],
    );
  }

  Widget _login() => OutlinedButton(
    onPressed: widget.onLogin,
    style: OutlinedButton.styleFrom(
      minimumSize: const Size(0, 50),
      alignment: Alignment.centerLeft,
      backgroundColor: C.glass,
      foregroundColor: Colors.white,
      side: const BorderSide(color: C.stageEdge),
      textStyle: const TextStyle(fontFamily: 'Anuphan', fontSize: 16),
    ),
    child: const Text('เข้าสู่ระบบเพื่อแชต'),
  );
}

class _Banner extends StatelessWidget {
  const _Banner(this.gift, {super.key});
  final GiftEvent gift;

  @override
  Widget build(BuildContext context) => TweenAnimationBuilder(
    tween: Tween(begin: MediaQuery.disableAnimationsOf(context) ? 1.0 : 0.0, end: 1.0),
    duration: const Duration(milliseconds: 250),
    curve: Curves.easeOut,
    builder: (_, p, child) => Opacity(
      opacity: p,
      child: Transform.translate(offset: Offset(-24 * (1 - p), 0), child: child),
    ),
    child: Container(
      constraints: const BoxConstraints(minWidth: 210, maxWidth: 320),
      padding: const EdgeInsets.fromLTRB(8, 6, 16, 6),
      decoration: BoxDecoration(color: const Color(0xDB1D1238), borderRadius: BorderRadius.circular(28)),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        spacing: 10,
        children: [
          ServerImage(gift.image, size: 44),
          Flexible(
            fit: FlexFit.loose,
            child: Text.rich(
              TextSpan(
                children: [
                  TextSpan(
                    text: '${gift.sender}\n',
                    style: const TextStyle(fontWeight: FontWeight.w700),
                  ),
                  TextSpan(text: 'ส่ง${gift.name}'),
                ],
              ),
              style: const TextStyle(color: Colors.white, fontSize: 15, height: 1.3),
            ),
          ),
          const SizedBox(width: 12),
          Text(
            '×${gift.quantity}',
            style: const TextStyle(color: C.mango, fontSize: 24, fontWeight: FontWeight.w700),
          ),
        ],
      ),
    ),
  );
}

/// ไม่มีกรอบ เงาตัวอักษรจึงต้องเข้มพอให้อ่านออกบนวิดีโอที่สว่าง
class _Log extends StatelessWidget {
  const _Log(this.messages);
  final List<ChatMessage> messages;
  static const _shadows = [Shadow(blurRadius: 2), Shadow(blurRadius: 4, offset: Offset(0, 1)), Shadow(blurRadius: 8, color: Color(0x99000000))];

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: BoxConstraints(maxWidth: 420, maxHeight: (MediaQuery.sizeOf(context).height * 0.34).clamp(80, 250)),
    child: ShaderMask(
      shaderCallback: (rect) => const LinearGradient(begin: Alignment.topCenter, end: Alignment.bottomCenter, colors: [Color(0x00FFFFFF), Color(0xFFFFFFFF)], stops: [0, 0.1]).createShader(rect),
      blendMode: BlendMode.dstIn,
      // กลับหัวรายการ ข้อความใหม่จึงอยู่ล่างเสมอ และไม่กระโดดเมื่อผู้ใช้เลื่อนขึ้นไปอ่านของเก่า
      child: ListView.builder(
        reverse: true,
        shrinkWrap: true,
        padding: const EdgeInsets.only(top: 20),
        itemCount: messages.length,
        findChildIndexCallback: (key) {
          final index = messages.indexWhere((m) => m.id == (key as ValueKey).value);
          return index < 0 ? null : messages.length - 1 - index;
        },
        itemBuilder: (_, i) => _line(messages[messages.length - 1 - i]),
      ),
    ),
  );

  Widget _line(ChatMessage m) => Padding(
    key: ValueKey(m.id),
    padding: const EdgeInsets.fromLTRB(4, 3, 4, 3),
    child: Text.rich(
      TextSpan(
        children: [
          if (m.avatar case final avatar?)
            WidgetSpan(
              alignment: PlaceholderAlignment.middle,
              child: Padding(
                padding: const EdgeInsets.only(right: 6),
                child: Avatar(m.name, image: avatar, size: 24),
              ),
            ),
          if (m.host)
            WidgetSpan(
              alignment: PlaceholderAlignment.middle,
              child: Container(
                margin: const EdgeInsets.only(right: 6),
                padding: const EdgeInsets.symmetric(horizontal: 7),
                decoration: BoxDecoration(color: C.coral, borderRadius: BorderRadius.circular(8)),
                child: const Text(
                  'ผู้ไลฟ์',
                  style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: C.ink),
                ),
              ),
            ),
          TextSpan(
            text: '${m.name} ',
            style: const TextStyle(color: C.chatName, fontWeight: FontWeight.w600),
          ),
          if (m.gift case final gift?) ...[
            const TextSpan(text: 'ส่ง '),
            WidgetSpan(
              alignment: PlaceholderAlignment.middle,
              child: Semantics(label: gift.name, child: ServerImage(gift.image, size: 28)),
            ),
            TextSpan(text: ' ×${gift.quantity}'),
          ] else
            TextSpan(text: m.text),
        ],
      ),
      style: const TextStyle(color: Colors.white, fontSize: 15, height: 1.45, fontWeight: FontWeight.w500, shadows: _shadows),
    ),
  );
}

class _Input extends StatefulWidget {
  const _Input({required this.roomId, required this.onSent});
  final String roomId;
  final void Function(ChatMessage message) onSent;

  @override
  State<_Input> createState() => _InputState();
}

class _InputState extends State<_Input> {
  final _text = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _text.dispose();
    super.dispose();
  }

  Future<void> _send() async {
    final sending = _text.text;
    if (_busy || sending.trim().isEmpty) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final message = await app.api.sendMessage(widget.roomId, sending);
      if (!mounted) return;
      widget.onSent(message);
      // ระหว่างรอ ผู้ใช้อาจพิมพ์ข้อความถัดไปแล้ว
      if (_text.text == sending) _text.clear();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  static final _border = OutlineInputBorder(
    borderRadius: BorderRadius.circular(25),
    borderSide: const BorderSide(color: C.stageEdge),
  );

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    mainAxisSize: MainAxisSize.min,
    spacing: 6,
    children: [
      if (_error != null)
        Semantics(
          liveRegion: true,
          child: Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
            decoration: BoxDecoration(color: const Color(0xFF2D1F55), borderRadius: BorderRadius.circular(16)),
            child: Text(_error!, style: const TextStyle(color: Color(0xFFFFA3AE), fontSize: 14)),
          ),
        ),
      TextField(
        controller: _text,
        maxLength: maxChatLength,
        textInputAction: TextInputAction.send,
        // ไม่ปิดแป้นพิมพ์หลังส่ง จะได้พิมพ์ต่อได้
        onEditingComplete: _send,
        style: const TextStyle(color: Colors.white),
        cursorColor: C.stageFocus,
        decoration: InputDecoration(
          counterText: '',
          hintText: 'พิมพ์ข้อความ',
          hintStyle: const TextStyle(color: C.stageMuted),
          fillColor: C.glass,
          contentPadding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
          border: _border,
          enabledBorder: _border,
          focusedBorder: _border.copyWith(borderSide: const BorderSide(color: C.stageFocus, width: 2)),
          suffixIcon: ValueListenableBuilder(
            valueListenable: _text,
            builder: (_, value, _) => IconButton(
              tooltip: 'ส่งข้อความ',
              onPressed: _busy || value.text.trim().isEmpty ? null : _send,
              icon: const Icon(Icons.arrow_upward_rounded),
              color: C.mango,
              disabledColor: C.stageMuted,
            ),
          ),
        ),
      ),
    ],
  );
}
