import 'package:flutter_test/flutter_test.dart';
import 'package:live/api.dart';
import 'package:live/models.dart';
import 'package:live/widgets/email_code.dart';

void main() {
  test('ส่งข้อมูลเดิมพร้อมรหัส ใช้เลขที่ล่าสุด และรหัสผิดยังลองใหม่ได้', () async {
    final sent = <Json>[];
    var codes = 0;
    Future<String?> post(Json body) async {
      sent.add(body);
      if (body['code'] == null) return 'id-${++codes}';
      if (body['code'] != '123456') throw ApiError(400, 'รหัสไม่ถูกต้อง');
      return null;
    }

    final step = CodeStep();
    expect(await step.start({'email': 'a@example.com'}, post), isFalse);
    expect((step.waiting, step.email), (true, 'a@example.com'));
    expect(await step.submit('000000'), isFalse);
    expect((step.waiting, step.error), (true, 'รหัสไม่ถูกต้อง'));
    expect(await step.resend(), isTrue);
    expect(await step.submit('123456'), isTrue);
    expect(step.waiting, isFalse);
    expect(sent.last, {'email': 'a@example.com', 'verification': 'id-2', 'code': '123456'});
  });
}
