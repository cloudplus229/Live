import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../navigation.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/carousel.dart';
import '../widgets/common.dart';
import '../widgets/icons.dart';
import '../widgets/room_card.dart';
import '../widgets/tab_bar.dart';
import 'level.dart';
import 'login.dart';
import 'profile.dart';
import 'search.dart';
import 'timeline.dart';
import 'watch.dart';

/// โครงหลัก แต่ละแท็บสร้างเมื่อเปิดครั้งแรก แล้วคงอยู่เพื่อไม่ให้ตำแหน่งที่เลื่อนไว้หาย
class MainScreen extends StatefulWidget {
  const MainScreen({super.key});

  @override
  State<MainScreen> createState() => _MainScreenState();
}

class _MainScreenState extends State<MainScreen> {
  final _opened = {MainTab.home};

  @override
  void initState() {
    super.initState();
    // เปลี่ยนเว็บที่ต่ออยู่แล้วเริ่มที่หน้าแรกเสมอ
    mainTab.value = MainTab.home;
  }

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: Listenable.merge([app, mainTab]),
    builder: (context, _) {
      final me = app.me;
      // ออกจากระบบหรือเซสชันหมดอายุขณะอยู่ในแท็บที่ต้องเข้าสู่ระบบ
      final tab = me == null && mainTab.value.index >= MainTab.level.index ? MainTab.home : mainTab.value;
      _opened.add(tab);
      return PopScope(
        canPop: tab == MainTab.home,
        onPopInvokedWithResult: (popped, _) => popped ? null : mainTab.value = MainTab.home,
        child: Scaffold(
          body: SafeArea(
            bottom: false,
            child: IndexedStack(
              index: tab.index,
              sizing: StackFit.expand,
              children: [
                const HomeView(),
                if (_opened.contains(MainTab.timeline)) const TimelineView() else const SizedBox.shrink(),
                if (tab == MainTab.level) LevelView(me!) else const SizedBox.shrink(),
                if (tab == MainTab.me) ProfileView(me!) else const SizedBox.shrink(),
              ],
            ),
          ),
          bottomNavigationBar: MainTabBar(current: tab),
        ),
      );
    },
  );
}

enum _Filter {
  all('ทั้งหมด'),
  following('กำลังติดตาม'),
  pk('PK');

  const _Filter(this.label);
  final String label;
}

class HomeView extends StatefulWidget {
  const HomeView({super.key});

  @override
  State<HomeView> createState() => _HomeViewState();
}

class _HomeViewState extends State<HomeView> with WidgetsBindingObserver {
  static const _every = Duration(seconds: 5);
  _Filter _filter = _Filter.all;
  String? _category;
  List<Room>? _rooms;
  List<PromoBanner> _banners = const [];

  /// จำนวนคนที่ติดตามและกำลังไลฟ์ แสดงเป็นจุดที่กระดิ่ง
  int _followed = 0;
  String? _error;
  Timer? _timer;

