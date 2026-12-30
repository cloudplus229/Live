import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import 'host.dart';
import 'login.dart';
import 'profile.dart';
import 'watch.dart';

/// โครงหลัก แถบล่างมีหน้าแรก ปุ่มเริ่มไลฟ์ และโปรไฟล์
class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  bool _profile = false;

  Future<void> _openProfile() async {
    if (await requireLogin(context) && mounted) {
      setState(() => _profile = true);
      unawaited(app.refresh());
    }
  }

  Future<void> _goLive() async {
    if (!await requireLogin(context) || !mounted) return;
    await Navigator.push(context, MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => const HostScreen()));
    unawaited(app.refresh());
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: app,
    builder: (context, _) {
      final me = app.me;
      final profile = _profile && me != null;
      return PopScope(
        canPop: !profile,
        onPopInvokedWithResult: (popped, _) => popped ? null : setState(() => _profile = false),
        child: Scaffold(
          body: SafeArea(bottom: false, child: profile ? ProfileView(me) : HomeView(onLive: _goLive)),
          bottomNavigationBar: DecoratedBox(
            decoration: const BoxDecoration(
              color: C.ground,
              border: Border(top: BorderSide(color: C.line)),
            ),
            child: SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 6),
                child: Row(
                  children: [
                    Expanded(
                      child: _Tab(Icons.home_outlined, 'หน้าแรก', selected: !profile, onTap: () => setState(() => _profile = false)),
                    ),
                    RoundButton(Icons.videocam_outlined, label: 'เริ่มไลฟ์', color: C.coral, iconColor: C.ink, size: 58, onPressed: _goLive),
                    Expanded(
                      child: _Tab(Icons.person_outline_rounded, me == null ? 'เข้าสู่ระบบ' : 'โปรไฟล์', selected: profile, onTap: _openProfile),
                    ),
                  ],
                ),
              ),
            ),
          ),
        ),
      );
    },
  );
}

class _Tab extends StatelessWidget {
  const _Tab(this.icon, this.label, {required this.selected, required this.onTap});
  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final color = selected ? C.coralText : C.muted;
    return Semantics(
      selected: selected,
      button: true,
      child: InkResponse(
        onTap: onTap,
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(icon, color: color),
            Text(label, style: TextStyle(color: color, fontSize: 13)),
          ],
        ),
      ),
    );
  }
}

class HomeView extends StatefulWidget {
  const HomeView({super.key, required this.onLive});
  final VoidCallback onLive;

  @override
  State<HomeView> createState() => _HomeViewState();
}

class _HomeViewState extends State<HomeView> with WidgetsBindingObserver {
  static const _every = Duration(seconds: 5);
  bool _following = false;
  String? _category;
  List<Room>? _rooms;
  String? _error;
  Timer? _timer;

