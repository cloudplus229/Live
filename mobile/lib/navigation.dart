import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:url_launcher/url_launcher.dart';

import 'api.dart';
import 'screens/host.dart';
import 'screens/login.dart';
import 'screens/profile.dart';
import 'screens/search.dart';
import 'screens/watch.dart';
import 'state.dart';
import 'widgets/common.dart';

/// หน้าหลักในแถบล่าง เหมือนแถบล่างของเว็บบนโทรศัพท์
enum MainTab { home, timeline, level, me }

final mainTab = ValueNotifier(MainTab.home);

/// ปิดหน้าที่เปิดซ้อนอยู่แล้วไปแท็บนั้น
Future<void> openTab(BuildContext context, MainTab tab) async {
  if (tab.index >= MainTab.level.index && !await requireLogin(context)) return;
  if (!context.mounted) return;
  Navigator.popUntil(context, (route) => route.isFirst);
  mainTab.value = tab;
  // เหรียญ ผู้ติดตาม และระดับอาจเปลี่ยนไปแล้ว
  if (tab.index >= MainTab.level.index) unawaited(app.refresh());
}

Future<void> goLive(BuildContext context) async {
  if (!await requireLogin(context, purpose: 'แล้วเริ่มไลฟ์ของคุณได้เลย') || !context.mounted) return;
  await Navigator.push(context, MaterialPageRoute<void>(fullscreenDialog: true, builder: (_) => const HostScreen()));
  unawaited(app.refresh());
}

Future<void> openPage(BuildContext context, Widget page) => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => page));

Future<void> openCoins(BuildContext context) async {
  if (await requireLogin(context) && context.mounted) await openPage(context, const CoinsScreen());
}

Future<void> openRoom(BuildContext context, String id) async {
  try {
    final room = await app.api.room(id);
    if (context.mounted) await openPage(context, WatchScreen(room));
  } catch (e) {
    if (context.mounted) say(context, errorText(e));
  }
}

/// ลิงก์ของแบนเนอร์ หน้าที่แอปไม่มีจะเปิดในเบราว์เซอร์
Future<void> openLink(BuildContext context, String link) async {
  final uri = app.api.url(link);
  if (link.startsWith('/')) {
    switch (uri.pathSegments) {
      case ['timeline']:
        return openTab(context, MainTab.timeline);
      case ['level']:
        return openTab(context, MainTab.level);
      case ['me']:
        return openTab(context, MainTab.me);
      case ['me', 'coins']:
        return openCoins(context);
      case ['go-live']:
        return goLive(context);
      case ['search']:
        return openPage(context, SearchScreen(first: uri.queryParameters['q'] ?? ''));
      case ['room', final id]:
        return openRoom(context, id);
    }
  }
  final opened = await launchUrl(uri, mode: LaunchMode.externalApplication).catchError((_) => false);
  if (!opened && context.mounted) say(context, 'เปิดลิงก์ไม่ได้');
}
