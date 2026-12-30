import 'package:material_ui/material_ui.dart';

import '../navigation.dart';
import '../state.dart';
import '../theme.dart';
import 'icons.dart';

/// แถบล่าง [current] เป็น null ในหน้าที่ไม่ได้อยู่ในแถบ เช่น ค้นหา
class MainTabBar extends StatelessWidget {
  const MainTabBar({super.key, this.current});
  final MainTab? current;

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: app,
    builder: (context, _) => DecoratedBox(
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
              _tab(context, MainTab.home, Glyph.home, 'หน้าแรก'),
              _tab(context, MainTab.timeline, Glyph.posts, 'Timeline'),
              Expanded(
                child: Center(
                  heightFactor: 1,
                  child: Semantics(
                    label: 'เริ่มไลฟ์',
                    button: true,
                    child: Material(
                      color: C.coral,
                      shape: const CircleBorder(),
                      clipBehavior: Clip.antiAlias,
                      child: InkWell(
                        onTap: () => goLive(context),
                        child: const SizedBox.square(
                          dimension: 60,
                          child: Center(child: GlyphIcon(Glyph.camera, size: 28, color: C.ink)),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
              _tab(context, MainTab.level, Glyph.medal, 'Level'),
              _tab(context, MainTab.me, Glyph.user, app.me == null ? 'เข้าสู่ระบบ' : 'โปรไฟล์'),
            ],
          ),
        ),
      ),
    ),
  );

  Widget _tab(BuildContext context, MainTab tab, Glyph glyph, String label) {
    final color = tab == current ? C.coralText : C.muted;
    return Expanded(
      child: Semantics(
        selected: tab == current,
        button: true,
        child: InkResponse(
          onTap: () => openTab(context, tab),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 48),
            child: Column(
              mainAxisAlignment: MainAxisAlignment.center,
              mainAxisSize: MainAxisSize.min,
              children: [
                GlyphIcon(glyph, color: color),
                FittedBox(
                  child: Text(label, style: TextStyle(color: color, fontSize: 12)),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
