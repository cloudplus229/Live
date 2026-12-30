/// ตัวเชื่อม WHIP (ส่ง) และ WHEP (ดู) ทำงานแบบเดียวกับ src/lib/webrtc.ts ของเว็บ
library;

import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_webrtc/flutter_webrtc.dart';
import 'package:http/http.dart' as http;

import 'api.dart';

const _gatherTime = Duration(seconds: 1);
const _requestTime = Duration(seconds: 15);
const _maxVideoBitrate = 1500000;

bool get _android => !kIsWeb && defaultTargetPlatform == TargetPlatform.android;
bool get _ios => !kIsWeb && defaultTargetPlatform == TargetPlatform.iOS;

/// ตัวเข้ารหัส VP8 ในชิปของโทรศัพท์บางรุ่นไม่ส่งภาพออกมาเลย จึงใช้ของ WebRTC เองซึ่งเหมือนกันทุกเครื่อง ต้องเรียกก่อนใช้กล้องหรือวิดีโอครั้งแรก
Future<void> prepareVideo() async {
  if (!_android) return;
  try {
    await WebRTC.initialize(
      options: {
        'forceSWCodecList': ['VP8'],
      },
    );
  } catch (e) {
    debugPrint('ตั้งค่าวิดีโอไม่ได้: $e');
  }
}

/// ผู้ชมใช้ช่องเสียงแบบสื่อ ดังออกลำโพงและไม่ต้องขอสิทธิ์ไมค์ ผู้ไลฟ์ใช้แบบสนทนาเพื่อตัดเสียงสะท้อน
Future<void> prepareAudio({required bool hosting}) async {
  try {
    if (_android) await Helper.setAndroidAudioConfiguration(hosting ? AndroidAudioConfiguration.communication : AndroidAudioConfiguration.media);
    if (_ios) await Helper.setAppleAudioIOMode(hosting ? AppleAudioIOMode.localOnly : AppleAudioIOMode.remoteOnly, preferSpeakerOutput: true);
  } catch (e) {
    debugPrint('ตั้งค่าเสียงไม่ได้: $e');
  }
}

class Connection {
  Connection._(this.peer, this._resource);
  final RTCPeerConnection peer;
  final Uri? _resource;
  final _lost = Completer<void>();
  final connected = ValueNotifier(false);
  Timer? _grace;

  /// เสร็จครั้งเดียวเมื่อการเชื่อมต่อใช้ไม่ได้แล้ว หรือถูกปิด
  Future<void> get lost => _lost.future;

  void _watch() {
    void check(RTCPeerConnectionState? state) {
      if (_lost.isCompleted) return;
      _grace?.cancel();
      connected.value = state == RTCPeerConnectionState.RTCPeerConnectionStateConnected;
      if (state == RTCPeerConnectionState.RTCPeerConnectionStateFailed) _finish();
      // disconnected มักกลับมาเองเมื่อสลับเสาหรือ Wi-Fi จึงรอก่อน
      if (state == RTCPeerConnectionState.RTCPeerConnectionStateDisconnected) _grace = Timer(const Duration(seconds: 4), _finish);
    }

    peer.onConnectionState = check;
    check(peer.connectionState);
  }

  void _finish() {
    _grace?.cancel();
    connected.value = false;
    if (!_lost.isCompleted) _lost.complete();
  }

  bool _closed = false;
  Future<void> close() async {
    if (_closed) return;
    _closed = true;
    _finish();
    // บอกเซิร์ฟเวอร์ว่าออกแล้ว จำนวนผู้ชมจะลดทันที
    if (_resource != null) unawaited(http.delete(_resource).then((_) {}, onError: (_) {}));
    await peer.dispose();
  }
}