  /// เลขของคำขอล่าสุด คำตอบของแท็บเก่าที่มาช้าจะถูกทิ้ง
  int _request = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    mainTab.addListener(_onTab);
    _start();
  }

  void _start() {
    _refresh();
    _timer = Timer.periodic(_every, (_) {
      // ไม่โหลดเมื่อมีหน้าอื่นเปิดทับอยู่
      if (mainTab.value == MainTab.home && (ModalRoute.of(context)?.isCurrent ?? true)) _load();
    });
  }

  void _onTab() {
    if (mainTab.value == MainTab.home) _refresh();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _timer?.cancel();
    if (state == AppLifecycleState.resumed) _start();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    mainTab.removeListener(_onTab);
    _timer?.cancel();
    super.dispose();
  }

  bool get _guest => _filter == _Filter.following && app.me == null;

  Future<void> _refresh() => Future.wait([_load(), _loadBanners()]);

  Future<void> _loadBanners() async {
    try {
      final banners = await app.api.banners();
      if (mounted) setState(() => _banners = banners);
    } on ApiError {
      // แบนเนอร์เป็นของประกอบ ถ้าโหลดไม่ได้ใช้แบนเนอร์ในตัว
    }
  }

  Future<void> _load() async {
    final request = ++_request;
    final filter = _filter;
    try {
      final followed = app.me == null ? const <Room>[] : await app.api.rooms(following: true);
      final rooms = switch (filter) {
        _Filter.all => await app.api.rooms(category: _category),
        _Filter.following => followed,
        _Filter.pk => const <Room>[],
      };
      if (!mounted || request != _request) return;
      setState(() {
        _followed = followed.length;
        _rooms = rooms;
        _error = null;
      });
    } catch (e) {
      if (mounted && request == _request) setState(() => _error = errorText(e));
    }
  }

  void _show(_Filter filter, [String? category]) {
    setState(() {
      _filter = filter;
      _category = category;
      _rooms = null;
      _error = null;
    });
    _load();
  }

  Future<void> _open(Room room) async {
    await openPage(context, WatchScreen(room));
    if (mounted) unawaited(_load());
  }

  void _openBanner(String link) {
    final uri = Uri.parse(link);
    if (!link.startsWith('/') || uri.path != '/') return unawaited(openLink(context, link));
    final category = uri.queryParameters['category'];
    _show(switch (uri.queryParameters['tab']) {
      'following' => _Filter.following,
      'pk' => _Filter.pk,
      _ => _Filter.all,
    }, categories.contains(category) ? category : null);
  }

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: _refresh,
    child: CustomScrollView(
      // เลื่อนได้เสมอ จะได้ดึงลงเพื่อโหลดใหม่ได้แม้หน้าว่าง
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        SliverPadding(
          padding: const EdgeInsets.fromLTRB(10, 0, 10, 6),
          sliver: SliverList.list(children: [_header(), const SizedBox(height: 10), _carousel()]),
        ),
        SliverPersistentHeader(
          pinned: true,
          delegate: _Pinned(height: _filter == _Filter.all ? 104 : 60, child: _filters()),
        ),
        ..._content(),
      ],
    ),
  );

  Widget _header() => SizedBox(
    height: 56,
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Stack(
          children: [
            RoundButton(
              Glyph.bell,
              iconSize: 26,
              label: _followed > 0 ? 'คนที่ติดตามกำลังไลฟ์ $_followed คน' : 'คนที่ติดตามกำลังไลฟ์',
              color: Colors.transparent,
              iconColor: C.text,
              onPressed: () => _show(_Filter.following),
            ),
            if (_followed > 0)
              Positioned(
                top: 8,
                right: 8,
                child: IgnorePointer(
                  child: Container(
                    width: 11,
                    height: 11,
                    decoration: BoxDecoration(
                      color: C.danger,
                      shape: BoxShape.circle,
                      border: Border.all(color: C.ground, width: 2),
                    ),
                  ),
                ),
              ),
          ],
        ),
        const Row(
          spacing: 6,
          children: [
            LogoMark(),
            Text('Live', style: TextStyle(fontSize: 24, height: 1.5, fontWeight: FontWeight.w700)),
          ],
        ),
        RoundButton(Glyph.search, iconSize: 26, label: 'ค้นหา', color: Colors.transparent, iconColor: C.text, onPressed: () => openPage(context, const SearchScreen())),
      ],
    ),
  );

  Widget _carousel() => Carousel(
    slides: _banners.isNotEmpty
        ? [
            for (final banner in _banners)
              BannerSlide(
                banner,
                onTap: switch (banner.link) {
                  final link? => () => _openBanner(link),
                  null => null,
                },
              ),
          ]
        : [
            BuiltInSlide(title: 'เริ่มไลฟ์ของคุณ', text: 'เปิดกล้องแล้วไลฟ์ได้เลย', image: '/gifts/mic.webp', colors: const [Color(0xFFB8A1FF), Color(0xFFE6DCFF)], onTap: () => goLive(context)),
            BuiltInSlide(
              title: 'รับฟรี $trialCoins เหรียญ',
              text: 'รับเหรียญทดลองได้ทุกวัน',
              image: '/gifts/rocket.webp',
              colors: const [Color(0xFFDBA6F5), Color(0xFFF6E3FF)],
              onTap: () => openCoins(context),
            ),
          ],
  );

  Widget _filters() => MediaQuery.withClampedTextScaling(
    maxScaleFactor: 1.3,
    child: ColoredBox(
      color: C.ground,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 8),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(
              height: 44,
              child: Row(
                children: [
                  for (final f in _Filter.values)
                    Expanded(
                      child: _link(f.label, selected: f == _filter, size: f == _filter ? 20 : 17, color: C.text, onTap: () => _show(f)),
                    ),
                ],
              ),
            ),
            if (_filter == _Filter.all)
              SizedBox(
                height: 44,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding: const EdgeInsets.symmetric(horizontal: 10),
                  children: [
                    for (final c in <String?>[null, ...categories]) _link(c ?? 'ทุกหมวด', selected: c == _category, size: 16, color: C.muted, onTap: () => _show(_Filter.all, c)),
                  ],
                ),
              ),
          ],
        ),
      ),
    ),
  );

  Widget _link(String label, {required bool selected, required double size, required Color color, required VoidCallback onTap}) => Semantics(
    selected: selected,
    child: TextButton(
      onPressed: onTap,
      style: TextButton.styleFrom(
        foregroundColor: selected ? C.coralText : color,
        padding: EdgeInsets.symmetric(horizontal: size > 16 ? 4 : 16),
        minimumSize: const Size(44, 44),
        textStyle: TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: size, fontWeight: selected && size > 16 ? FontWeight.w700 : FontWeight.w600),
      ),
      child: FittedBox(fit: BoxFit.scaleDown, child: Text(label)),
    ),
  );

  List<Widget> _content() {
    Widget filled(Widget child) => SliverFillRemaining(hasScrollBody: false, child: child);
    if (_filter == _Filter.pk) return [filled(const Empty(title: 'PK กำลังจะมา', text: 'เร็ว ๆ นี้จะได้ดูผู้ไลฟ์จับคู่แข่งกันที่นี่'))];
    if (_guest) {
      return [
        filled(
          Empty(
            title: 'ดูไลฟ์ของคนที่ติดตาม',
            text: 'เข้าสู่ระบบแล้วกดติดตามผู้ไลฟ์ที่ชอบ',
            action: 'เข้าสู่ระบบ',
            onAction: () async {
              if (await requireLogin(context) && mounted) _show(_Filter.following);
            },
          ),
        ),
      ];
    }
    final rooms = _rooms;
    if (rooms == null) {
      return [filled(_error == null ? const Center(child: CircularProgressIndicator()) : Empty(title: 'โหลดไม่ได้', text: _error!, action: 'ลองใหม่', onAction: _refresh))];
    }
    if (rooms.isEmpty) {
      return [
        filled(
          _filter == _Filter.following
              ? const Empty(title: 'ยังไม่มีคนที่ติดตามกำลังไลฟ์', text: 'กดติดตามในห้องไลฟ์ แล้วจะเห็นที่นี่เมื่อเขาไลฟ์')
              : Empty(title: 'ยังไม่มีใครไลฟ์', text: 'เริ่มไลฟ์เป็นคนแรกได้เลย', action: 'เริ่มไลฟ์ของฉัน', onAction: () => goLive(context)),
        ),
      ];
    }
    return [RoomGrid(rooms, onOpen: _open)];
  }
}

class _Pinned extends SliverPersistentHeaderDelegate {
  const _Pinned({required this.height, required this.child});
  final double height;
  final Widget child;

  @override
  double get minExtent => height;
  @override
  double get maxExtent => height;
  @override
  Widget build(BuildContext context, double shrinkOffset, bool overlapsContent) => SizedBox.expand(child: child);
  @override
  bool shouldRebuild(_Pinned old) => true;
}
