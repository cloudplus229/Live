/// รูปแบบข้อมูลตรงกับที่ API ของเว็บตอบ (src/lib/rooms.ts, wallet.ts, chat.ts)
library;

typedef Json = Map<String, dynamic>;

int _int(Object? value) => (value as num?)?.toInt() ?? 0;
DateTime? _time(Object? value) => value == null ? null : DateTime.parse(value as String);

const categories = ['ดนตรี', 'พูดคุย', 'เกม', 'อาหาร', 'ศิลปะ', 'อื่น ๆ'];
const maxTitleLength = 50;
const maxChatLength = 200;
const maxNameLength = 30;
const maxPostLength = 500;
const maxSearchLength = 50;
const trialCoins = 10;

class Room {
  Room.fromJson(Json j)
    : id = j['id'],
      title = j['title'],
      category = j['category'],
      status = j['status'],
      online = j['online'],
      viewers = _int(j['viewers']),
      peakViewers = _int(j['peakViewers']),
      diamonds = _int(j['diamonds']),
      hostId = j['hostId'],
      hostName = j['hostName'],
      hostAvatar = j['hostAvatar'],
      startedAt = _time(j['startedAt']),
      endedAt = _time(j['endedAt']),
      source = j['source'],
      coverAt = (j['coverAt'] as num?)?.toInt(),
      coverCustom = j['coverCustom'];

  final String id, title, category, status, hostId, hostName, source;
  final bool online, coverCustom;
  final int viewers, peakViewers, diamonds;
  final DateTime? startedAt, endedAt;
  final int? coverAt;
  final String? hostAvatar;

  bool get ended => status == 'ended';
  bool get obs => source == 'obs';

  /// เลขท้ายเปลี่ยนทุกครั้งที่มีภาพใหม่ แคชจึงไม่ค้างภาพเก่า
  String? get coverPath => coverAt == null ? null : '/api/rooms/$id/cover?v=$coverAt';
}

class Wallet {
  Wallet.fromJson(Json j) : coins = _int(j['coins']), diamonds = _int(j['diamonds']), trialReady = j['trialReady'];
  final int coins, diamonds;
  final bool trialReady;
}

class Contact {
  Contact.fromJson(Json j) : email = j['email'], emailVerified = j['emailVerified'], phone = j['phone'], verifying = j['verifying'] ?? false;
  final String? email, phone;
  final bool emailVerified;

  /// แอดมินเปิดการยืนยันอีเมลไว้
  final bool verifying;

  bool get unverified => verifying && email != null && !emailVerified;
}

class Me {
  Me.fromJson(Json j)
    : id = j['id'],
      username = j['username'],
      displayName = j['displayName'],
      avatar = j['avatar'],
      canHost = j['canHost'],
      wallet = Wallet.fromJson(j['wallet']),
      followers = _int(j['followers']),
      following = _int(j['following']),
      level = _int(j['level']),
      coinsSent = _int(j['coinsSent']),
      levelSteps = [for (final step in j['levelSteps'] ?? const []) _int(step)],
      admin = j['isAdmin'] ?? false,
      googleLinked = j['googleLinked'] ?? false,
      liveRoom = j['liveRoom'] == null ? null : Room.fromJson(j['liveRoom']),
      contact = j['emailVerified'] == null ? null : Contact.fromJson(j);
  final String id, username, displayName;

  /// ที่อยู่รูปโปรไฟล์ เป็น null เมื่อยังไม่ได้ใส่รูป
  final String? avatar;
  final bool canHost, admin, googleLinked;
  final Wallet wallet;
  final int followers, following, level, coinsSent;

  /// เหรียญสะสมขั้นต่ำของระดับนี้และระดับถัด ๆ ไป ว่างเมื่อเว็บยังเป็นรุ่นเก่า
  final List<int> levelSteps;

  /// ห้องของตัวเองที่ยังไลฟ์ค้างอยู่
  final Room? liveRoom;

  /// เป็น null เมื่อเว็บยังเป็นรุ่นที่ไม่มีอีเมลและเบอร์โทร
  final Contact? contact;
}

/// ไม่มี [link] คือกดไม่ได้
class PromoBanner {
  PromoBanner.fromJson(Json j) : title = j['title'], link = j['link'], image = j['image'];
  final String title, image;
  final String? link;
}

class Post {
  Post.fromJson(Json j)
    : id = j['id'],
      name = j['name'],
      avatar = j['avatar'],
      body = j['body'],
      image = j['image'],
      roomId = j['roomId'],
      createdAt = _time(j['createdAt'])!,
      canDelete = j['canDelete'];
  final String id, name, body;
  final String? avatar, image;

  /// ห้องที่คนโพสต์กำลังไลฟ์อยู่
  final String? roomId;
  final DateTime createdAt;
  final bool canDelete;
}

class Gift {
  Gift.fromJson(Json j) : id = j['id'], name = j['name'], price = _int(j['price']), image = j['image'];
  final String id, name, image;
  final int price;
}

