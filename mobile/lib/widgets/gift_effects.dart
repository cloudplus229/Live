import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../models.dart';
import 'common.dart';

/// เอฟเฟกต์สี่แบบชุดเดียวกับเว็บ (src/components/gift-effects.tsx) เวลาข้างในเป็นวินาที
const floatTime = Duration(milliseconds: 4000);
const bigTime = Duration(milliseconds: 4600);
const _maxFloating = 16;

/// ของขวัญราคาสูงเล่นนานและใหญ่ขึ้น พร้อมพลุและฝนทอง ใช้เกณฑ์เดียวกับเว็บ
({Duration time, double scale})? _grand(GiftEvent gift) => switch (gift) {
  GiftEvent(big: false) => null,
  GiftEvent(price: >= 5000) => (time: const Duration(milliseconds: 8500), scale: 1.25),
  GiftEvent(price: >= 2000) => (time: const Duration(milliseconds: 6500), scale: 1.12),
  _ => null,
};

Duration effectTime(GiftEvent gift) => _grand(gift)?.time ?? (gift.big ? bigTime : floatTime);

/// ฉากเขียนไว้ยาวเท่า [bigTime] ฉากที่ยาวกว่าจึงยืดเฉพาะช่วงกลาง ตอนเข้าและออกเร็วเท่าเดิม คืนเวลาในฉากเดิม
double sceneTime(double t, double total) {
  const enter = 1.4, leave = 1.1;
  final normal = bigTime.inMilliseconds / 1000;
  if (t <= enter || total <= normal) return t;
  if (t >= total - leave) return t - total + normal;
  return enter + (t - enter) / (total - leave - enter) * (normal - leave - enter);
}

/// เลขสุ่มแบบคงที่ต่อลำดับ จึงไม่กระโดดเมื่อวาดใหม่
double _scatter(int i, int salt) {
  final n = sin(i * 12.9898 + salt * 78.233) * 43758.5453;
  return n - n.floorToDouble();
}

/// ค่าระหว่างจุดต่าง ๆ ตามเวลา แต่ละจุดคือ (เวลา, ค่า)
double _at(double t, List<(double, double)> points, [Curve curve = Curves.easeInOut]) {
  if (t <= points.first.$1) return points.first.$2;
  for (var i = 1; i < points.length; i++) {
    final (end, to) = points[i];
    if (t <= end) {
      final (start, from) = points[i - 1];
      return from + (to - from) * curve.transform((t - start) / (end - start));
    }
  }
  return points.last.$2;
}

/// ช่วง 0 ถึง 1 ของชิ้นที่เริ่มเมื่อ [wait] และยาว [length] คืน null ถ้าอยู่นอกช่วง
double? _span(double t, double wait, double length) {
  final p = (t - wait) / length;
  return p <= 0 || p >= 1 ? null : p;
}

/// ภาพประกอบเท่านั้น ข้อความว่าใครส่งอะไรอยู่ในป้ายและแชต
class GiftEffect extends StatefulWidget {
  const GiftEffect(this.gift, {super.key});
  final GiftEvent gift;

  @override
  State<GiftEffect> createState() => _GiftEffectState();
}

class _GiftEffectState extends State<GiftEffect> with SingleTickerProviderStateMixin {
  late final _clock = AnimationController(vsync: this, duration: effectTime(widget.gift))..forward();

  late final _grandeur = _grand(widget.gift);
  double get _scale => _grandeur?.scale ?? 1;

  @override
  void dispose() {
    _clock.dispose();
    super.dispose();
  }

  Widget _image(double size, {bool still = false}) => ServerImage(still ? widget.gift.image : widget.gift.animation ?? widget.gift.image, size: size);

  @override
  Widget build(BuildContext context) {
    // คนที่ตั้งเครื่องให้ลดการเคลื่อนไหวเห็นของขวัญนิ่ง ๆ แทน
    if (MediaQuery.disableAnimationsOf(context)) return Align(alignment: const Alignment(0, -0.4), child: _image(widget.gift.big ? 270 * _scale : 96, still: true));
    final heroSize = widget.gift.effect == 'drive' ? 310.0 : 270.0;
    final hero = widget.gift.big ? _image(heroSize * _scale) : null;
    return LayoutBuilder(
      builder: (context, box) => AnimatedBuilder(
        animation: _clock,
        child: hero,
        builder: (context, child) {
          final total = _clock.duration!.inMilliseconds / 1000;
          final now = _clock.value * total;
          final t = widget.gift.big ? sceneTime(now, total) : now;
          final size = box.biggest;
          final scene = switch (widget.gift.effect) {
            'float' => _floating(t, size),
            'drive' => _drive(t, size, child!),
            'launch' => _launch(t, size, child!),
            _ => _spotlight(t, size, child!),
          };
          if (_grandeur == null) return scene;
          return Stack(
            fit: StackFit.expand,
            children: [
              scene,
              CustomPaint(painter: _Fireworks(now, total)),
            ],
          );
        },
      ),
    );
  }