/// สร้าง offer ส่งให้เซิร์ฟเวอร์วิดีโอ แล้วรับ answer กลับ ถ้าผิดพลาดจะปิด peer ให้
Future<Connection> _negotiate(RTCPeerConnection peer, ({Uri url, String token}) access) async {
  try {
    final gathered = Completer<void>();
    peer.onIceGatheringState = (state) {
      if (state == RTCIceGatheringState.RTCIceGatheringStateComplete && !gathered.isCompleted) gathered.complete();
    };
    // ค่าเริ่มต้นของตัวเชื่อมบน Android และ iOS คือขอรับภาพและเสียงด้วย ทำให้มีช่องเกินและเซิร์ฟเวอร์ไม่รับไลฟ์
    await peer.setLocalDescription(await peer.createOffer({'mandatory': <String, dynamic>{}, 'optional': <dynamic>[]}));
    // เซิร์ฟเวอร์มี IP สาธารณะ จึงส่ง offer ครั้งเดียวได้โดยไม่ต้องรอรายชื่อที่อยู่ครบ
    await gathered.future.timeout(_gatherTime, onTimeout: () {});
    final offer = (await peer.getLocalDescription())!.sdp!;
    final request = http.Request('POST', access.url)
      ..headers['Authorization'] = 'Bearer ${access.token}'
      ..headers['Content-Type'] = 'application/sdp'
      ..body = offer;
    final response = await http.Response.fromStream(await request.send().timeout(_requestTime)).timeout(_requestTime);
    if (response.statusCode != 201) throw ApiError(response.statusCode, 'เซิร์ฟเวอร์วิดีโอตอบ ${response.statusCode}');
    final location = response.headers['location'];
    final connection = Connection._(peer, location == null ? null : access.url.resolve(location));
    try {
      await peer.setRemoteDescription(RTCSessionDescription(response.body, 'answer'));
    } catch (_) {
      await connection.close();
      rethrow;
    }
    return connection.._watch();
  } on ApiError {
    await peer.dispose();
    rethrow;
  } catch (_) {
    await peer.dispose();
    throw ApiError(0, 'ต่อเซิร์ฟเวอร์วิดีโอไม่ได้ ลองใหม่อีกครั้ง');
  }
}

/// วิธีส่งภาพ เรียงตามลำดับที่ลอง ถ้าวิธีหนึ่งไม่มีภาพออกจากเครื่องให้ลองวิธีถัดไป
enum VideoPlan {
  vp8('VP8', tuned: true),
  h264('H264', tuned: false),
  plainVp8('VP8', tuned: false);

  const VideoPlan(this.codec, {required this.tuned});
  final String codec;

  /// จำกัดบิตเรตและคงขนาดภาพ
  final bool tuned;
}

enum VideoFault { camera, encoder }

/// รอจนภาพออกจากเครื่องจริง คืน fault เป็น null เมื่อส่งแล้ว detail ใช้หาสาเหตุจากภาพหน้าจอของผู้ใช้
Future<({VideoFault? fault, String detail})> checkVideo(Connection connection) async {
  const every = Duration(milliseconds: 250);
  // เวลารวมถึงช่วงที่ยังต่อสายไม่เสร็จ
  final deadline = DateTime.now().add(const Duration(seconds: 15));
  DateTime? connectedAt;
  var frames = 0, encoded = 0;
  String encoder = '';
  while (DateTime.now().isBefore(deadline) && !connection._lost.isCompleted) {
    if (connection.connected.value) connectedAt ??= DateTime.now();
    if (connectedAt != null) {
      // สถิติอ่านไม่ได้ชั่วคราวให้ลองรอบถัดไป
      for (final report in await connection.peer.getStats().catchError((_) => <StatsReport>[])) {
        final values = report.values;
        if (values['kind'] != 'video') continue;
        if (report.type == 'media-source') frames = (values['frames'] as num?)?.toInt() ?? 0;
        if (report.type == 'outbound-rtp') {
          if (((values['packetsSent'] as num?) ?? 0) > 0) return (fault: null, detail: '');
          encoded = (values['framesEncoded'] as num?)?.toInt() ?? 0;
          encoder = '${values['encoderImplementation'] ?? ''}';
        }
      }
      if (DateTime.now().difference(connectedAt) > const Duration(seconds: 5)) break;
    }
    await Future<void>.delayed(every);
  }
  if (connectedAt == null) throw ApiError(0, 'ต่อเซิร์ฟเวอร์วิดีโอไม่ได้ ลองใหม่อีกครั้ง');
  final detail = 'กล้อง $frames เข้ารหัส $encoded ${encoder.isEmpty ? '-' : encoder}';
  debugPrint('ภาพไม่ออกจากเครื่อง: $detail');
  return (fault: frames == 0 ? VideoFault.camera : VideoFault.encoder, detail: detail);
}