class GiftEvent {
  GiftEvent.fromJson(Json j)
    : id = j['id'],
      sender = j['sender'],
      avatar = j['avatar'],
      name = j['name'],
      image = j['image'],
      animation = j['animation'],
      effect = j['effect'],
      quantity = _int(j['quantity']),
      price = _int(j['price']),
      roomDiamonds = _int(j['roomDiamonds']),
      chatId = _int(j['chatId']);
  final String id, sender, name, image, effect;
  final String? animation, avatar;
  final int quantity, roomDiamonds, chatId;

  /// เหรียญต่อชิ้น เป็น 0 เมื่อเว็บรุ่นเก่าไม่ได้ส่งมา
  final int price;

  /// เอฟเฟกต์เต็มจอเล่นทีละชิ้น เพื่อไม่ให้บังกันเอง
  bool get big => effect != 'float';
}

class ChatGift {
  const ChatGift(this.name, this.image, this.quantity);
  final String name, image;
  final int quantity;
}

class ChatMessage {
  ChatMessage.fromJson(Json j)
    : id = _int(j['id']),
      name = j['name'],
      avatar = j['avatar'],
      text = j['text'],
      host = j['host'],
      gift = j['gift'] == null ? null : ChatGift(j['gift']['name'], j['gift']['image'], _int(j['gift']['quantity']));
  ChatMessage.ofGift(GiftEvent e) : id = e.chatId, name = e.sender, avatar = e.avatar, text = '', host = false, gift = ChatGift(e.name, e.image, e.quantity);
  final int id;
  final String name, text;
  final String? avatar;
  final bool host;
  final ChatGift? gift;
}

/// รวมข้อความจากประวัติ จากสายสด และจากที่เพิ่งส่ง โดยไม่ซ้ำ
List<ChatMessage> mergeMessages(List<ChatMessage> old, List<ChatMessage> added, {int keep = 100}) {
  final byId = {for (final m in added) m.id: m, for (final m in old) m.id: m};
  final all = byId.values.toList()..sort((a, b) => a.id.compareTo(b.id));
  return all.length > keep ? all.sublist(all.length - keep) : all;
}

class ReceivedGift {
  ReceivedGift.fromJson(Json j) : sender = j['sender'], name = j['name'], image = j['image'], quantity = _int(j['quantity']), diamonds = _int(j['diamonds']), at = _time(j['at'])!;
  final String sender, name, image;
  final int quantity, diamonds;
  final DateTime at;
}

class Supporter {
  Supporter.fromJson(Json j) : name = j['name'], avatar = j['avatar'], coins = _int(j['coins']);
  final String name;
  final String? avatar;
  final int coins;
}

String number(int n) => n.abs().toString().replaceAllMapped(RegExp(r'(\d)(?=(\d{3})+$)'), (m) => '${m[1]},').replaceFirst(RegExp('^'), n < 0 ? '−' : '');

/// เบอร์ไทยแสดงแบบ 081-234-5678 เบอร์อื่นแสดงตามที่เก็บ
String formatPhone(String phone) => phone.replaceFirstMapped(RegExp(r'^\+66(\d{1,2})(\d{3})(\d{4})$'), (m) => '0${m[1]}-${m[2]}-${m[3]}');

const _months = ['ม.ค.', 'ก.พ.', 'มี.ค.', 'เม.ย.', 'พ.ค.', 'มิ.ย.', 'ก.ค.', 'ส.ค.', 'ก.ย.', 'ต.ค.', 'พ.ย.', 'ธ.ค.'];

/// เวลาไทยเสมอเหมือนเว็บ เช่น 30 ธ.ค. 2569 18:43
String thaiDateTime(DateTime time) {
  final t = time.toUtc().add(const Duration(hours: 7));
  return '${t.day} ${_months[t.month - 1]} ${t.year + 543} ${two(t.hour)}:${two(t.minute)}';
}

String two(int n) => n.toString().padLeft(2, '0');

String clock(Duration d) {
  final s = d.isNegative ? 0 : d.inSeconds;
  return '${s >= 3600 ? '${s ~/ 3600}:' : ''}${two(s ~/ 60 % 60)}:${two(s % 60)}';
}

/// ตัวแรกของชื่อ ข้ามสระหน้าเพราะอ่านเดี่ยว ๆ ไม่ได้ เช่น ใบเตย ได้ บ
String initial(String name) {
  final rest = name.replaceFirst(RegExp(r'^[เแโใไ](?=.)'), '');
  return rest.isEmpty ? '' : String.fromCharCode(rest.runes.first);
}

/// รับที่ผู้ใช้พิมพ์ เช่น live.example.com คืน null ถ้าใช้ไม่ได้ ปกติรับเฉพาะ HTTPS
Uri? parseServer(String input, {bool allowHttp = false}) {
  final text = input.trim();
  final uri = Uri.tryParse(text.contains('://') ? text : 'https://$text');
  if (uri == null || uri.host.isEmpty || uri.userInfo.isNotEmpty) return null;
  if (!uri.isScheme('https') && !(allowHttp && uri.isScheme('http'))) return null;
  if (!uri.host.contains('.') && !allowHttp) return null;
  return Uri(scheme: uri.scheme, host: uri.host, port: uri.hasPort ? uri.port : null);
}