  Widget _floating(double t, Size size) => Stack(clipBehavior: Clip.none, children: [for (var i = 0; i < min(_maxFloating, 2 + widget.gift.quantity); i++) _floater(i, t, size)]);

  Widget _floater(int i, double t, Size size) {
    // ชิ้นใกล้ใหญ่และเร็ว ชิ้นไกลเล็กและช้า จึงดูมีระยะลึก
    final near = _scatter(i, 10);
    final px = 46 + near * 50;
    final p = _span(t, _scatter(i, 14), 2.9 - near * 0.8);
    if (p == null) return const SizedBox.shrink();
    final sway = (_scatter(i, 12) - 0.5) * 110;
    final tilt = (_scatter(i, 13) - 0.5) * 50 * pi / 180;
    return Positioned(
      left: size.width * (0.02 + _scatter(i, 11) * 0.76) + sway * sin(p * pi * 1.5),
      bottom: -px + (size.height * 0.82 + px) * Curves.easeOutSine.transform(p),
      child: Opacity(
        opacity: _at(p, [(0, 0), (0.12, 1), (0.75, 1), (1, 0)], Curves.linear),
        child: Transform.rotate(
          angle: tilt * sin(p * pi * 2),
          child: Transform.scale(scale: _at(p, [(0, 0.3), (0.12, 1.12), (0.45, 1), (1, 0.8)]), child: _image(px.roundToDouble())),
        ),
      ),
    );
  }

  Widget _scene(double t, Size size, {required Offset center, required CustomPainter behind, required Widget hero, required double heroSize}) => Stack(
    clipBehavior: Clip.hardEdge,
    children: [
      Positioned.fill(child: CustomPaint(painter: behind)),
      Positioned(left: center.dx - heroSize / 2, top: center.dy - heroSize / 2, child: hero),
      Positioned.fill(child: CustomPaint(painter: _Glints(t))),
    ],
  );

  /// พุ่งจากไกลมากลางจอ มีรัศมีและเศษทอง
  Widget _spotlight(double t, Size size, Widget image) {
    final center = Offset(size.width / 2, size.height * 0.3);
    final rise = _at(t, [(0, 40), (0.63, 0), (1.35, 0), (2.5, -14), (3.7, 0), (4.5, -60)]);
    return _scene(
      t,
      size,
      center: center.translate(0, rise),
      behind: _Spotlight(t, center),
      heroSize: 270 * _scale,
      hero: Opacity(
        opacity: _at(t, [(0, 0), (0.22, 1), (3.87, 1), (4.5, 0)], Curves.linear),
        child: Transform(
          alignment: Alignment.center,
          transform: Matrix4.identity()
            ..setEntry(3, 2, 1 / 700)
            ..rotateY(_at(t, [(0, -2.8), (0.63, 0.31), (0.9, -0.14), (1.2, 0)])),
          child: Transform.scale(scale: _at(t, [(0, 0.2), (0.63, 1.2), (0.9, 0.96), (1.2, 1), (3.7, 1), (4.5, 2.4)], Curves.easeOut), child: image),
        ),
      ),
    );
  }

  /// แล่นเข้ามาจากไกล หยุดโชว์ แล้วพุ่งผ่านกล้อง
  Widget _drive(double t, Size size, Widget image) {
    final x = _at(t, [(0, -330), (1.17, 14), (1.53, -4), (1.8, 0), (3.15, 0), (3.42, -22), (4.5, 560)]);
    final y = _at(t, [(0, -70), (1.17, 6), (1.53, 0), (3.42, -4), (4.5, 190)]);
    final center = Offset(size.width / 2 + x, size.height * 0.13 + 155 + y);
    final scale = _at(t, [(0, 0.16), (1.17, 1.07), (1.53, 1), (3.15, 1), (3.42, 0.97), (4.5, 2.3)]);
    return _scene(
      t,
      size,
      center: center.translate(sin(t * 48), cos(t * 48)),
      behind: _Road(t, center, scale * _scale),
      heroSize: 310 * _scale,
      hero: Transform.scale(scale: scale, child: image),
    );
  }

