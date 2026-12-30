import 'dart:async';

import 'package:flutter/services.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:material_ui/material_ui.dart';
import 'package:wakelock_plus/wakelock_plus.dart';

import '../api.dart';
import '../jpeg.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../webrtc.dart';
import '../widgets/common.dart';
import '../widgets/icons.dart';
import '../widgets/received_gifts.dart';
import '../widgets/room_feed.dart';
import '../widgets/stage.dart';

enum _Phase { setup, starting, live, ended }

/// เตรียมไลฟ์ ไลฟ์จากกล้องของเครื่อง และสรุปหลังจบ
class HostScreen extends StatefulWidget {
  const HostScreen({super.key});

  @override
  State<HostScreen> createState() => _HostScreenState();
}

class _HostScreenState extends State<HostScreen> with WidgetsBindingObserver {
  static const _coverEvery = Duration(seconds: 20);

  final _preview = RTCVideoRenderer();
  late final Future<void> _previewReady = _preview.initialize();

  /// ห้องที่ค้างไลฟ์อยู่จากครั้งก่อน ไลฟ์ต่อในห้องเดิม
  final Room? _resume = app.me?.liveRoom;
  late final _title = TextEditingController(text: _resume?.title);
  late String _category = _resume?.category ?? categories.first;
  final _giftCount = ValueNotifier(0);

  MediaStream? _media;
  Connection? _connection;
  _Phase _phase = _Phase.setup;
  Room? _room;
  String? _draft;

  /// รูปที่เพิ่งเลือก และเซิร์ฟเวอร์มีรูปที่เลือกไว้อยู่แล้วหรือไม่
  Uint8List? _cover;
  late bool _coverSaved = _resume?.coverCustom ?? false;
  bool _opening = false, _front = true, _mic = true, _camera = true, _connected = false, _away = false;
  String? _error;
  List<Supporter> _supporters = const [];
  Timer? _clock, _poll, _covers;
  bool _gone = false;

