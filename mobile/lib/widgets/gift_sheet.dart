import 'dart:math';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import 'common.dart';

const _quantities = [1, 5, 10, 99];

/// รหัสสุ่มแบบ UUID v4
String newKey() {
  final random = Random.secure();
  final bytes = List.generate(16, (_) => random.nextInt(256));
  bytes[6] = bytes[6] & 0x0f | 0x40;
  bytes[8] = bytes[8] & 0x3f | 0x80;
  final hex = bytes.map((b) => b.toRadixString(16).padLeft(2, '0')).join();
  return [hex.substring(0, 8), hex.substring(8, 12), hex.substring(12, 16), hex.substring(16, 20), hex.substring(20)].join('-');
}

class GiftSheet extends StatefulWidget {
  const GiftSheet({super.key, required this.roomId, required this.onLogin});
  final String roomId;
  final VoidCallback onLogin;

  @override
  State<GiftSheet> createState() => _GiftSheetState();
}

class _GiftSheetState extends State<GiftSheet> {
  List<Gift>? _gifts;
  Wallet? _wallet;
  String? _chosen;
  int _quantity = 1;
  final _scroll = ScrollController();
  bool _busy = false;
  String? _error;

  /// ใช้ key เดิมจนกว่าจะรู้ผล กดซ้ำหลังเน็ตหลุดจึงไม่ถูกหักสองครั้ง
  ({String order, String key})? _pending;

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _scroll.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    try {
      final data = await app.api.gifts();
      if (!mounted) return;
      setState(() {
        _gifts = data.gifts;
        _wallet = data.wallet;
        if (!data.gifts.any((g) => g.id == _chosen)) _chosen = data.gifts.firstOrNull?.id;
      });
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    }
  }

  Future<bool> _run(Future<Wallet> Function() work) async {
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final wallet = await work();
      if (mounted) setState(() => _wallet = wallet);
      return true;
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
      // ราคาหรือรายการของขวัญเปลี่ยนไปจากที่เห็น โหลดใหม่แล้วให้ผู้ใช้ตัดสินใจเอง
      if (e is ApiError && const [404, 409].contains(e.status)) {
        _pending = null;
        await _load();
      }
      return false;
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _send(Gift gift) async {
    final order = '${gift.id}:$_quantity:${gift.price}';
    if (_pending?.order != order) _pending = (order: order, key: newKey());
    if (await _run(() => app.api.sendGift(widget.roomId, gift: gift, quantity: _quantity, key: _pending!.key))) _pending = null;
  }

  @override
  Widget build(BuildContext context) {
    final gifts = _gifts;
    final wallet = _wallet;
    final gift = gifts?.where((g) => g.id == _chosen).firstOrNull;
    final screen = MediaQuery.sizeOf(context).height;
    // เลื่อนเฉพาะรายการของขวัญ ปุ่มส่งจึงอยู่บนจอเสมอ 300 คือความสูงของส่วนอื่นในแผ่น
    final listHeight = max(120.0, min(screen * 0.42, screen * 0.8 - 300 - MediaQuery.viewPaddingOf(context).bottom));
    final cost = (gift?.price ?? 0) * _quantity;
    return Sheet(
      title: 'ส่งของขวัญ',
      children: [
        if (gifts == null && _error == null)
          const Center(
            child: Padding(padding: EdgeInsets.all(40), child: CircularProgressIndicator()),
          ),
        if (gifts != null)
          ConstrainedBox(
            constraints: BoxConstraints(maxHeight: listHeight),
            child: Scrollbar(
              controller: _scroll,
              thumbVisibility: true,
              child: SingleChildScrollView(
                controller: _scroll,
                padding: const EdgeInsets.only(right: 12),
                child: LayoutBuilder(
                  builder: (_, box) => Wrap(
                    spacing: 6,
                    runSpacing: 6,
                    children: [for (final g in gifts) SizedBox(width: (box.maxWidth - 18) / 4 - 0.01, child: _tile(g))],
                  ),
                ),
              ),
            ),
          ),
        if (_error != null) ErrorLine(_error!),
        if (gifts != null && wallet == null) FilledButton(onPressed: widget.onLogin, child: const Text('เข้าสู่ระบบเพื่อส่งของขวัญ')),
        if (wallet != null) ...[
          Wrap(
            spacing: 8,
            runSpacing: 8,
            children: [for (final n in _quantities) Choice('×$n', selected: n == _quantity, onTap: () => setState(() => _quantity = n))],
          ),
          Row(
            children: [
              Expanded(
                child: Text.rich(
                  TextSpan(
                    children: [
                      const TextSpan(text: 'เหรียญ '),
                      TextSpan(
                        text: number(wallet.coins),
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ],
                  ),
                ),
              ),
              if (wallet.trialReady) TextButton(onPressed: _busy ? null : () => _run(app.api.claimTrial), child: const Text('รับฟรี $trialCoins เหรียญ')),
            ],
          ),
          FilledButton(onPressed: _busy || gift == null || cost > wallet.coins ? null : () => _send(gift), child: Text(cost > wallet.coins ? 'เหรียญไม่พอ' : 'ส่ง ${number(cost)} เหรียญ')),
        ],
      ],
    );
  }

  Widget _tile(Gift gift) {
    final chosen = gift.id == _chosen;
    return Semantics(
      selected: chosen,
      button: true,
      child: InkWell(
        borderRadius: BorderRadius.circular(14),
        onTap: () => setState(() => _chosen = gift.id),
        child: Container(
          padding: const EdgeInsets.fromLTRB(2, 10, 2, 8),
          decoration: BoxDecoration(
            color: chosen ? C.panel : null,
            border: Border.all(color: chosen ? C.coralText : Colors.transparent, width: 2),
            borderRadius: BorderRadius.circular(14),
          ),
          child: Column(
            children: [
              ServerImage(gift.image, size: 60),
              // ชื่อยาวย่อลงแทนการตัดกลางคำ
              FittedBox(
                fit: BoxFit.scaleDown,
                child: Text(gift.name, style: const TextStyle(fontSize: 14)),
              ),
              FittedBox(
                child: Text('${number(gift.price)} เหรียญ', style: const TextStyle(fontSize: 13, color: C.muted)),
              ),
            ],
          ),
        ),
      ),
    );
  }
}
