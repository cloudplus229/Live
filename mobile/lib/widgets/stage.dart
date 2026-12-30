import 'package:flutter/services.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../theme.dart';
import 'common.dart';
import 'icons.dart';

/// โครงหน้าวิดีโอเต็มจอ แป้นพิมพ์ทับวิดีโอโดยไม่บีบภาพ
class Stage extends StatelessWidget {
  const Stage({super.key, required this.children});
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => AnnotatedRegion<SystemUiOverlayStyle>(
    value: SystemUiOverlayStyle.light,
    child: Scaffold(
      backgroundColor: C.stage,
      resizeToAvoidBottomInset: false,
      body: Stack(fit: StackFit.expand, children: children),
    ),
  );
}

/// ภาพแนวนอนจากคอมหรือ OBS แสดงทั้งภาพ เพราะถ้าขยายเต็มจอแนวตั้งจะเหลือราวหนึ่งในสี่
class StageVideo extends StatelessWidget {
  const StageVideo(this.renderer, {super.key, this.mirror = false});
  final RTCVideoRenderer renderer;
  final bool mirror;

  @override
  Widget build(BuildContext context) => ValueListenableBuilder(
    valueListenable: renderer,
    builder: (_, value, _) {
      final quarter = value.rotation % 180 != 0;
      final wide = quarter ? value.height > value.width : value.width > value.height;
      return RTCVideoView(renderer, mirror: mirror, objectFit: wide ? RTCVideoViewObjectFit.RTCVideoViewObjectFitContain : RTCVideoViewObjectFit.RTCVideoViewObjectFitCover);
    },
  );
}

class StageTop extends StatelessWidget {
  const StageTop({super.key, required this.children, this.below});
  final List<Widget> children;
  final Widget? below;

  @override
  Widget build(BuildContext context) => Positioned(
    left: 12,
    right: 12,
    top: MediaQuery.viewPaddingOf(context).top + 14,
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      spacing: 8,
      children: [
        Row(spacing: 8, children: children),
        ?below,
      ],
    ),
  );
}

class ViewerCount extends StatelessWidget {
  const ViewerCount(this.viewers, {super.key});
  final int viewers;

  @override
  Widget build(BuildContext context) => Pill(
    child: Row(
      mainAxisSize: MainAxisSize.min,
      spacing: 6,
      children: [
        const GlyphIcon(Glyph.eye, size: 17),
        Text(number(viewers), semanticsLabel: 'ผู้ชม ${number(viewers)} คน'),
      ],
    ),
  );
}

class StageMessage extends StatelessWidget {
  const StageMessage({super.key, this.title, required this.text, this.action, this.onAction});
  final String? title, action;
  final String text;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Positioned.fill(
    child: Semantics(
      liveRegion: true,
      child: Container(
        color: const Color(0xB8120A26),
        padding: const EdgeInsets.all(24),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          spacing: 12,
          children: [
            if (title != null)
              Text(
                title!,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 28, fontWeight: FontWeight.w700, color: Colors.white),
              ),
            Text(
              text,
              textAlign: TextAlign.center,
              style: const TextStyle(color: C.stageMuted),
            ),
            if (action != null) FilledButton(onPressed: onAction, child: Text(action!)),
          ],
        ),
      ),
    ),
  );
}
