import 'package:flutter/foundation.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/icons.dart';

/// ถามที่อยู่เว็บเมื่อเปิดครั้งแรก ไม่มีหน้านี้ถ้าใส่ SERVER ไว้ตอนสร้างแอป
class ServerScreen extends StatefulWidget {
  const ServerScreen({super.key});

  @override
  State<ServerScreen> createState() => _ServerScreenState();
}

class _ServerScreenState extends State<ServerScreen> {
  final _address = TextEditingController();
  bool _busy = false;
  String? _error;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _connect() async {
    final server = parseServer(_address.text, allowHttp: kDebugMode);
    if (server == null) return setState(() => _error = 'ใส่ที่อยู่เว็บ เช่น live.example.com');
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await app.connect(server);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            spacing: 14,
            children: [
              const Center(child: LogoMark(size: 72)),
              Text('ต่อกับเว็บ Live', style: Theme.of(context).textTheme.headlineMedium, textAlign: TextAlign.center),
              const Text(
                'ใส่โดเมนที่ใช้เปิดเว็บ ใส่ครั้งเดียว',
                style: TextStyle(color: C.muted),
                textAlign: TextAlign.center,
              ),
              Field(
                'ที่อยู่เว็บ',
                child: TextField(
                  controller: _address,
                  keyboardType: TextInputType.url,
                  autocorrect: false,
                  enableSuggestions: false,
                  decoration: const InputDecoration(hintText: 'live.example.com'),
                  onSubmitted: (_) => _connect(),
                ),
              ),
              if (_error != null) ErrorLine(_error!),
              FilledButton(onPressed: _busy ? null : _connect, child: Text(_busy ? 'กำลังต่อ' : 'ต่อ')),
            ],
          ),
        ),
      ),
    ),
  );
}
