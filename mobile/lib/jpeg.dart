import 'package:flutter/foundation.dart';
import 'package:image/image.dart';

/// เซิร์ฟเวอร์รับไม่เกินเท่านี้ (src/app/api/rooms/[id]/cover/route.ts)
const maxCoverBytes = 200000;

/// ย่อเป็น JPEG ในเครื่องก่อนส่ง ซึ่งลบตำแหน่ง GPS และข้อมูลอื่นที่ติดมากับรูปด้วย คืน null ถ้าเปิดรูปไม่ได้
Future<Uint8List?> toCover(Uint8List file, {required int size}) => compute(encodeCover, (file, size));

Uint8List? encodeCover((Uint8List, int) input) {
  final (file, size) = input;
  try {
    final decoded = decodeImage(file);
    if (decoded == null) return null;
    var image = bakeOrientation(decoded);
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
      if (jpeg.length <= maxCoverBytes) return jpeg;
    }
  } catch (_) {
    // ไฟล์เสียหรือเป็นชนิดที่เปิดไม่ได้
  }
  return null;
}
