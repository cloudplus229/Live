import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'api.dart';
import 'models.dart';

/// ใส่ตอนสร้างแอปด้วย --dart-define=SERVER=live.example.com ถ้าไม่ใส่ แอปจะถามเมื่อเปิดครั้งแรก
const _builtIn = String.fromEnvironment('SERVER');

/// เซิร์ฟเวอร์และบัญชีที่ใช้อยู่ มีชุดเดียวทั้งแอป
class AppState extends ChangeNotifier {
  static const _serverKey = 'server';
  static const _sessionKey = 'session';
  static const _secure = FlutterSecureStorage();

  Api? _api;
  Me? me;
  bool ready = false;

  Api get api => _api!;
  bool get hasServer => _api != null;
  bool get canChangeServer => _builtIn.isEmpty;

  Future<void> load() async {
    final saved = _builtIn.isNotEmpty ? _builtIn : (await SharedPreferences.getInstance()).getString(_serverKey);
    final server = saved == null ? null : parseServer(saved, allowHttp: kDebugMode);
    if (server != null) {
      _api = _open(server, await _secure.read(key: _sessionKey).catchError((_) => null));
      await refresh();
    }
    ready = true;
    notifyListeners();
  }

  Api _open(Uri server, String? session) => Api(server, session: session, onSession: _saveSession);

  void _saveSession(String? session) {
    final saving = session == null ? _secure.delete(key: _sessionKey) : _secure.write(key: _sessionKey, value: session);
    // ถ้าเครื่องเก็บไม่ได้ ยังใช้ต่อได้จนกว่าจะปิดแอป
    unawaited(saving.catchError((Object e) => debugPrint('เก็บการเข้าสู่ระบบไม่ได้: $e')));
  }

  /// ลองต่อก่อนจำ จะได้รู้ทันทีว่าพิมพ์ผิดหรือเซิร์ฟเวอร์เป็นรุ่นเก่า
  Future<void> connect(Uri server) async {
    final api = _open(server, null);
    try {
      await api.me();
    } on ApiError catch (e) {
      api.close();
      throw ApiError(e.status, e.status == 0 ? 'ต่อ ${server.host} ไม่ได้ ตรวจที่อยู่และอินเทอร์เน็ต' : '${server.host} ยังไม่รองรับแอป อัปเดตเว็บเป็นรุ่นล่าสุดก่อน');
    }
    await (await SharedPreferences.getInstance()).setString(_serverKey, '$server');
    _api?.close();
    _api = api;
    notifyListeners();
  }

  Future<void> forgetServer() async {
    await (await SharedPreferences.getInstance()).remove(_serverKey);
    _saveSession(null);
    _api?.close();
    _api = null;
    me = null;
    notifyListeners();
  }

  /// เน็ตหลุดชั่วคราวไม่ถือว่าออกจากระบบ
  Future<void> refresh() async {
    try {
      me = await api.me();
      notifyListeners();
    } on ApiError {
      return;
    }
  }

  Future<void> logout() async {
    await api.logout();
    me = null;
    notifyListeners();
  }
}

final app = AppState();
