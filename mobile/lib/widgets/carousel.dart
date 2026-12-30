import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import 'common.dart';

/// แบนเนอร์ในหน้าแรก เลื่อนเองทุก 5 วินาที หยุดเมื่อผู้ใช้แตะ และไม่เลื่อนเองถ้าเครื่องตั้งค่าลดการเคลื่อนไหว
class Carousel extends StatefulWidget {
  const Carousel({super.key, required this.slides});
  final List<Widget> slides;

  @override
  State<Carousel> createState() => _CarouselState();
}

class _CarouselState extends State<Carousel> {
  final _pages = PageController();
  Timer? _timer;
  int _index = 0;

  @override
  void initState() {
    super.initState();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) {
      if (widget.slides.length < 2 || !_pages.hasClients || MediaQuery.disableAnimationsOf(context)) return;
      _pages.animateToPage((_index + 1) % widget.slides.length, duration: const Duration(milliseconds: 400), curve: Curves.easeInOut);
    });
  }

  @override
  void didUpdateWidget(Carousel old) {
    super.didUpdateWidget(old);
    // แอดมินลบแบนเนอร์ระหว่างที่เปิดหน้าอยู่
    if (_index >= widget.slides.length) _index = widget.slides.length - 1;
  }

  @override
  void dispose() {
    _timer?.cancel();
    _pages.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Listener(
    onPointerDown: (_) => _timer?.cancel(),
    child: AspectRatio(
      aspectRatio: 8 / 3,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(14),
        child: Stack(
          fit: StackFit.expand,
          children: [
            PageView(controller: _pages, onPageChanged: (i) => setState(() => _index = i), children: widget.slides),
            if (widget.slides.length > 1)
              Positioned(
                right: 10,
                bottom: 10,
                child: ExcludeSemantics(
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 9),
                    decoration: BoxDecoration(color: C.glass, borderRadius: BorderRadius.circular(11)),
                    child: Text(
                      '${_index + 1}/${widget.slides.length}',
                      style: const TextStyle(color: Colors.white, fontSize: 13, height: 22 / 13),
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    ),
  );
}

/// ภาพที่แอดมินเพิ่มในหลังบ้าน
class BannerSlide extends StatelessWidget {
  const BannerSlide(this.banner, {super.key, this.onTap});
  final PromoBanner banner;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    label: banner.title,
    image: true,
    button: onTap != null,
    child: Material(
      color: C.panel,
      child: InkWell(
        onTap: onTap,
        child: ServerImage(banner.image, fit: BoxFit.cover),
      ),
    ),
  );
}

/// แบนเนอร์ในตัว ใช้เมื่อแอดมินยังไม่ได้เพิ่มภาพ
class BuiltInSlide extends StatelessWidget {
  const BuiltInSlide({super.key, required this.title, required this.text, required this.image, required this.colors, required this.onTap});
  final String title, text, image;
  final List<Color> colors;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Material(
    child: Ink(
      decoration: BoxDecoration(
        gradient: LinearGradient(begin: const Alignment(-1, -0.6), end: const Alignment(1, 0.6), colors: colors),
      ),
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: const EdgeInsets.only(left: 20, right: 16),
          child: Row(
            children: [
              Expanded(
                child: Column(
                  mainAxisAlignment: MainAxisAlignment.center,
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      title,
                      style: const TextStyle(fontSize: 21, height: 1.35, fontWeight: FontWeight.w700, color: C.ink),
                    ),
                    Text(text, style: const TextStyle(color: C.ink)),
                  ],
                ),
              ),
              FractionallySizedBox(heightFactor: 0.86, child: AspectRatio(aspectRatio: 1, child: ServerImage(image))),
            ],
          ),
        ),
      ),
    ),
  );
}
