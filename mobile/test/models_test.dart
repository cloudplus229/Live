import 'package:flutter_test/flutter_test.dart';
import 'package:live/models.dart';
import 'package:live/widgets/gift_sheet.dart';

ChatMessage chat(int id, [String text = '']) => ChatMessage.fromJson({'id': id, 'name': 'ก', 'text': text, 'host': false});

void main() {
  test('เบอร์ไทยอ่านง่าย เบอร์อื่นคงเดิม', () {
    expect(['+66812345678', '+6621234567', '+14155550100', ''].map(formatPhone), ['081-234-5678', '02-123-4567', '+14155550100', '']);
  });

  test('ที่อยู่เว็บรับเฉพาะ HTTPS', () {
    expect('${parseServer(' live.example.com ')}', 'https://live.example.com');
    expect('${parseServer('https://live.example.com/room/1?x=1')}', 'https://live.example.com');
    expect('${parseServer('live.example.com:8443')}', 'https://live.example.com:8443');
    for (final bad in ['', 'live', 'http://live.example.com', 'https://a@live.example.com', 'ftp://live.example.com']) {
      expect(parseServer(bad), isNull, reason: bad);
    }
    expect('${parseServer('http://localhost:3000', allowHttp: true)}', 'http://localhost:3000');
  });

  test('รวมแชตไม่ซ้ำ เรียงตามลำดับ และเก็บเท่าที่กำหนด', () {
    final merged = mergeMessages([chat(2, 'เดิม'), chat(5)], [chat(3), chat(2, 'ใหม่')]);
    expect(merged.map((m) => m.id), [2, 3, 5]);
    expect(merged.first.text, 'เดิม');
    expect(mergeMessages([chat(1), chat(2)], [chat(3)], keep: 2).map((m) => m.id), [2, 3]);
  });

  test('ตัวเลข เวลา และอักษรแรกของชื่อ', () {
    expect([0, 999, 1000, 1234567, -5000].map(number), ['0', '999', '1,000', '1,234,567', '−5,000']);
    expect(clock(const Duration(seconds: 65)), '01:05');
    expect(clock(const Duration(hours: 1, seconds: 5)), '1:00:05');
    expect(clock(const Duration(seconds: -3)), '00:00');
    expect(['ใบเตย', 'น้ำฝน', 'เ', 'Nina'].map(initial), ['บ', 'น', 'เ', 'N']);
  });

  test('วันที่เป็นเวลาไทยและปี พ.ศ. เหมือนเว็บ', () {
    expect(thaiDateTime(DateTime.parse('2026-12-30T11:43:00Z')), '30 ธ.ค. 2569 18:43');
    expect(thaiDateTime(DateTime.parse('2026-01-05T17:05:00Z')), '6 ม.ค. 2569 00:05');
  });

  test('รหัสคำสั่งซื้อเป็น UUID ที่เซิร์ฟเวอร์รับ', () {
    expect(newKey(), matches(RegExp(r'^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$')));
    expect(newKey(), isNot(newKey()));
  });
}
