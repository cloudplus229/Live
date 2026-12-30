import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../state.dart';
import '../theme.dart';
import 'icons.dart';

void say(BuildContext context, String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

class Avatar extends StatelessWidget {
  const Avatar(this.name, {super.key, this.image, this.size = 52, this.ring = false});
  final String name;

  /// ที่อยู่รูปโปรไฟล์ ถ้าไม่มีหรือโหลดไม่ได้แสดงตัวแรกของชื่อ
  final String? image;
  final double size;
  final bool ring;

  @override
  Widget build(BuildContext context) {
    final letter = Center(
      child: Text(
        initial(name),
        textScaler: TextScaler.noScaling,
        style: TextStyle(fontSize: size * 0.42, height: 1.2, fontWeight: FontWeight.w700, color: C.ink),
      ),
    );
    return ExcludeSemantics(
      child: Container(
        width: size,
        height: size,
        clipBehavior: Clip.antiAlias,
        decoration: const BoxDecoration(color: C.avatar, shape: BoxShape.circle),
        foregroundDecoration: ring
            ? BoxDecoration(
                shape: BoxShape.circle,
                border: Border.all(color: C.coral, width: 2),
              )
            : null,
        child: image == null ? letter : ServerImage(image!, size: size, fit: BoxFit.cover, fallback: letter),
      ),
    );
  }
}

/// ภาพจากเซิร์ฟเวอร์ ระหว่างโหลดหรือโหลดไม่ได้แสดง [fallback]
class ServerImage extends StatelessWidget {
  const ServerImage(this.path, {super.key, this.size, this.fit = BoxFit.contain, this.fallback});
  final String path;
  final double? size;
  final BoxFit fit;
  final Widget? fallback;

  @override
  Widget build(BuildContext context) => Image.network(
    '${app.api.url(path)}',
    width: size,
    height: size,
    fit: fit,
    gaplessPlayback: true,
    excludeFromSemantics: true,
    // ภาพ 3 มิติต้นฉบับใหญ่กว่าที่แสดงมาก ถอดรหัสเท่าที่ใช้เพื่อประหยัดหน่วยความจำ
    cacheWidth: size == null ? null : (size! * MediaQuery.devicePixelRatioOf(context)).round(),
    errorBuilder: (_, _, _) => fallback ?? SizedBox.square(dimension: size),
  );
}

/// ป้ายโค้งบนวิดีโอ กดได้ถ้าใส่ onTap
class Pill extends StatelessWidget {
  const Pill({super.key, required this.child, this.color = C.glass, this.textColor = Colors.white, this.onTap, this.height = 44});
  final Widget child;
  final Color color, textColor;
  final VoidCallback? onTap;
  final double height;

  @override
  Widget build(BuildContext context) => Material(
    color: color,
    shape: const StadiumBorder(),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: Container(
        constraints: BoxConstraints(minHeight: height),
        padding: const EdgeInsets.symmetric(horizontal: 14),
        child: Center(
          widthFactor: 1,
          heightFactor: 1,
          child: DefaultTextStyle.merge(
            style: TextStyle(color: textColor, fontWeight: FontWeight.w600),
            overflow: TextOverflow.ellipsis,
            maxLines: 1,
            child: IconTheme.merge(
              data: IconThemeData(color: textColor, size: 18),
              child: child,
            ),
          ),
        ),
      ),
    ),
  );
}

class RoundButton extends StatelessWidget {
  const RoundButton(this.icon, {super.key, required this.label, required this.onPressed, this.color = C.glass, this.iconColor = Colors.white, this.size = 44, this.iconSize = 22});
  final Glyph icon;
  final String label;
  final VoidCallback? onPressed;
  final Color color, iconColor;
  final double size, iconSize;

  @override
  Widget build(BuildContext context) => IconButton(
    onPressed: onPressed,
    icon: GlyphIcon(icon, size: iconSize),
    tooltip: label,
    style: IconButton.styleFrom(
      backgroundColor: color,
      disabledBackgroundColor: color,
      foregroundColor: iconColor,
      disabledForegroundColor: iconColor.withValues(alpha: 0.5),
      fixedSize: Size.square(size),
    ),
  );
}

