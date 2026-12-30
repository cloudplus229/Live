import 'dart:math' show min;

import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart' show PlatformException;
import 'package:image/image.dart';
import 'package:image_picker/image_picker.dart' show ImagePicker, ImageSource;

import 'api.dart';

/// เซิร์ฟเวอร์รับไม่เกินเท่านี้ ทั้งภาพปกและรูปโปรไฟล์ (readJpeg ใน src/lib/api.ts)
const maxJpegBytes = 200000;

/// ย่อเป็น JPEG ในเครื่องก่อนส่ง ซึ่งลบตำแหน่ง GPS และข้อมูลอื่นที่ติดมากับรูปด้วย คืน null ถ้าเปิดรูปไม่ได้
/// [square] ตัดตรงกลางเป็นสี่เหลี่ยมจัตุรัส
Future<Uint8List?> toJpeg(Uint8List file, {required int size, bool square = false}) => compute(shrink, (file, size, square));

Uint8List? shrink((Uint8List, int, bool) input) {
  final (file, size, square) = input;
  try {
    final decoded = decodeImage(file);
    if (decoded == null) return null;
    var image = bakeOrientation(decoded);
    if (square) {
      final side = min(image.width, image.height);
      image = copyCrop(image, x: (image.width - side) ~/ 2, y: (image.height - side) ~/ 2, width: side, height: side);
    }
    final longest = image.width > image.height ? image.width : image.height;
    if (longest > size) {
      image = image.width >= image.height ? copyResize(image, width: size, interpolation: Interpolation.average) : copyResize(image, height: size, interpolation: Interpolation.average);
    }
    // รูปโปร่งใสจะกลายเป็นพื้นดำเมื่อแปลงเป็น JPEG
    if (image.hasAlpha) {
      image = compositeImage(
        fill(
          Image(width: image.width, height: image.height),
          color: ColorRgb8(255, 255, 255),
        ),
        image,
      );
    }
    image.exif = ExifData();
    for (final quality in [85, 70, 50, 30]) {
      final jpeg = encodeJpg(image, quality: quality);
      if (jpeg.length <= maxJpegBytes) return jpeg;
    }
  } catch (_) {
    // ไฟล์เสียหรือเป็นชนิดที่เปิดไม่ได้
  }
  return null;
}

/// ให้เลือกรูปจากคลังแล้วย่อ คืน null ถ้าผู้ใช้ไม่เลือก
Future<Uint8List?> pickPhoto({required int size, bool square = false}) async {
  final Uint8List file;
  try {
    final picked = await ImagePicker().pickImage(source: ImageSource.gallery, maxWidth: 1920, maxHeight: 1920, requestFullMetadata: false);
    if (picked == null) return null;
    file = await picked.readAsBytes();
  } on PlatformException {
    throw ApiError(0, 'เปิดคลังรูปไม่ได้ อนุญาตรูปภาพให้ Live ในการตั้งค่าเครื่อง');
  }
  return await toJpeg(file, size: size, square: square) ?? (throw ApiError(0, 'เปิดรูปนี้ไม่ได้ ลองใช้รูป JPEG หรือ PNG'));
}