  /// สั่นอยู่บนพื้นก่อน แล้วพุ่งขึ้น
  Widget _launch(double t, Size size, Widget image) {
    final h = size.height;
    final up = _at(t, [(0, 20), (0.7, -330), (1.4, -340), (2.55, -h * 0.72), (3.25, -h * 0.74), (4.4, -h - 900)]);
    final scale = _at(t, [(0, 0.8), (0.7, 0.95), (1.4, 1), (2.55, 1.08), (3.25, 1.05), (4.4, 0.75)]);
    final center = Offset(size.width / 2 + sin(t * 48), h + 135 + up);
    return _scene(
      t,
      size,
      center: center,
      behind: _Launch(t, center, scale * _scale),
      heroSize: 270 * _scale,
      hero: Transform.scale(scale: scale, child: image),
    );
  }
}

/// พื้นหลังมืดลงเล็กน้อย ของขวัญจึงเด่น
void _dim(Canvas canvas, Size size, double t) {
  final show = _at(t, [(0, 0), (0.45, 1), (3.7, 1), (4.5, 0)], Curves.linear);
  canvas.drawRect(Offset.zero & size, Paint()..color = const Color(0xFF0A041A).withValues(alpha: 0.55 * show));
}

void _glow(Canvas canvas, Offset center, double radius, List<Color> colors, [List<double>? stops]) {
  final rect = Rect.fromCircle(center: center, radius: radius);
  canvas.drawCircle(center, radius, Paint()..shader = RadialGradient(colors: colors, stops: stops).createShader(rect));
}

void _puff(Canvas canvas, Offset center, double radius, double alpha) =>
    _glow(canvas, center, radius, [Colors.white.withValues(alpha: 0.85 * alpha), const Color(0xFFD6D0E4).withValues(alpha: 0.45 * alpha), const Color(0x00D6D0E4)], const [0, 0.5, 1]);

abstract class _Timed extends CustomPainter {
  _Timed(this.t);
  final double t;

  @override
  bool shouldRepaint(_Timed old) => old.t != t;
}

class _Spotlight extends _Timed {
  _Spotlight(super.t, this.center);
  final Offset center;
  static const _confetti = [Color(0xFFFFB627), Color(0xFFFF3D6E), Color(0xFFFFE08A), Color(0xFFFFC94D)];

  @override
  void paint(Canvas canvas, Size size) {
    _dim(canvas, size, t);
    final fade = _at(t, [(3.87, 1), (4.5, 0)], Curves.linear);
    final grow = _at(t, [(0, 0), (0.63, 1), (4.5, 1.06)]);
    final rays = Paint()
      ..shader = RadialGradient(
        colors: [
          const Color(0xFFFFD678).withValues(alpha: 0.6 * fade),
          const Color(0x00FFD678),
        ],
      ).createShader(Rect.fromCircle(center: center, radius: 300 * grow + 1));
    for (var i = 0; i < 18; i++) {
      final angle = i * pi / 9 + t * 0.22;
      final half = i.isEven ? 0.08 : 0.05;
      final far = 300 * grow;
      canvas.drawPath(Path()..addPolygon([center, center + Offset.fromDirection(angle - half, far), center + Offset.fromDirection(angle + half, far)], true), rays);
    }
    final pulse = _at(t, [(0, 0), (0.6, 1)]) * (0.97 + 0.12 * sin(t * 2.1));
    if (pulse > 0) {
      _glow(canvas, center, 190 * pulse, [const Color(0xFFFFE296).withValues(alpha: 0.85 * fade), const Color(0xFFFFA028).withValues(alpha: 0.38 * fade), const Color(0x00FFA028)], const [0, 0.5, 1]);
    }
    final ring = _span(t, 0.42, 0.9);
    if (ring != null) {
      canvas.drawCircle(
        center,
        130 * (0.3 + 2.2 * Curves.easeOut.transform(ring)),
        Paint()
          ..style = PaintingStyle.stroke
          ..strokeWidth = 7
          ..color = const Color(0xFFFFE6A6).withValues(alpha: 1 - ring),
      );
    }
    for (var i = 0; i < 34; i++) {
      final p = _span(t, 0.45 + _scatter(i, 5) * 0.25, 2.5);
      if (p == null) continue;
      final angle = i / 34 * pi * 2 + _scatter(i, 1) * 0.5;
      final far = 120 + _scatter(i, 2) * 150;
      final out = Curves.easeOutCubic.transform(p);
      final side = 6 + _scatter(i, 4) * 9;
      canvas.save();
      canvas.translate(center.dx + cos(angle) * far * out, center.dy + (sin(angle) * far * 0.8 - 40) * out + 170 * p * p);
      canvas.rotate(p * (7 + _scatter(i, 3) * 15));
      // ย่อด้านเดียวตามเวลา ดูเหมือนแผ่นทองพลิกตัว
      canvas.scale(1, cos(p * (12 + i % 7)));
      canvas.drawRRect(
        RRect.fromRectAndRadius(Rect.fromCenter(center: Offset.zero, width: side, height: side * 0.6), const Radius.circular(2)),
        Paint()..color = _confetti[i % 4].withValues(alpha: p < 0.45 ? 1 : (1 - p) / 0.55),
      );
      canvas.restore();
    }
  }
}

