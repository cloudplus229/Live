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
    final jpeg = encodeCover((encodeJpg(photo), 640))!;
    expect(jpeg.length, lessThanOrEqualTo(maxCoverBytes));
    final cover = decodeJpg(jpeg)!;
    expect((cover.width, cover.height), (640, 480));
    expect(cover.exif.gpsIfd.isEmpty, isTrue);
  });

  test('พื้นโปร่งใสเป็นสีขาว', () {
    final clear = Image(width: 20, height: 20, numChannels: 4);
    final pixel = decodeJpg(encodeCover((encodePng(clear), 640))!)!.getPixel(10, 10);
    expect(pixel.r, greaterThan(250));
  });

  test('ไฟล์ที่ไม่ใช่รูปคืน null', () => expect(encodeCover((Uint8List.fromList([1, 2, 3]), 640)), isNull));
}
