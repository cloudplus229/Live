import 'dart:async';

import 'package:flutter/foundation.dart';

/// แสดงพร้อมกันไม่เกิน [atOnce] ชิ้น ที่เหลือรอคิว ถ้าคิวเต็มจะทิ้งชิ้นที่มาทีหลัง
class ShowQueue<T> extends ValueNotifier<List<T>> {
  ShowQueue({required this.atOnce, required this.show, required this.maxWaiting}) : super(const []);
  final int atOnce, maxWaiting;
  final Duration Function(T item) show;
  final _waiting = <T>[];
  final _timers = <Timer>{};

  void add(T item) {
    if (_waiting.length < maxWaiting) _waiting.add(item);
    _next();
  }

  void _next() {
    while (_timers.length < atOnce && _waiting.isNotEmpty) {
      final item = _waiting.removeAt(0);
      value = [...value, item];
      late final Timer timer;
      timer = Timer(show(item), () {
        _timers.remove(timer);
        value = [...value]..remove(item);
        _next();
      });
      _timers.add(timer);
    }
  }

  @override
  void dispose() {
    for (final timer in _timers) {
      timer.cancel();
    }
    super.dispose();
  }
}