class _Road extends _Timed {
  _Road(super.t, this.center, this.scale);
  final Offset center;
  final double scale;

  @override
  void paint(Canvas canvas, Size size) {
    _dim(canvas, size, t);
    for (var i = 0; i < 12; i++) {
      final p = _span(t, 0.1 + _scatter(i, 17) * 0.55, 1.1);
      if (p == null) continue;
      final loop = p * 2 % 1;
      final long = 90 + _scatter(i, 16) * 170;
      final at = Offset(size.width - 900 * loop, size.height * (0.14 + _scatter(i, 15) * 0.44));
      canvas.drawLine(
        at,
        at.translate(long, 0),
        Paint()
          ..strokeWidth = 3
          ..strokeCap = StrokeCap.round
          ..shader = LinearGradient(
            colors: [
              Colors.white.withValues(alpha: 0.8 * (1 - loop)),
              const Color(0x00FFFFFF),
            ],
          ).createShader(at & Size(long, 3)),
      );
    }
    canvas.save();
    canvas.translate(center.dx, center.dy);
    canvas.scale(scale);
    canvas.save();
    canvas.translate(0, 110);
    canvas.scale(1, 0.17);
    _glow(canvas, Offset.zero, 136, const [Color(0x99000000), Color(0x00000000)]);
    canvas.restore();
    for (var i = 0; i < 9; i++) {
      final p = ((t - i * 0.1) / 0.95) % 1;
      if (t < i * 0.1) continue;
      final from = Offset(-155 + 310 * (0.04 + _scatter(i, 18) * 0.1), 62);
      _puff(canvas, from + Offset(-70 - _scatter(i, 19) * 80, -20 - _scatter(i, 20) * 50) * p, (23 + _scatter(i, 21) * 17) * (0.25 + 1.1 * p), 0.9 * (1 - p));
    }
    canvas.restore();
  }
}

class _Launch extends _Timed {
  _Launch(super.t, this.center, this.scale);
  final Offset center;
  final double scale;

  @override
  void paint(Canvas canvas, Size size) {
    _dim(canvas, size, t);
    final flash = _at(t, [(0.2, 0), (0.56, 1), (3.2, 0)], Curves.easeOut);
    if (flash > 0) {
      _glow(
        canvas,
        Offset(size.width / 2, size.height),
        size.height * 0.65,
        [const Color(0xFFFFBE50).withValues(alpha: 0.95 * flash), const Color(0xFFFF5A1E).withValues(alpha: 0.4 * flash), const Color(0x00FF5A1E)],
        const [0, 0.5, 1],
      );
    }
    for (var i = 0; i < 22; i++) {
      final p = _span(t, 1.1 + _scatter(i, 24) * 1.9, 1.2);
      if (p == null) continue;
      final loop = p * 2 % 1;
      final long = 50 + _scatter(i, 23) * 120;
      final at = Offset(size.width * _scatter(i, 22), -long + (size.height + 200) * loop);
      canvas.drawLine(
        at,
        at.translate(0, long),
        Paint()
          ..strokeWidth = 2
          ..shader = LinearGradient(
            begin: Alignment.topCenter,
            end: Alignment.bottomCenter,
            colors: [
              const Color(0x00FFFFFF),
              Colors.white.withValues(alpha: 0.8 * (1 - loop)),
            ],
          ).createShader(at & Size(2, long)),
      );
    }
    final flame = 1 + 0.08 * sin(t * 52);
    final fire = Rect.fromLTWH(center.dx - 38 * flame * scale - 8, center.dy + 65 * scale, 76 * flame * scale, 620 * scale);
    canvas.drawRRect(
      RRect.fromRectAndRadius(fire, const Radius.circular(38)),
      Paint()
        ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 7)
        ..shader = const LinearGradient(
          begin: Alignment.topCenter,
          end: Alignment.bottomCenter,
          colors: [Color(0xFFFFF6CF), Color(0xFFFFB627), Color(0xBFFF621E), Color(0x66E2D6EC), Color(0x00E2D6EC)],
          stops: [0, 0.1, 0.26, 0.5, 1],
        ).createShader(fire),
    );
    for (var i = 0; i < 16; i++) {
      final p = _span(t, 0.25 + _scatter(i, 28) * 0.8, 2.3);
      if (p == null) continue;
      final out = Curves.easeOut.transform(p);
      final x = (i.isOdd ? 1 : -1) * (30 + _scatter(i, 25) * 190) * out;
      _puff(canvas, Offset(size.width / 2 + x, size.height * 0.96 - (10 + _scatter(i, 26) * 90) * out), (55 + _scatter(i, 27) * 45) * (0.2 + 1.5 * out), p < 0.15 ? p / 0.15 : 1 - p);
    }
  }
}