  bool get _allowed => app.me?.canHost ?? false;
  bool get _onObs => _resume?.obs ?? false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    if (_allowed && !_onObs) unawaited(_openCamera());
  }

  @override
  void dispose() {
    _gone = true;
    WidgetsBinding.instance.removeObserver(this);
    _stopTimers();
    unawaited(_connection?.close());
    unawaited(_closeCamera());
    unawaited(_previewReady.then((_) => _preview.dispose()));
    _title.dispose();
    _giftCount.dispose();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    // ระบบไม่ให้ใช้กล้องเมื่อแอปอยู่เบื้องหลัง พอกลับมาต้องเปิดกล้องใหม่ ผู้ชมเห็นว่าสัญญาณหลุดระหว่างนั้น
    if (state == AppLifecycleState.paused) {
      _away = true;
    } else if (state == AppLifecycleState.resumed && _away) {
      _away = false;
      if (_media != null) unawaited(_replaceCamera(front: _front));
    }
  }

  void _stopTimers() {
    for (final timer in [_clock, _poll, _covers]) {
      timer?.cancel();
    }
    unawaited(WakelockPlus.disable());
  }

  Map<String, dynamic> _videoFor(bool front) => {
    'facingMode': front ? 'user' : 'environment',
    'width': {'ideal': 1280},
    'height': {'ideal': 720},
    'frameRate': {'ideal': 30, 'max': 30},
  };

  Future<void> _openCamera() async {
    if (_opening) return;
    setState(() {
      _opening = true;
      _error = null;
    });
    try {
      await prepareAudio(hosting: true);
      await _previewReady;
      final media = await navigator.mediaDevices.getUserMedia({
        'video': _videoFor(_front),
        'audio': {'echoCancellation': true, 'noiseSuppression': true, 'autoGainControl': true},
      });
      if (_gone) return await _release(media);
      setState(() => _media = media);
      _preview.srcObject = media;
    } catch (e) {
      debugPrint('เปิดกล้องไม่ได้: $e');
      if (!_gone) setState(() => _error = 'เปิดกล้องหรือไมค์ไม่ได้ อนุญาตกล้องและไมค์ให้ Live ในการตั้งค่าเครื่อง แล้วลองใหม่');
    } finally {
      if (!_gone) setState(() => _opening = false);
    }
  }

  Future<void> _release(MediaStream media) async {
    for (final track in media.getTracks()) {
      await track.stop();
    }
    await media.dispose();
  }

  Future<void> _closeCamera() async {
    final media = _media;
    _media = null;
    if (media != null) await _release(media);
  }

  bool _swapping = false;

  /// เปิดกล้องใหม่แล้วแทนที่ภาพเดิมในสายที่ส่งอยู่ เสียงไม่สะดุด
  Future<void> _replaceCamera({required bool front}) async {
    final media = _media;
    if (media == null || _swapping) return;
    _swapping = true;
    try {
      // มือถือหลายรุ่นเปิดสองกล้องพร้อมกันไม่ได้ จึงต้องปิดตัวเดิมก่อน
      for (final old in media.getVideoTracks()) {
        await old.stop();
        await media.removeTrack(old);
      }
      final fresh = await navigator.mediaDevices.getUserMedia({'video': _videoFor(front), 'audio': false});
      final track = fresh.getVideoTracks().first;
      if (_gone || _media != media) return await _release(fresh);
      track.enabled = _camera;
      await media.addTrack(track);
      _preview.srcObject = media;
      for (final transceiver in await _connection?.peer.getTransceivers() ?? const <RTCRtpTransceiver>[]) {
        // ผู้ส่งภาพคือตัวที่ไม่ใช่เสียง หลังปิดกล้องเดิม track อาจว่าง
        if (transceiver.sender.track?.kind != 'audio') await transceiver.sender.replaceTrack(track);
      }
      if (!_gone) setState(() => _front = front);
    } catch (e) {
      debugPrint('เปลี่ยนกล้องไม่ได้: $e');
      if (!_gone) setState(() => _error = 'เปิดกล้องไม่ได้ กดสลับกล้องเพื่อลองใหม่');
    } finally {
      _swapping = false;
    }
  }

  void _toggle(String kind) {
    final on = kind == 'audio' ? !_mic : !_camera;
    for (final track in _media?.getTracks() ?? const <MediaStreamTrack>[]) {
      if (track.kind == kind) track.enabled = on;
    }
    setState(() => kind == 'audio' ? _mic = on : _camera = on);
  }

  Future<void> _pickCover() async {
    try {
      final jpeg = await pickPhoto(size: 960);
      if (jpeg == null || _gone) return;
      setState(() {
        _cover = jpeg;
        _error = null;
      });
    } catch (e) {
      if (!_gone) setState(() => _error = errorText(e));
    }
  }

  Future<void> _start() async {
    if (_title.text.trim().isEmpty) return setState(() => _error = 'ใส่ชื่อห้องก่อน');
    FocusScope.of(context).unfocus();
    setState(() {
      _phase = _Phase.starting;
      _error = null;
    });
    try {
      final id = _resume?.id ?? (_draft ??= await app.api.createRoom(_title.text, _category));
      final cover = _cover;
      if (cover != null) {
        await app.api.sendCover(id, cover, custom: true);
        _coverSaved = true;
      } else if (_removeCover) {
        await app.api.removeCover(id);
        _removeCover = false;
      }
      await _connect(id);
      final room = await app.api.room(id);
      if (_gone) return;
      setState(() {
        _room = room;
        _phase = _Phase.live;
      });
      _onAir(id);
    } catch (e) {
      await _connection?.close();
      _connection = null;
      if (_gone) return;
      setState(() {
        _error = errorText(e);
        _phase = _Phase.setup;
      });
    }
  }

  bool _removeCover = false;
  bool get _customCover => _cover != null || _coverSaved;

  /// วิธีส่งภาพที่ใช้ได้กับเครื่องนี้ ต่อใหม่ครั้งหน้าเริ่มจากวิธีเดิม
  VideoPlan _plan = VideoPlan.vp8;

  /// เซิร์ฟเวอร์รับไลฟ์ที่มีแต่เสียงได้ จึงต้องตรวจเองว่าภาพออกจากเครื่องแล้วก่อนบอกว่าไลฟ์สำเร็จ
  Future<Connection> _publish(String id) async {
    const tries = 3;
    for (var i = 1; ; i++) {
      final connection = await publish(await app.api.start(id), _media!, plan: _plan);
      if (_gone || _away || _phase == _Phase.ended) return connection;
      final ({VideoFault? fault, String detail}) check;
      try {
        check = await checkVideo(connection);
      } catch (_) {
        await connection.close();
        rethrow;
      }
      if (check.fault == null || _gone || _away || _phase == _Phase.ended) return connection;
      final codec = _plan.codec;
      if (check.fault == VideoFault.encoder) _plan = VideoPlan.values[(_plan.index + 1) % VideoPlan.values.length];
      await connection.close();
      if (i == tries) throw ApiError(0, 'เสียงส่งได้ แต่ภาพจากกล้องส่งไม่ออก ปิดแอปอื่นที่ใช้กล้องแล้วลองใหม่ ถ้ายังไม่ได้ให้ถ่ายหน้าจอนี้ส่งมา ($codec ${check.detail})');
      if (check.fault == VideoFault.camera) await _replaceCamera(front: _front);
    }
  }

  Future<void> _connect(String id) async {
    final connection = await _publish(id);
    if (_gone || _phase == _Phase.ended) return connection.close();
    _connection = connection;
    void update() {
      if (!_gone && _connection == connection) setState(() => _connected = connection.connected.value);
    }

    connection.connected.addListener(update);
    update();
    unawaited(
      connection.lost.then((_) async {
        if (_gone || _connection != connection || _phase == _Phase.ended) return;
        await connection.close();
        await _reconnect(id);
      }),
    );
  }

  Future<void> _reconnect(String id) async {
    while (!_gone && _phase == _Phase.live) {
      try {
        return await _connect(id);
      } catch (e) {
        // ห้องถูกปิดหรือหมดสิทธิ์แล้ว ต่อใหม่ไปก็ไม่สำเร็จ
        if (e is ApiError && const [401, 403, 404, 409].contains(e.status)) return _finish();
        await Future<void>.delayed(const Duration(seconds: 2));
      }
    }
  }

  void _onAir(String id) {
    unawaited(WakelockPlus.enable());
    _clock = Timer.periodic(const Duration(seconds: 1), (_) => setState(() {}));
    _poll = Timer.periodic(const Duration(seconds: 5), (_) async {
      try {
        final room = await app.api.room(id);
        if (_gone || _phase != _Phase.live) return;
        setState(() => _room = room);
        if (room.ended) _finish();
      } on ApiError {
        return;
      }
    });
    // ถ้าไม่ได้เลือกรูปหน้าปก ส่งภาพจากกล้องเป็นระยะ หยุดเมื่อปิดกล้องเพราะภาพจะเป็นสีดำ
    if (_customCover) return;
    Future<void> send() async {
      final track = _media?.getVideoTracks().firstOrNull;
      if (track == null || !_camera || _away || _phase != _Phase.live) return;
      try {
        final jpeg = await toJpeg((await track.captureFrame()).asUint8List(), size: 640);
        if (jpeg != null) await app.api.sendCover(id, jpeg, custom: false);
      } catch (e) {
        debugPrint('ส่งภาพปกไม่ได้: $e');
      }
    }

    _covers = Timer.periodic(_coverEvery, (_) => send());
    unawaited(Future<void>.delayed(const Duration(seconds: 2), send));
  }

  void _finish() {
    if (_gone || _phase == _Phase.ended) return;
    _stopTimers();
    unawaited(_connection?.close());
    _connection = null;
    _preview.srcObject = null;
    unawaited(_closeCamera());
    setState(() => _phase = _Phase.ended);
    unawaited(_loadSummary());
  }

  Future<void> _loadSummary() async {
    try {
      final id = _room!.id;
      final (room, supporters) = await (app.api.room(id), app.api.supporters(id)).wait;
      if (_gone) return;
      setState(() {
        _room = room;
        _supporters = supporters;
      });
    } catch (e) {
      debugPrint('โหลดสรุปไม่ได้: $e');
    }
  }

  /// ถามก่อนจบ เพราะผู้ชมทุกคนจะออกจากห้อง
  Future<void> _confirmEnd() async {
    final sure = await Sheet.show<bool>(
      context,
      Builder(
        builder: (context) => Sheet(
          title: 'จบไลฟ์ตอนนี้ไหม',
          children: [
            const Text('ผู้ชมทุกคนจะออกจากห้องทันที', style: TextStyle(color: C.muted)),
            Row(
              spacing: 8,
              children: [
                Expanded(
                  child: FilledButton(style: secondaryButton, onPressed: () => Navigator.pop(context), child: const Text('ไลฟ์ต่อ')),
                ),
                Expanded(
                  child: FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('จบไลฟ์')),
                ),
              ],
            ),
          ],
        ),
      ),
    );
    if (sure ?? false) await _end((_room ?? _resume)!.id);
  }

  Future<void> _end(String id) async {
    try {
      final room = await app.api.endRoom(id);
      if (_gone) return;
      _room = room;
      _finish();
    } catch (e) {
      if (!_gone) setState(() => _error = errorText(e));
    }
  }

  Future<void> _again() async {
    // ห้องที่เพิ่งจบยังค้างอยู่ในบัญชีจนกว่าจะโหลดใหม่
    await app.refresh();
    if (mounted) await Navigator.pushReplacement(context, MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => const HostScreen()));
  }

  @override
  Widget build(BuildContext context) => PopScope(
    canPop: _phase != _Phase.live && _phase != _Phase.starting,
    onPopInvokedWithResult: (popped, _) {
      if (!popped && _phase == _Phase.live) unawaited(_confirmEnd());
    },
    child: _phase == _Phase.ended
        ? _summary(context)
        : !_allowed
        ? _notice('บัญชีนี้ยังไม่มีสิทธิ์ไลฟ์', 'ผู้ดูแลระบบต้องเปิดสิทธิ์ให้ก่อน ระหว่างนี้ยังดูไลฟ์ แชต และส่งของขวัญได้ตามปกติ')
        : _onObs
        ? _notice('กำลังไลฟ์ผ่าน OBS', 'คุมไลฟ์นี้ได้จากหน้าเว็บ หรือจบไลฟ์ก่อนแล้วเริ่มใหม่ด้วยกล้องของเครื่องนี้', action: 'จบไลฟ์', onAction: _confirmEnd)
        : _stage(context),
  );

  Widget _notice(String title, String text, {String? action, VoidCallback? onAction}) => Scaffold(
    appBar: AppBar(),
    body: Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Empty(title: title, text: text, action: action, onAction: onAction),
          if (_error != null) ErrorLine(_error!),
        ],
      ),
    ),
  );

  Widget _stage(BuildContext context) => Stage(
    children: [
      if (_media != null) Positioned.fill(child: StageVideo(_preview, mirror: _front)),
      if (_phase == _Phase.live) ..._live(context) else ..._setup(context),
    ],
  );

  List<Widget> _setup(BuildContext context) {
    final starting = _phase == _Phase.starting;
    final media = MediaQuery.of(context);
    return [
      StageTop(
        children: [
          Pill(child: Text(_resume == null ? 'เตรียมไลฟ์' : 'ไลฟ์ค้างอยู่', style: const TextStyle(fontSize: 18))),
          const Spacer(),
          RoundButton(
            Glyph.flip,
            label: 'สลับกล้อง',
            onPressed: _media == null || starting ? null : () => _replaceCamera(front: !_front),
          ),
          RoundButton(Glyph.close, label: 'ยกเลิก', onPressed: starting ? null : () => Navigator.pop(context)),
        ],
      ),
      Positioned(
        left: 0,
        right: 0,
        bottom: 0,
        child: Container(
          constraints: BoxConstraints(maxHeight: media.size.height * 0.75),
          decoration: const BoxDecoration(
            color: C.ground,
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          child: SingleChildScrollView(
            padding: EdgeInsets.fromLTRB(20, 20, 20, 20 + (media.viewInsets.bottom > 0 ? media.viewInsets.bottom : media.viewPadding.bottom)),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              spacing: 14,
              children: [
                Field(
                  'ชื่อห้อง',
                  child: TextField(
                    controller: _title,
                    maxLength: maxTitleLength,
                    enabled: _resume == null && !starting,
                    decoration: const InputDecoration(counterText: ''),
                    onChanged: (_) => _draft = null,
                  ),
                ),
                if (_resume == null)
                  Wrap(
                    spacing: 8,
                    runSpacing: 8,
                    children: [
                      for (final c in categories)
                        Choice(
                          c,
                          selected: c == _category,
                          onTap: starting
                              ? null
                              : () => setState(() {
                                  _category = c;
                                  _draft = null;
                                }),
                        ),
                    ],
                  ),
                _coverRow(starting),
                if (_error != null) ErrorLine(_error!),
                if (_media == null)
                  FilledButton(onPressed: _opening ? null : _openCamera, child: Text(_opening ? 'กำลังเปิดกล้อง' : 'เปิดกล้องและไมค์'))
                else
                  FilledButton(onPressed: starting ? null : _start, child: Text(starting ? 'กำลังเริ่ม' : (_resume == null ? 'เริ่มไลฟ์' : 'ไลฟ์ต่อ'))),
              ],
            ),
          ),
        ),
      ),
    ];
  }

  Widget _coverRow(bool starting) => Row(
    spacing: 12,
    children: [
      Semantics(
        button: true,
        label: _customCover ? 'เปลี่ยนรูปหน้าปก' : 'เพิ่มรูปหน้าปก',
        child: Material(
          color: C.panel,
          shape: RoundedRectangleBorder(
            side: const BorderSide(color: C.edge),
            borderRadius: BorderRadius.circular(10),
          ),
          clipBehavior: Clip.antiAlias,
          child: InkWell(
            onTap: starting ? null : _pickCover,
            child: SizedBox(
              width: 64,
              height: 69,
              child: _cover != null
                  ? Image.memory(_cover!, fit: BoxFit.cover, excludeFromSemantics: true)
                  : _coverSaved && _resume?.coverPath != null
                  ? ServerImage(_resume!.coverPath!, fit: BoxFit.cover)
                  : const Center(
                      child: ExcludeSemantics(child: Text('+', style: TextStyle(fontSize: 28))),
                    ),
            ),
          ),
        ),
      ),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text('รูปหน้าปก', style: TextStyle(fontWeight: FontWeight.w700)),
            Text(_customCover ? 'แสดงบนหน้าแรกระหว่างไลฟ์' : 'ถ้าไม่เพิ่ม จะใช้ภาพจากไลฟ์', style: Theme.of(context).textTheme.bodySmall),
          ],
        ),
      ),
      if (_customCover)
        TextButton(
          onPressed: starting
              ? null
              : () => setState(() {
                  _removeCover = _coverSaved;
                  _coverSaved = false;
                  _cover = null;
                }),
          child: const Text('ลบรูป'),
        ),
    ],
  );

  List<Widget> _live(BuildContext context) {
    final room = _room!;
    return [
      Positioned.fill(
        child: RoomFeed(
          roomId: room.id,
          onGift: (gift) {
            _giftCount.value++;
            if (gift.roomDiamonds > _diamonds) setState(() => _diamonds = gift.roomDiamonds);
          },
          below: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            spacing: 8,
            children: [
              if (_error != null) Pill(height: 34, child: Text(_error!)),
              Row(
                spacing: 8,
                children: [
                  _control(_mic ? 'ปิดไมค์' : 'เปิดไมค์', () => _toggle('audio'), on: _mic),
                  _control(_camera ? 'ปิดกล้อง' : 'เปิดกล้อง', () => _toggle('video'), on: _camera),
                  _control('สลับกล้อง', () {
                    setState(() => _error = null);
                    _replaceCamera(front: !_front);
                  }),
                ],
              ),
            ],
          ),
        ),
      ),
      StageTop(
        below: Pill(
          onTap: () => Sheet.show<void>(
            context,
            Sheet(
              title: 'ของขวัญที่ได้รับ',
              children: [ReceivedGifts(room.id, count: _giftCount)],
            ),
          ),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            spacing: 6,
            children: [
              const GlyphIcon(Glyph.gift, size: 18),
              Text('${number(room.diamonds > _diamonds ? room.diamonds : _diamonds)} เพชร  ดูของขวัญ', style: const TextStyle(fontSize: 14)),
            ],
          ),
        ),
        children: [
          Pill(
            color: C.coral,
            textColor: C.ink,
            child: Text(
              _connected ? 'ไลฟ์ ${clock(DateTime.now().difference(room.startedAt ?? DateTime.now()))}' : 'กำลังต่อสัญญาณ',
              style: const TextStyle(fontWeight: FontWeight.w700, fontFeatures: [FontFeature.tabularFigures()]),
            ),
          ),
          ViewerCount(room.viewers),
          const Spacer(),
          Pill(onTap: _confirmEnd, child: const Text('จบไลฟ์')),
        ],
      ),
    ];
  }

  /// ยอดล่าสุดจากสายสด ซึ่งมาก่อนการถามเป็นระยะ
  int _diamonds = 0;

  Widget _control(String label, VoidCallback onPressed, {bool on = true}) => Expanded(
    child: FilledButton(
      style: FilledButton.styleFrom(padding: const EdgeInsets.symmetric(horizontal: 4), backgroundColor: on ? C.control : Colors.white, foregroundColor: on ? Colors.white : C.ink),
      onPressed: onPressed,
      child: FittedBox(child: Text(label)),
    ),
  );

  Widget _summary(BuildContext context) {
    final room = _room!;
    final heading = Theme.of(context).textTheme.titleLarge;
    return Scaffold(
      body: SafeArea(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  Text('จบไลฟ์แล้ว', style: Theme.of(context).textTheme.headlineMedium),
                  Text(room.title, style: const TextStyle(color: C.muted)),
                  const SizedBox(height: 18),
                  StatRow('เวลาไลฟ์', room.startedAt == null ? '00:00' : clock((room.endedAt ?? DateTime.now()).difference(room.startedAt!))),
                  StatRow('ผู้ชมพร้อมกันสูงสุด', '${number(room.peakViewers)} คน'),
                  StatRow('เพชรที่ได้รับ', number(room.diamonds)),
                  if (_supporters.isNotEmpty) ...[
                    const SizedBox(height: 18),
                    Text('ผู้สนับสนุนสูงสุด', style: heading),
                    for (final s in _supporters) StatRow(s.name, '${number(s.coins)} เหรียญ', leading: Avatar(s.name, image: s.avatar, size: 32)),
                  ],
                  if (room.diamonds > 0) ...[const SizedBox(height: 18), Text('ของขวัญที่ได้รับ', style: heading), ReceivedGifts(room.id)],
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 16),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                spacing: 18,
                children: [
                  FilledButton(onPressed: _again, child: const Text('ไลฟ์อีกครั้ง')),
                  FilledButton(style: secondaryButton, onPressed: () => Navigator.pop(context), child: const Text('กลับหน้ารวม')),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
