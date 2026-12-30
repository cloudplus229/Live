import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:live/api.dart';

final server = Uri.parse('https://live.example.com');
http.Response json(Object body, {int status = 200, Map<String, String> headers = const {}}) =>
    http.Response.bytes(utf8.encode(jsonEncode(body)), status, headers: {'content-type': 'application/json', ...headers});

void main() {
  test('จำคุกกี้หลังเข้าสู่ระบบ ส่งกลับทุกคำขอ และลืมเมื่อออก', () async {
    final saved = <String?>[];
    final sent = <String?>[];
    final api = Api(
      server,
      onSession: saved.add,
      client: MockClient((request) async {
        sent.add(request.headers['Cookie']);
        final cookie = switch (request.url.path) {
          '/api/auth/login' => 'live_session=abc-123_x; Path=/; Expires=Fri, 29 Jan 2027 08:00:00 GMT; Max-Age=2592000; Secure; HttpOnly; SameSite=lax',
          '/api/auth/logout' => 'live_session=; Path=/; Expires=Thu, 01 Jan 1970 00:00:00 GMT',
          _ => null,
        };
        return json({'ok': true, 'me': null}, headers: {'set-cookie': ?cookie});
      }),
    );
    await api.login('mali', 'password-123');
    await api.me();
    await api.logout();
    await api.me();
    expect(saved, ['abc-123_x', null]);
    expect(sent, [null, 'live_session=abc-123_x', 'live_session=abc-123_x', null]);
  });

  test('แสดงข้อความผิดพลาดของเซิร์ฟเวอร์ และไม่พังเมื่อคำตอบไม่ใช่ JSON', () async {
    Future<ApiError> failing(http.Client client) async {
      try {
        await Api(server, client: client).me();
      } on ApiError catch (e) {
        return e;
      }
      fail('ต้องผิดพลาด');
    }

    final refused = await failing(MockClient((_) async => json({'error': 'เหรียญไม่พอ'}, status: 402)));
    expect((refused.status, refused.message), (402, 'เหรียญไม่พอ'));
    expect((await failing(MockClient((_) async => http.Response('<html>Bad gateway</html>', 502)))).status, 502);
    expect((await failing(MockClient((_) async => throw http.ClientException('offline')))).status, 0);
  });

  test('กรองห้องตามหมวดและคนที่ติดตาม', () async {
    final urls = <String>[];
    final api = Api(
      server,
      client: MockClient((request) async {
        urls.add('${request.url}');
        return json({'rooms': <Object>[]});
      }),
    );
    await api.rooms();
    await api.rooms(category: 'ดนตรี');
    await api.rooms(following: true);
    expect(urls.first, startsWith('https://live.example.com/api/rooms'));
    expect(Uri.parse(urls[1]).queryParameters, {'category': 'ดนตรี'});
    expect(Uri.parse(urls[2]).queryParameters, {'following': '1'});
  });
}
