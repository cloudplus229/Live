import 'package:flutter_test/flutter_test.dart';
import 'package:live/models.dart';
import 'package:live/widgets/gift_effects.dart';

GiftEvent gift(int? price, {String effect = 'spotlight'}) =>
    GiftEvent.fromJson({'id': '1', 'sender': 'ก', 'name': 'ข', 'image': '/x.webp', 'effect': effect, 'quantity': 1, 'price': ?price, 'roomDiamonds': 0, 'chatId': 1});

void main() {
  test('ของขวัญราคาสูงเล่นนานขึ้น เว็บรุ่นเก่าที่ไม่ส่งราคาเล่นแบบเดิม', () {
    expect([null, 1999, 2000, 4999, 5000].map((p) => effectTime(gift(p)).inMilliseconds), [4600, 4600, 6500, 6500, 8500]);
    expect(effectTime(gift(5000, effect: 'float')), floatTime);
  });

  test('ฉากที่ยาวขึ้นเดินต่อเนื่อง ไม่ย้อน และจบที่ท้ายฉากเดิม', () {
    for (final total in [4.6, 6.5, 8.5]) {
      var last = 0.0;
      for (var t = 0.0; t <= total; t += 0.01) {
        final now = sceneTime(t, total);
        expect(now - last, inInclusiveRange(0, 0.0101));
        last = now;
      }
      expect(sceneTime(total, total), closeTo(4.6, 1e-9));
    }
  });
}
