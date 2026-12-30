import 'dart:async';

import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:material_ui/material_ui.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../webrtc.dart';
import '../widgets/common.dart';
import '../widgets/gift_sheet.dart';
import '../widgets/icons.dart';
import '../widgets/room_feed.dart';
import '../widgets/stage.dart';
import 'login.dart';

class WatchScreen extends StatefulWidget {
  const WatchScreen(this.room, {super.key});
  final Room room;

  @override
  State<WatchScreen> createState() => _WatchScreenState();
}

class _WatchScreenState extends State<WatchScreen> with WidgetsBindingObserver {
  late Room _room = widget.room;
  final _video = RTCVideoRenderer();
  Connection? _connection;
  Timer? _poll, _frames;
  bool? _following;
  bool _playing = false, _stalled = false, _away = false;

  /// เปลี่ยนทุกครั้งที่เริ่มหรือหยุดดู รอบเก่าที่ยังค้างอยู่จะเลิกเอง
  int _run = 0;

  bool get _host => app.me?.id == _room.hostId;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    unawaited(WakelockPlus.enable());
    _poll = Timer.periodic(const Duration(seconds: 5), (_) => _refresh());
    unawaited(_refresh());
    unawaited(_loadFollowing());
    unawaited(_open());
  }

  Future<void> _open() async {
    await _video.initialize();
    await prepareAudio(hosting: false);
    if (mounted) unawaited(_watch());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // หยุดรับภาพเมื่อแอปอยู่เบื้องหลัง ไม่เปลืองเน็ตของผู้ชม
    if (state == AppLifecycleState.paused) {
      _away = true;
      _stop();
    } else if (state == AppLifecycleState.resumed && _away) {
      _away = false;
      unawaited(_refresh());
      unawaited(_watch());
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _poll?.cancel();
    _stop();
    unawaited(WakelockPlus.disable());
    _video.srcObject = null;
    unawaited(_video.dispose());
    super.dispose();
  }

  void _stop() {
    _run++;
    _frames?.cancel();
    unawaited(_connection?.close());
    _connection = null;
  }

  Future<void> _refresh() async {
    try {
      final room = await app.api.room(_room.id);
      if (!mounted) return;
      setState(() => _room = room);
      if (room.ended) {
        _poll?.cancel();
        _stop();
      }
    } on ApiError {
      return;
    }
  }

  Future<void> _loadFollowing() async {
    try {
      final following = await app.api.isFollowing(_room.hostId);
      if (mounted) setState(() => _following = following);
    } on ApiError {
      return;
    }
  }

  /// ดูและต่อใหม่ไปเรื่อย ๆ จนกว่าจะออกจากห้อง
  Future<void> _watch() async {
    final run = ++_run;
    bool stopped() => !mounted || run != _run;
    while (!stopped() && !_room.ended) {
      try {
        final access = await app.api.join(_room.id);
        if (stopped()) return;
        final connection = await watch(access, (stream) {
          if (!stopped()) _video.srcObject = stream;
        });
        if (stopped()) return await connection.close();
        _connection = connection;
        _countFrames(connection);
        await connection.lost;
        _frames?.cancel();
        await connection.close();
        if (stopped()) return;
        setState(() => _stalled = true);
      } catch (_) {
        // ผู้ไลฟ์อาจยังไม่ส่งภาพ หรือเน็ตหลุด
      }
      if (stopped()) return;
      setState(() => _playing = false);
      await Future<void>.delayed(const Duration(milliseconds: 1500));
    }
  }

  /// เมื่อผู้ไลฟ์หายไปกะทันหัน เซิร์ฟเวอร์ใช้เวลาราวครึ่งนาทีกว่าจะรู้ จึงดูจากภาพที่หยุดเดินแทน
  void _countFrames(Connection connection) {
    var last = 0, still = 0;
    _frames?.cancel();
    _frames = Timer.periodic(const Duration(seconds: 1), (timer) async {
      final int frames;
      try {
        frames = await decodedFrames(connection.peer);
      } catch (_) {
        return;
      }
      if (!mounted || !timer.isActive) return;
      still = frames == last ? still + 1 : 0;
      last = frames;
      if (still == 0 && frames > 0 && (!_playing || _stalled)) {
        setState(() {
          _playing = true;
          _stalled = false;
        });
      } else if (still == 4) {
        setState(() {
          _playing = false;
          if (frames > 0) _stalled = true;
        });
      }
    });
  }

  Future<void> _login() async {
    if (await requireLogin(context, purpose: 'แล้วกลับไปแชตและส่งของขวัญในห้องเดิม') && mounted) {
      setState(() {});
      unawaited(_loadFollowing());
    }
  }

  Future<void> _toggleFollow() async {
    if (app.me == null) return _login();
    final before = _following ?? false;
    setState(() => _following = null);
    var now = before;
    try {
      now = await app.api.follow(_room.hostId, !before);
    } on ApiError {
      // ปุ่มกลับไปสถานะเดิม กดใหม่ได้
    }
    if (mounted) setState(() => _following = now);
  }

  void _openGifts() => Sheet.show<void>(
    context,
    GiftSheet(
      roomId: _room.id,
      onLogin: () async {
        Navigator.pop(context);
        await _login();
      },
    ),
  );

  @override
  Widget build(BuildContext context) => Stage(
    children: [
      Positioned.fill(child: StageVideo(_video)),
      if (_room.ended)
        StageMessage(title: 'ไลฟ์นี้จบแล้ว', text: '${_room.hostName} · ${_room.title}', action: 'ดูห้องอื่น', onAction: () => Navigator.pop(context))
      else if (!_playing)
        StageMessage(text: _stalled || !_room.online ? 'สัญญาณผู้ไลฟ์หลุด รอสักครู่' : 'กำลังต่อภาพ'),
      if (!_room.ended)
        Positioned.fill(
          child: RoomFeed(
            roomId: _room.id,
            onGift: (_) {},
            onLogin: app.me == null ? _login : null,
            beside: _host ? null : RoundButton(Glyph.gift, label: 'เลือกของขวัญ', color: C.mango, iconColor: C.ink, size: 50, onPressed: _openGifts),
          ),
        ),
      StageTop(
        below: _room.ended ? null : Pill(height: 34, child: Text(_room.title, style: const TextStyle(fontSize: 14))),
        children: [
          Flexible(child: Pill(child: Text(_room.hostName))),
          if (!_host && !_room.ended)
            Pill(
              color: _following ?? false ? C.glass : C.coral,
              textColor: _following ?? false ? Colors.white : C.ink,
              onTap: _following == null ? null : _toggleFollow,
              child: Text(_following ?? false ? 'ติดตามแล้ว' : 'ติดตาม', style: const TextStyle(fontSize: 14)),
            ),
          const Spacer(),
          if (!_room.ended) ViewerCount(_room.viewers),
          RoundButton(Glyph.close, label: 'ออกจากห้อง', onPressed: () => Navigator.pop(context)),
        ],
      ),
    ],
  );
}