class Choice extends StatelessWidget {
  const Choice(this.label, {super.key, required this.selected, required this.onTap});
  final String label;
  final bool selected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Semantics(
    selected: selected,
    button: true,
    child: Pill(color: selected ? C.coral : C.panel, textColor: selected ? C.ink : C.text, onTap: onTap, child: Text(label)),
  );
}

/// แผ่นที่เลื่อนขึ้นจากล่าง มีหัวข้อและปุ่มปิด
class Sheet extends StatelessWidget {
  const Sheet({super.key, required this.title, required this.children});
  final String title;
  final List<Widget> children;

  static Future<T?> show<T>(BuildContext context, Widget sheet) => showModalBottomSheet<T>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    backgroundColor: C.ground,
    barrierColor: Colors.transparent,
    shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(24))),
    builder: (_) => sheet,
  );

  @override
  Widget build(BuildContext context) => ConstrainedBox(
    constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(context).height * 0.8),
    child: SingleChildScrollView(
      padding: EdgeInsets.fromLTRB(20, 20, 20, 24 + MediaQuery.viewPaddingOf(context).bottom),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 12,
        children: [
          Row(
            children: [
              Expanded(child: Text(title, style: Theme.of(context).textTheme.titleLarge)),
              RoundButton(Glyph.close, label: 'ปิด', color: C.soft, iconColor: C.text, onPressed: () => Navigator.pop(context)),
            ],
          ),
          ...children,
        ],
      ),
    ),
  );
}

class ErrorLine extends StatelessWidget {
  const ErrorLine(this.text, {super.key});
  final String text;

  @override
  Widget build(BuildContext context) => Semantics(
    liveRegion: true,
    child: Text(
      text,
      style: const TextStyle(color: C.danger, fontWeight: FontWeight.w600),
    ),
  );
}

/// ชื่อช่องอยู่เหนือช่องกรอกเหมือนเว็บ สีและขนาดของชื่อตาม inputDecorationTheme
class Field extends StatelessWidget {
  const Field(this.label, {super.key, this.hint, required this.child});
  final String label;
  final String? hint;
  final Widget child;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 5,
    children: [
      ExcludeSemantics(child: Text(label, style: Theme.of(context).inputDecorationTheme.labelStyle)),
      Semantics(label: label, hint: hint, child: child),
      if (hint != null) ExcludeSemantics(child: Text(hint!, style: Theme.of(context).textTheme.bodySmall)),
    ],
  );
}

/// หัวของหน้าย่อย ปุ่มกลับอยู่หน้าชื่อหน้า
class PageTitle extends StatelessWidget {
  const PageTitle(this.title, {super.key});
  final String title;

  @override
  Widget build(BuildContext context) => Row(
    spacing: 8,
    children: [
      RoundButton(Glyph.back, label: 'กลับ', color: C.soft, iconColor: C.text, onPressed: () => Navigator.pop(context)),
      Expanded(child: Text(title, style: Theme.of(context).textTheme.headlineMedium)),
    ],
  );
}

/// ข้อความกลางหน้าเมื่อไม่มีอะไรให้แสดง
class Empty extends StatelessWidget {
  const Empty({super.key, this.title, required this.text, this.action, this.onAction});
  final String text;
  final String? title, action;
  final VoidCallback? onAction;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(24),
    child: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      spacing: 6,
      children: [
        if (title != null) Text(title!, style: Theme.of(context).textTheme.titleLarge, textAlign: TextAlign.center),
        Text(
          text,
          style: const TextStyle(color: C.muted),
          textAlign: TextAlign.center,
        ),
        if (action != null)
          Padding(
            padding: const EdgeInsets.only(top: 12),
            child: FilledButton(onPressed: onAction, child: Text(action!)),
          ),
      ],
    ),
  );
}

/// แถวตัวเลขในหน้าสรุปและหน้าเหรียญ
class StatRow extends StatelessWidget {
  const StatRow(this.label, this.value, {super.key, this.leading});
  final String label, value;
  final Widget? leading;

  @override
  Widget build(BuildContext context) => MergeSemantics(
    child: Container(
      padding: const EdgeInsets.symmetric(vertical: 14),
      decoration: const BoxDecoration(
        border: Border(top: BorderSide(color: C.line)),
      ),
      child: Row(
        spacing: 12,
        children: [
          ?leading,
          Expanded(child: Text(label)),
          Text(value, style: const TextStyle(fontWeight: FontWeight.w600)),
        ],
      ),
    ),
  );
}
