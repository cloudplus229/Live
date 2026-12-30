import 'dart:math';
import 'dart:typed_data';

import 'package:flutter_test/flutter_test.dart';
import 'package:image/image.dart';
import 'package:live/jpeg.dart';

void main() {
  test('ย่อรูปใหญ่ให้เซิร์ฟเวอร์รับได้ และไม่เหลือข้อมูลที่ติดมากับรูป', () {
    // ภาพสัญญาณรบกวนบีบอัดยากที่สุด
    final random = Random(1);
    final photo = Image(width: 1600, height: 1200);
    for (final pixel in photo) {
      pixel.setRgb(random.nextInt(256), random.nextInt(256), random.nextInt(256));
    }
    photo.exif.gpsIfd['GPSLatitudeRef'] = 'N';
    final jpeg = shrink((encodeJpg(photo), 640, false))!;
    expect(jpeg.length, lessThanOrEqualTo(maxJpegBytes));
    final cover = decodeJpg(jpeg)!;
    expect((cover.width, cover.height), (640, 480));
    expect(cover.exif.gpsIfd.isEmpty, isTrue);
  });

  test('รูปโปรไฟล์ตัดตรงกลางเป็นจัตุรัส', () {
    // ซ้ายแดง กลางเขียว ขวาแดง ตัดแล้วต้องเหลือแต่เขียว
    final wide = fill(Image(width: 900, height: 300), color: ColorRgb8(255, 0, 0));
    fillRect(wide, x1: 300, y1: 0, x2: 599, y2: 299, color: ColorRgb8(0, 255, 0));
    final photo = decodeJpg(shrink((encodePng(wide), 200, true))!)!;
    expect((photo.width, photo.height), (200, 200));
    for (final x in [5, 100, 194]) {
      expect(photo.getPixel(x, 100).g, greaterThan(200));
      expect(photo.getPixel(x, 100).r, lessThan(60));
    }
  });

  test('พื้นโปร่งใสเป็นสีขาว', () {
    final clear = Image(width: 20, height: 20, numChannels: 4);
    final pixel = decodeJpg(shrink((encodePng(clear), 640, false))!)!.getPixel(10, 10);
    expect(pixel.r, greaterThan(250));
  });

  test('ไฟล์ที่ไม่ใช่รูปคืน null', () => expect(shrink((Uint8List.fromList([1, 2, 3]), 640, false)), isNull));
}