/// พลุและฝนทอง ใช้เวลาจริง ไม่ใช่เวลาในฉาก
class _Fireworks extends _Timed {
  _Fireworks(super.t, this.total);
  final double total;
  static const _colors = [Color(0xFFFFD24A), Color(0xFFFF5C8A), Color(0xFF7FD6FF), Color(0xFFFFF0B8)];

  @override
  void paint(Canvas canvas, Size size) {
    for (var i = 0; 0.8 + i * 0.5 < total - 1.6; i++) {
      final p = _span(t, 0.8 + i * 0.5, 1.4);
      if (p == null) continue;
      final center = Offset(size.width * (0.12 + _scatter(i, 30) * 0.76), size.height * (0.07 + _scatter(i, 31) * 0.4));
      final far = (60 + _scatter(i, 32) * 55) * Curves.easeOutCubic.transform(p);
      final spark = Paint()
        ..strokeCap = StrokeCap.round
        ..strokeWidth = 3 * (1 - p * 0.6)
        ..color = _colors[i % 4].withValues(alpha: p < 0.5 ? 1 : (1 - p) * 2);
      for (var k = 0; k < 18; k++) {
        final ray = Offset.fromDirection(k * pi / 9, k.isEven ? 1 : 0.68);
        final drop = Offset(0, 34 * p * p);
        canvas.drawLine(center + ray * far * 0.78 + drop, center + ray * far + drop, spark);
      }
    }
    for (var i = 0; i < 46; i++) {
      final wait = 0.5 + _scatter(i, 33) * (total - 3.2);
      final p = _span(t, wait, 2.2 + _scatter(i, 34) * 0.4);
      if (p == null) continue;
      canvas.save();
      canvas.translate(size.width * _scatter(i, 35) + sin(p * 7 + i) * 10, -12 + (size.height + 24) * p);
      canvas.rotate(p * 4 + i);
      canvas.scale(1, cos(p * (16 + i % 5)));
      canvas.drawCircle(Offset.zero, 4 + _scatter(i, 36) * 4, Paint()..color = (i.isEven ? const Color(0xFFFFC93C) : const Color(0xFFFFE9A0)).withValues(alpha: p > 0.85 ? (1 - p) / 0.15 : 1));
      canvas.restore();
    }
  }
}

class _Glints extends _Timed {
  _Glints(super.t);

  @override
  void paint(Canvas canvas, Size size) {
    for (var i = 0; i < 10; i++) {
      final p = _span(t, 0.5 + _scatter(i, 9) * 2.4, 0.9);
      if (p == null) continue;
      final show = sin(p * pi);
      final radius = (7 + _scatter(i, 8) * 13) * show;
      canvas.save();
      canvas.translate(size.width * (0.08 + _scatter(i, 6) * 0.84), size.height * (0.06 + _scatter(i, 7) * 0.6));
      canvas.rotate(p * 1.2);
      final star = Path()..moveTo(0, -radius);
      for (var k = 1; k < 8; k++) {
        final far = k.isEven ? radius : radius * 0.14;
        star.lineTo(sin(k * pi / 4) * far, -cos(k * pi / 4) * far);
      }
      canvas.drawPath(star..close(), Paint()..color = const Color(0xFFFFF6D8).withValues(alpha: show));
      canvas.restore();
    }
  }
}
