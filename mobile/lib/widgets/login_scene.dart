import 'dart:math';

import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';
import 'common.dart';
import 'icons.dart';

/// ตำแหน่งและขนาดเป็น % ของฉาก ชุดเดียวกับ src/components/login-scene.tsx
const _gifts = [
  (id: 'tuktuk', x: 63, y: 35, size: 15, turn: -8),
  (id: 'balloon', x: 62, y: 1, size: 17, turn: 10),
  (id: 'mango', x: 82, y: 50, size: 16, turn: 16),
  (id: 'crown', x: 82, y: 20, size: 16, turn: 14),
  (id: 'rocket', x: 42, y: 3, size: 16, turn: 24),
  (id: 'coffee', x: 68, y: 72, size: 14, turn: -10),
];

/// ภาพประจำหน้าเข้าสู่ระบบ: โลโก้กล้องขนาดใหญ่ยิงของขวัญออกมา
class LoginScene extends StatefulWidget {
  const LoginScene({super.key, required this.small, required this.onClose});
  final bool small;
  final VoidCallback onClose;

  @override
  State<LoginScene> createState() => _LoginSceneState();
}

class _LoginSceneState extends State<LoginScene> with SingleTickerProviderStateMixin {
  static const _seconds = 1.25;
  late final _burst = AnimationController(vsync: this, duration: const Duration(milliseconds: 1250));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (MediaQuery.disableAnimationsOf(context)) {
      _burst.value = 1;
    } else if (_burst.isDismissed) {
      _burst.forward();
    }
  }

  @override
  void dispose() {
    _burst.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.viewPaddingOf(context).top;
    final width = widget.small ? 230.0 : 330.0;
    final screen = MediaQuery.sizeOf(context).width;
    return SizedBox(
      height: (widget.small ? 136 : 250) + top,
      // ภาพที่หมุนแล้วเลยกรอบ Stack ตัดเองไม่ได้
      child: ClipRect(
        child: Stack(
          children: [
            Positioned(
              left: screen / 2 - width * (widget.small ? 0.42 : 0.5),
              bottom: widget.small ? -34 : 0,
              width: width,
              height: width * 0.7,
              child: ExcludeSemantics(child: _art(width)),
            ),
            Positioned(
              left: 21,
              top: top + 16,
              child: const Row(
                spacing: 9,
                children: [
                  LogoMark(size: 26, color: C.ink),
                  Text(
                    'Live',
                    style: TextStyle(fontSize: 26, height: 40 / 26, fontWeight: FontWeight.w700, color: C.ink),
                  ),
                ],
              ),
            ),
            Positioned(
              right: 14,
              top: top + 14,
              child: RoundButton(Glyph.close, label: 'กลับหน้ารวม', color: C.ground, iconColor: C.text, onPressed: widget.onClose),
            ),
          ],
        ),
      ),
    );
  }

  Widget _art(double width) => Stack(
    clipBehavior: Clip.none,
    children: [
      Positioned(
        left: 0,
        bottom: width * 0.7 * 0.02,
        width: width * 0.62,
        child: Transform.rotate(
          angle: -16 * pi / 180,
          child: SvgPicture.string(
            '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 14"><g fill="#24124d"><rect x="0" y="1" width="15" height="12" rx="3"/><path d="M16 6l7-4v10l-7-4z"/></g><circle cx="4" cy="4.6" r="1" fill="#b8a1ff"/></svg>',
          ),
        ),
      ),
      for (final (i, g) in _gifts.indexed)
        Positioned(
          left: width * g.x / 100,
          top: width * 0.7 * g.y / 100,
          child: AnimatedBuilder(
            animation: _burst,
            builder: (_, child) {
              final start = 0.15 + i * 0.07;
              final time = ((_burst.value * _seconds - start) / 0.7).clamp(0.0, 1.0);
              final p = const Cubic(0.2, 0.9, 0.3, 1.15).transform(time);
              return Opacity(
                opacity: p.clamp(0.0, 1.0),
                child: Transform.translate(
                  offset: Offset((50 - g.x) / 100 * width, (52 - g.y) * 0.7 / 100 * width) * (1 - p),
                  child: Transform.rotate(
                    angle: g.turn * p * pi / 180,
                    child: Transform.scale(scale: 0.2 + 0.8 * p, child: child),
                  ),
                ),
              );
            },
            child: ServerImage('/gifts/${g.id}.webp', size: width * g.size / 100),
          ),
        ),
    ],
  );
}
