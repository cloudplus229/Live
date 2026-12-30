import 'dart:async';

import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../api.dart';
import '../jpeg.dart';
import '../models.dart';
import '../navigation.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/contact_form.dart';
import '../widgets/icons.dart';
import '../widgets/tab_bar.dart';

final _version = PackageInfo.fromPlatform().then((info) => info.version);

class ProfileView extends StatelessWidget {
  const ProfileView(this.me, {super.key});
  final Me me;

  @override
  Widget build(BuildContext context) => RefreshIndicator(
    onRefresh: app.refresh,
    child: CustomScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      slivers: [
        SliverFillRemaining(
          hasScrollBody: false,
          child: Padding(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(child: AvatarPicker(me)),
                const SizedBox(height: 10),
                Text(
                  me.displayName,
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontSize: 24, height: 1.35, fontWeight: FontWeight.w700),
                ),
                _Username(me.username),
                Text('Level ${number(me.level)}', textAlign: TextAlign.center),
                const SizedBox(height: 18),
                Row(
                  spacing: 10,
                  children: [
                    Expanded(child: _Box('ผู้ติดตาม', me.followers)),
                    Expanded(child: _Box('กำลังติดตาม', me.following)),
                    Expanded(child: _Box('เหรียญ', me.wallet.coins, onTap: () => openPage(context, const CoinsScreen()))),
                  ],
                ),
                const SizedBox(height: 18),
                Material(
                  color: C.panel,
                  borderRadius: BorderRadius.circular(14),
                  clipBehavior: Clip.antiAlias,
                  child: InkWell(
                    onTap: () => openPage(context, const SettingsScreen()),
                    child: Container(
                      constraints: const BoxConstraints(minHeight: 52),
                      padding: const EdgeInsets.symmetric(horizontal: 14),
                      child: const Row(
                        children: [
                          Expanded(
                            child: Text('ตั้งค่า', style: TextStyle(fontWeight: FontWeight.w600)),
                          ),
                          GlyphIcon(Glyph.next),
                        ],
                      ),
                    ),
                  ),
                ),
                const Spacer(),
                const SizedBox(height: 20),
                FilledButton(
                  style: secondaryButton,
                  onPressed: () async {
                    try {
                      await app.logout();
                      mainTab.value = MainTab.home;
                    } catch (e) {
                      if (context.mounted) say(context, errorText(e));
                    }
                  },
                  child: const Text('ออกจากระบบ'),
                ),
                const SizedBox(height: 18),
                FutureBuilder(
                  future: _version,
                  builder: (context, version) => Text('เวอร์ชัน ${version.data ?? ''}', textAlign: TextAlign.center, style: Theme.of(context).textTheme.bodySmall),
                ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

/// แตะรูปเพื่อเปลี่ยน ในหน้าตั้งค่ามีปุ่มลบด้วยเหมือนเว็บ
class AvatarPicker extends StatefulWidget {
  const AvatarPicker(this.me, {super.key, this.removable = false});
  final Me me;
  final bool removable;

  @override
  State<AvatarPicker> createState() => _AvatarPickerState();
}

class _AvatarPickerState extends State<AvatarPicker> {
  bool _busy = false;
  String? _error;

  Future<void> _run(Future<void> Function() save) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await save();
      await app.refresh();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _pick() async {
    final photo = await pickPhoto(size: 512, square: true);
    if (photo != null) await app.api.sendAvatar(photo);
  }

  @override
  Widget build(BuildContext context) {
    final me = widget.me;
    return Column(
      children: [
        Row(
          mainAxisSize: MainAxisSize.min,
          spacing: 14,
          children: [
            Semantics(
              button: true,
              label: me.avatar == null ? 'เพิ่มรูปโปรไฟล์' : 'เปลี่ยนรูปโปรไฟล์',
              child: InkWell(
                customBorder: const CircleBorder(),
                onTap: _busy ? null : () => _run(_pick),
                child: Stack(
                  children: [
                    Avatar(me.displayName, image: me.avatar, size: 112),
                    const Positioned(
                      right: 0,
                      bottom: 0,
                      // ขอบสีพื้นหนา 3 แยกปุ่มออกจากรูป
                      child: CircleAvatar(
                        radius: 17,
                        backgroundColor: C.ground,
                        child: CircleAvatar(
                          radius: 14,
                          backgroundColor: C.soft,
                          child: GlyphIcon(Glyph.edit, size: 16, color: C.text),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (widget.removable && me.avatar != null) TextButton(onPressed: _busy ? null : () => _run(app.api.removeAvatar), child: const Text('ลบรูป')),
          ],
        ),
        if (_error != null) ErrorLine(_error!),
      ],
    );
  }
}

/// แสดงแบบมี @ แต่คัดลอกแบบไม่มี วางในช่องเข้าสู่ระบบได้เลย
class _Username extends StatefulWidget {
  const _Username(this.username);
  final String username;

  @override
  State<_Username> createState() => _UsernameState();
}

class _UsernameState extends State<_Username> {
  Timer? _timer;
  bool _copied = false;

  @override
  void dispose() {
    _timer?.cancel();
    super.dispose();
  }

  Future<void> _copy() async {
    try {
      await Clipboard.setData(ClipboardData(text: widget.username));
    } on PlatformException {
      if (mounted) say(context, 'คัดลอกไม่ได้');
      return;
    }
    if (!mounted) return;
    setState(() => _copied = true);
    _timer?.cancel();
    _timer = Timer(const Duration(milliseconds: 2500), () => setState(() => _copied = false));
  }

  @override
  Widget build(BuildContext context) => Row(
    mainAxisAlignment: MainAxisAlignment.center,
    children: [
      Flexible(
        child: Text(
          '@${widget.username}',
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(color: C.muted),
        ),
      ),
      TextButton.icon(
        onPressed: _copy,
        style: TextButton.styleFrom(
          padding: const EdgeInsets.symmetric(horizontal: 8),
          textStyle: const TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: 14, fontWeight: FontWeight.w600),
        ),
        icon: GlyphIcon(_copied ? Glyph.check : Glyph.copy, size: 16),
        label: Text(_copied ? 'คัดลอกแล้ว' : 'คัดลอก', semanticsLabel: _copied ? 'คัดลอกชื่อผู้ใช้แล้ว' : 'คัดลอกชื่อผู้ใช้'),
      ),
    ],
  );
}

class _Box extends StatelessWidget {
  const _Box(this.label, this.value, {this.onTap});
  final String label;
  final int value;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => Material(
    color: C.panel,
    borderRadius: BorderRadius.circular(14),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 12, horizontal: 4),
        child: Column(
          children: [
            FittedBox(
              child: Text(number(value), style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w700)),
            ),
            FittedBox(child: Text(label, style: const TextStyle(fontSize: 14))),
          ],
        ),
      ),
    ),
  );
}

class CoinsScreen extends StatefulWidget {
  const CoinsScreen({super.key});

  @override
  State<CoinsScreen> createState() => _CoinsScreenState();
}

class _CoinsScreenState extends State<CoinsScreen> {
  bool _busy = false;
  String? _error;

  Future<void> _claim() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await app.api.claimTrial();
      await app.refresh();
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    bottomNavigationBar: const MainTabBar(current: MainTab.me),
    body: SafeArea(
      bottom: false,
      child: ListenableBuilder(
        listenable: app,
        builder: (context, _) {
          final wallet = app.me?.wallet;
          if (wallet == null) return const SizedBox.shrink();
          return ListView(
            padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
            children: [
              const PageTitle('เหรียญ'),
              const SizedBox(height: 18),
              StatRow('เหรียญ', number(wallet.coins)),
              StatRow('เพชรที่ได้รับ', number(wallet.diamonds)),
              const SizedBox(height: 12),
              if (_error != null) ErrorLine(_error!),
              if (wallet.trialReady)
                FilledButton(onPressed: _busy ? null : _claim, child: const Text('รับฟรี $trialCoins เหรียญ'))
              else
                Text('รับเหรียญทดลองได้วันละครั้ง กลับมารับใหม่พรุ่งนี้', style: Theme.of(context).textTheme.bodySmall),
            ],
          );
        },
      ),
    ),
  );
}

class SettingsScreen extends StatefulWidget {
  const SettingsScreen({super.key});

  @override
  State<SettingsScreen> createState() => _SettingsScreenState();
}

class _SettingsScreenState extends State<SettingsScreen> {
  final _name = TextEditingController(text: app.me?.displayName);
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await app.api.rename(_name.text);
      await app.refresh();
      if (mounted) say(context, 'บันทึกชื่อแล้ว');
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changeServer() async {
    Navigator.of(context).popUntil((route) => route.isFirst);
    mainTab.value = MainTab.home;
    await app.forgetServer();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    bottomNavigationBar: const MainTabBar(current: MainTab.me),
    body: SafeArea(
      bottom: false,
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 24, 20, 24),
        children: [
          const PageTitle('ตั้งค่า'),
          const SizedBox(height: 18),
          ListenableBuilder(
            listenable: app,
            builder: (_, _) => switch (app.me) {
              final me? => Center(child: AvatarPicker(me, removable: true)),
              null => const SizedBox.shrink(),
            },
          ),
          const SizedBox(height: 18),
          Field(
            'ชื่อที่แสดง',
            child: TextField(
              controller: _name,
              maxLength: maxNameLength,
              decoration: InputDecoration(counterText: '', errorText: _error),
            ),
          ),
          const SizedBox(height: 14),
          FilledButton(onPressed: _busy ? null : _save, child: const Text('บันทึก')),
          const SizedBox(height: 20),
          ListenableBuilder(
            listenable: app,
            builder: (_, _) => switch (app.me?.contact) {
              final contact? => Padding(padding: const EdgeInsets.only(bottom: 20), child: ContactForm(contact)),
              null => const SizedBox.shrink(),
            },
          ),
          StatRow('ชื่อผู้ใช้', '@${app.me?.username ?? ''}'),
          if (app.me?.googleLinked ?? false) const StatRow('Google', 'เชื่อมแล้ว'),
          if (app.canChangeServer && app.hasServer) ...[
            StatRow('เว็บที่ต่ออยู่', app.api.server.host),
            const SizedBox(height: 4),
            FilledButton(style: secondaryButton, onPressed: _changeServer, child: const Text('ออกจากระบบและเปลี่ยนเว็บ')),
          ],
          if (app.me?.admin ?? false) ...[
            const SizedBox(height: 12),
            FilledButton(style: secondaryButton, onPressed: () => openLink(context, '/admin'), child: const Text('เข้าหลังบ้านในเบราว์เซอร์')),
          ],
        ],
      ),
    ),
  );
}
