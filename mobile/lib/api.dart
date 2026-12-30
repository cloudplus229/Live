import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:http/http.dart' as http;

import 'models.dart';

class ApiError implements Exception {
  ApiError(this.status, this.message);

  /// 0 คือต่อเซิร์ฟเวอร์ไม่ได้
  final int status;
  final String message;

  @override
  String toString() => message;
}

String errorText(Object e) => e is ApiError ? e.message : 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง';

/// คุยกับ API เดียวกับเว็บ และเข้าสู่ระบบด้วยคุกกี้เดียวกัน
class Api {
  Api(this.server, {this.session, this.onSession, http.Client? client}) : _client = client ?? http.Client();

  static const _cookie = 'live_session';
  static const _timeout = Duration(seconds: 15);

  final Uri server;
  final http.Client _client;
  String? session;

  /// เรียกเมื่อเข้าหรือออกจากระบบ ให้เก็บค่าไว้ใช้ตอนเปิดแอปครั้งหน้า
  final void Function(String? session)? onSession;

  Uri url(String path) => server.resolve(path);

  Map<String, String> get _auth => {if (session != null) 'Cookie': '$_cookie=$session'};

  Future<Json> get(String path) => _send('GET', path);
  Future<Json> post(String path, [Json body = const {}]) => _send('POST', path, body: utf8.encode(jsonEncode(body)), type: 'application/json');
  Future<Json> delete(String path) => _send('DELETE', path);
  Future<Json> postJpeg(String path, Uint8List image) => _send('POST', path, body: image, type: 'image/jpeg');

  Future<Json> _send(String method, String path, {List<int>? body, String? type}) {
    final request = http.Request(method, url(path));
    if (type != null) request.headers['Content-Type'] = type;
    if (body != null) request.bodyBytes = body;
    return _read(request);
  }

  Future<Json> _read(http.BaseRequest request) async {
    request.headers.addAll(_auth);
    final http.Response response;
    try {
      response = await http.Response.fromStream(await _client.send(request)).timeout(_timeout);
    } catch (_) {
      throw ApiError(0, 'ต่ออินเทอร์เน็ตไม่ได้ ลองใหม่อีกครั้ง');
    }
    _readSession(response.headers['set-cookie']);
    Object? data;
    try {
      data = jsonDecode(utf8.decode(response.bodyBytes));
    } catch (_) {
      // หน้าผิดพลาดของเซิร์ฟเวอร์ด้านหน้าไม่ใช่ JSON
    }
    if (response.statusCode >= 400 || data is! Json) {
      final error = data is Json ? data['error'] : null;
      throw ApiError(response.statusCode, error is String ? error : 'ระบบขัดข้อง ลองใหม่อีกครั้ง');
    }
    return data;
  }

  void _readSession(String? header) {
    final match = header == null ? null : RegExp('(?:^|[,\\s])$_cookie=([^;,]*)').firstMatch(header);
    if (match == null) return;
    final value = match[1]!;
    session = value.isEmpty ? null : value;
    onSession?.call(session);
  }

  /// ข้อความที่เซิร์ฟเวอร์ส่งมาเรื่อย ๆ (Server-Sent Events) จบเมื่อสายหลุดหรือเงียบนานเกินไป
  Stream<String> events(String path, {required void Function() onOpen}) async* {
    // แยก client ต่อสาย ปิดแล้วสายหลุดทันที ไม่กระทบคำขออื่น
    final client = http.Client();
    try {
      final request = http.Request('GET', url(path))..headers.addAll({..._auth, 'Accept': 'text/event-stream'});
      final response = await client.send(request).timeout(_timeout);
      if (response.statusCode != 200) throw ApiError(response.statusCode, 'ต่อสายแชตไม่ได้');
      onOpen();
      // เซิร์ฟเวอร์ส่งสัญญาณทุก 20 วินาที ถ้าเงียบกว่านั้นแปลว่าสายตายแล้ว
      final lines = response.stream.timeout(const Duration(seconds: 50)).transform(utf8.decoder).transform(const LineSplitter());
      await for (final line in lines) {
        if (line.startsWith('data:')) yield line.substring(5).trimLeft();
      }
    } finally {
      client.close();
    }
  }

  // หน้าแรก
  Future<List<Room>> rooms({String? category, bool following = false, String? search}) async {
    final path = Uri(path: '/api/rooms', queryParameters: {'category': ?category, if (following) 'following': '1', 'q': ?search});
    return [for (final r in (await get('$path'))['rooms']) Room.fromJson(r)];
  }

  Future<List<PromoBanner>> banners() async => [for (final b in (await get('/api/banners'))['banners']) PromoBanner.fromJson(b)];