  /// เลขของคำขอล่าสุด คำตอบของแท็บเก่าที่มาช้าจะถูกทิ้ง
  int _request = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    _start();
  }

  void _start() {
    _load();
    _timer = Timer.periodic(_every, (_) {
      // ไม่โหลดเมื่อมีหน้าอื่นเปิดทับอยู่
      if (ModalRoute.of(context)?.isCurrent ?? true) _load();
    });
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _timer?.cancel();
    if (state == AppLifecycleState.resumed) _start();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _timer?.cancel();
    super.dispose();
  }

  bool get _guest => _following && app.me == null;

  Future<void> _load() async {
    if (_guest) return;
    final request = ++_request;
    try {
      final rooms = await app.api.rooms(category: _following ? null : _category, following: _following);
      if (!mounted || request != _request) return;
      setState(() {
        _rooms = rooms;
        _error = null;
      });
    } catch (e) {
      if (mounted && request == _request) setState(() => _error = errorText(e));
    }
  }

  void _show({required bool following, String? category}) {
    setState(() {
      _following = following;
      _category = category;
      _rooms = null;
      _error = null;
    });
    _load();
  }

  Future<void> _open(Room room) async {
    await Navigator.push(context, MaterialPageRoute<void>(builder: (_) => WatchScreen(room)));
    if (mounted) unawaited(_load());
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: 6),
        child: Row(crossAxisAlignment: CrossAxisAlignment.center, children: [_tab('กำลังติดตาม', following: true), _tab('ทั้งหมด', following: false)]),
      ),
      if (!_following)
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.symmetric(horizontal: 10),
          child: Row(
            spacing: 4,
            children: [
              for (final c in <String?>[null, ...categories])
                Choice(
                  c ?? 'ทุกหมวด',
                  selected: c == _category,
                  idle: Colors.transparent,
                  onTap: () => _show(following: false, category: c),
                ),
            ],
          ),
        ),
      Expanded(
        child: RefreshIndicator(onRefresh: _load, child: _content()),
      ),
    ],
  );

  Widget _tab(String label, {required bool following}) {
    final selected = following == _following;
    return Semantics(
      selected: selected,
      child: TextButton(
        onPressed: () => _show(following: following),
        style: TextButton.styleFrom(
          foregroundColor: selected ? C.coralText : C.text,
          textStyle: TextStyle(fontFamily: 'Anuphan', fontSize: selected ? 20 : 17, fontWeight: selected ? FontWeight.w700 : FontWeight.w600),
        ),
        child: Text(label),
      ),
    );
  }

  /// เลื่อนได้เสมอ จะได้ดึงลงเพื่อโหลดใหม่ได้แม้หน้าว่าง
  Widget _filled(Widget child) => CustomScrollView(
    physics: const AlwaysScrollableScrollPhysics(),
    slivers: [SliverFillRemaining(hasScrollBody: false, child: child)],
  );

  Widget _content() {
    if (_guest) {
      return _filled(
        Empty(
          title: 'ดูไลฟ์ของคนที่ติดตาม',
          text: 'เข้าสู่ระบบแล้วกดติดตามผู้ไลฟ์ที่ชอบ',
          action: 'เข้าสู่ระบบ',
          onAction: () async {
            if (await requireLogin(context) && mounted) unawaited(_load());
          },
        ),
      );
    }
    final rooms = _rooms;
    if (rooms == null) {
      return _filled(_error == null ? const Center(child: CircularProgressIndicator()) : Empty(title: 'โหลดไม่ได้', text: _error!, action: 'ลองใหม่', onAction: _load));
    }
    if (rooms.isEmpty) {
      return _filled(
        _following
            ? const Empty(title: 'ยังไม่มีคนที่ติดตามกำลังไลฟ์', text: 'กดติดตามในห้องไลฟ์ แล้วจะเห็นที่นี่เมื่อเขาไลฟ์')
            : Empty(title: 'ยังไม่มีใครไลฟ์', text: 'เริ่มไลฟ์เป็นคนแรกได้เลย', action: 'เริ่มไลฟ์ของฉัน', onAction: widget.onLive),
      );
    }
    return CustomScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(16, 4, 16, 8),
          sliver: SliverToBoxAdapter(
            child: Text('ออนไลน์ ${number(rooms.length)} ห้อง', textAlign: TextAlign.right, style: const TextStyle(fontSize: 14)),
          ),
        ),
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(10, 0, 10, 16),
          sliver: SliverGrid.builder(
            gridDelegate: const SliverGridDelegateWithMaxCrossAxisExtent(maxCrossAxisExtent: 260, mainAxisSpacing: 6, crossAxisSpacing: 6, childAspectRatio: 0.82),
            itemCount: rooms.length,
            itemBuilder: (_, i) => RoomCard(rooms[i], onTap: () => _open(rooms[i])),
          ),
        ),
      ],
    );
  }
}

class RoomCard extends StatelessWidget {
  const RoomCard(this.room, {super.key, required this.onTap});
  final Room room;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final letter = ColoredBox(
      color: C.sky,
      child: Center(
        child: Text(
          initial(room.hostName),
          style: const TextStyle(fontSize: 56, height: 1.2, fontWeight: FontWeight.w700, color: C.ink),
        ),
      ),
    );
    final noCover = room.hostAvatar == null ? letter : ServerImage(room.hostAvatar!, fit: BoxFit.cover, fallback: letter);
    return Material(
      color: C.panel,
      borderRadius: BorderRadius.circular(8),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Expanded(
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (room.coverPath case final cover?) ServerImage(cover, fit: BoxFit.cover, fallback: noCover) else noCover,
                  const DecoratedBox(
                    decoration: BoxDecoration(
                      gradient: LinearGradient(
                        begin: Alignment.topCenter,
                        end: Alignment.bottomCenter,
                        colors: [Color(0x99120A26), Color(0x00120A26), Color(0x00120A26), Color(0xCC120A26)],
                        stops: [0, 0.34, 0.5, 1],
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(8),
                    child: DefaultTextStyle.merge(
                      style: const TextStyle(color: Colors.white, fontSize: 13, fontWeight: FontWeight.w600),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            spacing: 6,
                            children: [
                              Avatar(room.hostName, image: room.hostAvatar, size: 28, ring: true),
                              Expanded(child: Text(room.hostName, maxLines: 1, overflow: TextOverflow.ellipsis)),
                              const Icon(Icons.visibility_outlined, size: 15, color: Colors.white),
                              Text(number(room.viewers), semanticsLabel: 'ผู้ชม ${number(room.viewers)} คน'),
                            ],
                          ),
                          const Spacer(),
                          Text(
                            room.title,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(fontSize: 16, height: 1.4, fontWeight: FontWeight.w700),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
              child: Row(
                spacing: 5,
                children: [
                  const Icon(Icons.diamond_outlined, size: 15, color: C.gem),
                  Text(
                    number(room.diamonds),
                    semanticsLabel: '${number(room.diamonds)} เพชร',
                    style: const TextStyle(fontSize: 14, color: C.gem, fontWeight: FontWeight.w600),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