/// เสนอเฉพาะรูปแบบภาพที่เลือก เซิร์ฟเวอร์จึงเลือกแบบอื่นไม่ได้
Future<void> _useCodec(RTCRtpTransceiver transceiver, String codec) async {
  try {
    final all = (await getRtpSenderCapabilities('video')).codecs ?? const <RTCRtpCodecCapability>[];
    bool named(RTCRtpCodecCapability c, String name) => c.mimeType.toLowerCase() == 'video/${name.toLowerCase()}';
    final chosen = [
      for (final c in all)
        if (named(c, codec)) c,
    ];
    if (chosen.isEmpty) return;
    await transceiver.setCodecPreferences([
      ...chosen,
      for (final c in all)
        if (named(c, 'rtx')) c,
    ]);
  } catch (e) {
    debugPrint('เลือกรูปแบบภาพไม่ได้: $e');
  }
}

Future<Connection> publish(({Uri url, String token}) access, MediaStream stream, {VideoPlan plan = VideoPlan.vp8}) async {
  final peer = await createPeerConnection({'sdpSemantics': 'unified-plan'});
  for (final track in stream.getTracks()) {
    final video = track.kind == 'video';
    final transceiver = await peer.addTransceiver(
      track: track,
      kind: video ? RTCRtpMediaType.RTCRtpMediaTypeVideo : RTCRtpMediaType.RTCRtpMediaTypeAudio,
      init: RTCRtpTransceiverInit(
        direction: TransceiverDirection.SendOnly,
        streams: [stream],
        sendEncodings: video && plan.tuned ? [RTCRtpEncoding(maxBitrate: _maxVideoBitrate, maxFramerate: 30)] : null,
      ),
    );
    if (video) await _useCodec(transceiver, plan.codec);
    if (video && plan.tuned) await _keepResolution(transceiver.sender);
  }
  return _negotiate(peer, access);
}

/// คงขนาดภาพไว้ ถ้าเน็ตหรือเครื่องไม่พอให้ลดจำนวนเฟรมแทน ไม่อย่างนั้นผู้ชมจะเห็นภาพเล็กที่ถูกขยายจนแตก
Future<void> _keepResolution(RTCRtpSender sender) async {
  try {
    await sender.setParameters(sender.parameters..degradationPreference = RTCDegradationPreference.MAINTAIN_RESOLUTION);
  } catch (e) {
    debugPrint('ตั้งค่าคงขนาดภาพไม่ได้: $e');
  }
}

Future<Connection> watch(({Uri url, String token}) access, void Function(MediaStream stream) onStream) async {
  final peer = await createPeerConnection({'sdpSemantics': 'unified-plan'});
  for (final kind in [RTCRtpMediaType.RTCRtpMediaTypeVideo, RTCRtpMediaType.RTCRtpMediaTypeAudio]) {
    await peer.addTransceiver(
      kind: kind,
      init: RTCRtpTransceiverInit(direction: TransceiverDirection.RecvOnly),
    );
  }
  peer.onTrack = (event) {
    if (event.track.kind == 'video' && event.streams.isNotEmpty) onStream(event.streams.first);
  };
  return _negotiate(peer, access);
}

/// จำนวนเฟรมที่ถอดรหัสแล้ว ใช้ดูว่าภาพยังเดินอยู่ไหม
Future<int> decodedFrames(RTCPeerConnection peer) async {
  for (final report in await peer.getStats()) {
    if (report.type == 'inbound-rtp' && report.values['kind'] == 'video') return (report.values['framesDecoded'] as num?)?.toInt() ?? 0;
  }
  return 0;
}