  // Timeline
  /// [before] คือค่า next ของหน้าก่อน next เป็น null เมื่อไม่มีโพสต์เก่ากว่านี้
  Future<({List<Post> posts, int? next})> posts({int? before}) async {
    final data = await get('/api/posts${before == null ? '' : '?before=$before'}');
    return (posts: [for (final p in data['posts']) Post.fromJson(p)], next: (data['next'] as num?)?.toInt());
  }

  Future<void> sendPost(String text, Uint8List? jpeg) {
    final request = http.MultipartRequest('POST', url('/api/posts'))..fields['text'] = text;
    if (jpeg != null) request.files.add(http.MultipartFile.fromBytes('image', jpeg, filename: 'post.jpg'));
    return _read(request);
  }

  Future<void> deletePost(String id) => delete('/api/posts/$id');

  // บัญชี
  Future<Me?> me() async {
    final me = (await get('/api/me'))['me'];
    return me == null ? null : Me.fromJson(me);
  }

  Future<void> login(String username, String password) => post('/api/auth/login', {'username': username, 'password': password});

  /// ทั้งสองคืนเลขที่ของรหัสเมื่อต้องยืนยันอีเมลก่อน ให้ส่งข้อมูลเดิมมาอีกครั้งพร้อม verification และ code
  Future<String?> register(Json body) async => (await post('/api/auth/register', body))['verify'];
  Future<String?> saveContact(Json body) async => (await post('/api/me/contact', body))['verify'];
  Future<void> logout() => post('/api/auth/logout');
  Future<void> rename(String displayName) => post('/api/me', {'displayName': displayName});
  Future<void> sendAvatar(Uint8List jpeg) => postJpeg('/api/me/avatar', jpeg);
  Future<void> removeAvatar() => delete('/api/me/avatar');
  Future<Wallet> claimTrial() async => Wallet.fromJson((await post('/api/wallet/trial'))['wallet']);

  // ห้อง
  Future<Room> room(String id) async => Room.fromJson((await get('/api/rooms/$id'))['room']);
  Future<String> createRoom(String title, String category) async => (await post('/api/rooms', {'title': title, 'category': category}))['id'];
  Future<Room> endRoom(String id) async => Room.fromJson((await post('/api/rooms/$id/end'))['room']);
  Future<void> sendCover(String id, Uint8List jpeg, {required bool custom}) => postJpeg('/api/rooms/$id/cover${custom ? '?custom=1' : ''}', jpeg);
  Future<void> removeCover(String id) => delete('/api/rooms/$id/cover');
  Future<bool> isFollowing(String hostId) async => (await get('/api/hosts/$hostId/follow'))['following'];
  Future<bool> follow(String hostId, bool following) async => (await post('/api/hosts/$hostId/follow', {'following': following}))['following'];

  // แชตและของขวัญ
  Future<List<ChatMessage>> messages(String roomId) async => [for (final m in (await get('/api/rooms/$roomId/chat'))['messages']) ChatMessage.fromJson(m)];
  Future<ChatMessage> sendMessage(String roomId, String text) async => ChatMessage.fromJson((await post('/api/rooms/$roomId/chat', {'text': text}))['message']);
  Future<({List<Gift> gifts, Wallet? wallet})> gifts() async {
    final data = await get('/api/gifts');
    return (gifts: [for (final g in data['gifts']) Gift.fromJson(g)], wallet: data['wallet'] == null ? null : Wallet.fromJson(data['wallet']));
  }

  Future<Wallet> sendGift(String roomId, {required Gift gift, required int quantity, required String key}) async =>
      Wallet.fromJson((await post('/api/rooms/$roomId/gifts', {'giftId': gift.id, 'quantity': quantity, 'price': gift.price, 'key': key}))['wallet']);
  Future<List<ReceivedGift>> receivedGifts(String roomId) async => [for (final g in (await get('/api/rooms/$roomId/gifts'))['gifts']) ReceivedGift.fromJson(g)];
  Future<List<Supporter>> supporters(String roomId) async => [for (final s in (await get('/api/rooms/$roomId/supporters'))['supporters']) Supporter.fromJson(s)];

  // วิดีโอ
  Future<({Uri url, String token})> join(String roomId) => _media('/api/rooms/$roomId/join');
  Future<({Uri url, String token})> start(String roomId) => _media('/api/rooms/$roomId/start');
  Future<({Uri url, String token})> _media(String path) async {
    final data = await post(path);
    return (url: url(data['url']), token: data['token'] as String);
  }

  void close() => _client.close();
}
