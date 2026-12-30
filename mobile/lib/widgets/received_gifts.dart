import 'dart:async';

import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import 'common.dart';

/// ของขวัญที่ผู้ไลฟ์ได้รับในห้องนี้ โหลดใหม่เมื่อ [count] เปลี่ยน
class ReceivedGifts extends StatefulWidget {
  const ReceivedGifts(this.roomId, {super.key, this.count});
  final String roomId;
  final ValueNotifier<int>? count;

  @override
  State<ReceivedGifts> createState() => _ReceivedGiftsState();
}

class _ReceivedGiftsState extends State<ReceivedGifts> {
  List<ReceivedGift>? _gifts;
  String? _error;
  Timer? _timer;

  @override
  void initState() {
    super.initState();
    widget.count?.addListener(_soon);
    _load();
  }

  @override
  void dispose() {
    widget.count?.removeListener(_soon);
    _timer?.cancel();
    super.dispose();
  }

  /// รวมชิ้นที่มาติด ๆ กันเป็นการโหลดครั้งเดียว
  void _soon() => _timer ??= Timer(const Duration(milliseconds: 500), () {
    _timer = null;
    _load();
  });

  Future<void> _load() async {
    try {
      final gifts = await app.api.receivedGifts(widget.roomId);
      if (!mounted) return;
      setState(() {
        _gifts = gifts;
        _error = null;
      });
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    }
  }

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      if (_error != null) ErrorLine(_error!),
      if (_gifts?.isEmpty ?? false) const Text('ยังไม่มีใครส่งของขวัญ', style: TextStyle(color: C.muted)),
      for (final g in _gifts ?? const <ReceivedGift>[])
        Container(
          padding: const EdgeInsets.symmetric(vertical: 8),
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: C.line)),
          ),
          child: Row(
            spacing: 12,
            children: [
              ServerImage(g.image, size: 44),
              Expanded(
                child: Text.rich(
                  TextSpan(
                    children: [
                      TextSpan(
                        text: '${g.sender}\n',
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      TextSpan(text: 'ส่ง${g.name} ×${g.quantity}'),
                    ],
                  ),
                ),
              ),
              Text('${number(g.diamonds)} เพชร\n${two(g.at.toLocal().hour)}:${two(g.at.toLocal().minute)}', textAlign: TextAlign.right, style: Theme.of(context).textTheme.bodySmall),
            ],
          ),
        ),
    ],
  );
}
