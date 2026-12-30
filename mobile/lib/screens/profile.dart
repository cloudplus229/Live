import 'dart:async';

import 'package:material_ui/material_ui.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';

final _version = PackageInfo.fromPlatform().then((info) => info.version);

void _say(BuildContext context, String text) => ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(text)));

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
            padding: const EdgeInsets.all(20),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(child: Avatar(me.displayName, size: 112)),
                const SizedBox(height: 10),
                Text(me.displayName, textAlign: TextAlign.center, style: Theme.of(context).textTheme.headlineMedium),
                Text('Level ${number(me.level)}', textAlign: TextAlign.center),
                const SizedBox(height: 20),
                Row(
                  spacing: 10,
                  children: [
                    Expanded(child: _Box('ผู้ติดตาม', me.followers)),
                    Expanded(child: _Box('กำลังติดตาม', me.following)),
                    Expanded(
                      child: _Box('เหรียญ', me.wallet.coins, onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const CoinsScreen()))),
                    ),
                  ],
                ),
                const SizedBox(height: 18),
                Material(
                  color: C.panel,
                  borderRadius: BorderRadius.circular(14),
                  clipBehavior: Clip.antiAlias,
                  child: ListTile(
                    title: const Text('ตั้งค่า', style: TextStyle(fontWeight: FontWeight.w600)),
                    trailing: const Icon(Icons.chevron_right_rounded),
                    onTap: () => Navigator.push(context, MaterialPageRoute<void>(builder: (_) => const SettingsScreen())),
                  ),
                ),
                const Spacer(),
                const SizedBox(height: 20),
                FilledButton(
                  style: secondaryButton,
                  onPressed: () async {
                    try {
                      await app.logout();
                    } catch (e) {
                      if (context.mounted) _say(context, errorText(e));
                    }
                  },
                  child: const Text('ออกจากระบบ'),
                ),
                const SizedBox(height: 12),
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
    appBar: AppBar(title: const Text('เหรียญ')),
    body: ListenableBuilder(
      listenable: app,
      builder: (context, _) {
        final wallet = app.me?.wallet;
        if (wallet == null) return const SizedBox.shrink();
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            StatRow('เหรียญ', number(wallet.coins)),
            StatRow('เพชรที่ได้รับ', number(wallet.diamonds)),
            const SizedBox(height: 12),
            if (_error != null) ErrorLine(_error!),
            if (wallet.trialReady)
              FilledButton(onPressed: _busy ? null : _claim, child: const Text('รับฟรี 1,000 เหรียญ'))
            else
              Text('รับเหรียญทดลองได้วันละครั้ง กลับมารับใหม่พรุ่งนี้', style: Theme.of(context).textTheme.bodySmall),
          ],
        );
      },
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
      if (mounted) _say(context, 'บันทึกแล้ว');
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _changeServer() async {
    Navigator.of(context).popUntil((route) => route.isFirst);
    await app.forgetServer();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('ตั้งค่า')),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        TextField(
          controller: _name,
          maxLength: maxNameLength,
          decoration: InputDecoration(counterText: '', labelText: 'ชื่อที่แสดง', errorText: _error),
        ),
        const SizedBox(height: 14),
        FilledButton(onPressed: _busy ? null : _save, child: const Text('บันทึกชื่อ')),
        const SizedBox(height: 20),
        StatRow('ชื่อผู้ใช้', '@${app.me?.username ?? ''}'),
        if (app.canChangeServer && app.hasServer) ...[
          StatRow('เว็บที่ต่ออยู่', app.api.server.host),
          const SizedBox(height: 12),
          FilledButton(style: secondaryButton, onPressed: _changeServer, child: const Text('ออกจากระบบและเปลี่ยนเว็บ')),
        ],
      ],
    ),
  );
}
