import 'package:flutter_svg/flutter_svg.dart';
import 'package:material_ui/material_ui.dart';

import '../theme.dart';

/// ไอคอนชุดเดียวกับเว็บ (src/components/icons.tsx) เส้นหนา 2 บนกรอบ 24
enum Glyph {
  eye('<path d="M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z"/><circle cx="12" cy="12" r="2.6"/>'),
  gift('<path d="M4 11h16v9H4zM3 7.5h18V11H3zM12 7.5V20M12 7.5C9 7.5 7 6.5 7 5s3.5-2 5 2.5C13.5 3 17 3.5 17 5s-2 2.5-5 2.5z"/>'),
  close('<path d="M6 6l12 12M18 6L6 18"/>'),
  camera('<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.5l6-3v9l-6-3z"/>'),
  send('<path d="M12 20V5M5.5 11.5L12 5l6.5 6.5"/>'),
  home('<path d="M4 11l8-7 8 7v9h-5.5v-5.5h-5V20H4z"/>'),
  user('<circle cx="12" cy="8" r="4"/><path d="M4.5 20.5c.8-4 3.7-6 7.5-6s6.7 2 7.5 6"/>'),
  posts('<rect x="4" y="3.5" width="16" height="17" rx="3"/><path d="M8 8.5h8M8 12h8M8 15.5h5"/>'),
  bell('<path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15zM10 21h4M12 5V3"/>'),
  search('<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5L21 21"/>'),
  medal('<circle cx="12" cy="15" r="5.5"/><path d="M9 10L6 3h12l-3 7M12 13v4"/>'),
  image('<rect x="3" y="5" width="18" height="14" rx="2.5"/><path d="M3 16l5-5 4 4 3-3 6 6M15.5 9h.01"/>'),
  back('<path d="M19 12H5M11 6l-6 6 6 6"/>'),
  next('<path d="M9 6l6 6-6 6"/>'),
  copy('<rect x="9" y="9" width="11" height="11" rx="2.5"/><path d="M5 15H4V4h11v1"/>'),
  check('<path d="M5 12.5l4.5 4.5L19 7.5"/>'),
  edit('<path d="M4 20l1-4.5L16 4.5l3.5 3.5L8.5 19z"/>'),
  flip('<path d="M4 9a8 8 0 0 1 14-3l2 2M20 4v4h-4M20 15a8 8 0 0 1-14 3l-2-2M4 20v-4h4"/>');

  const Glyph(this.shapes);
  final String shapes;
}

/// สีและขนาดตาม IconTheme ถ้าไม่ระบุ
class GlyphIcon extends StatelessWidget {
  const GlyphIcon(this.glyph, {super.key, this.size, this.color});
  final Glyph glyph;
  final double? size;
  final Color? color;

  @override
  Widget build(BuildContext context) {
    final side = size ?? 22;
    return SvgPicture.string(
      '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="#000" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${glyph.shapes}</svg>',
      width: side,
      height: side,
      excludeFromSemantics: true,
      colorFilter: ColorFilter.mode(color ?? IconTheme.of(context).color ?? C.text, BlendMode.srcIn),
    );
  }
}

/// กล้องในโลโก้ [size] คือความกว้าง
class LogoMark extends StatelessWidget {
  const LogoMark({super.key, this.size = 30, this.color = C.coral});
  final double size;
  final Color color;

  @override
  Widget build(BuildContext context) => SvgPicture.string(
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="4 5 24 22"><rect x="5" y="10" width="14" height="12" rx="3"/><path d="M20 15l7-4v10l-7-4z"/></svg>',
    width: size,
    height: size * 22 / 24,
    excludeFromSemantics: true,
    colorFilter: ColorFilter.mode(color, BlendMode.srcIn),
  );
}
