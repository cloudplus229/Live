import 'package:material_ui/material_ui.dart';

/// ชุดสีเดียวกับเว็บ (src/app/globals.css) ตัวหนังสือบน mango และ coral ใช้ ink เสมอ
abstract final class C {
  static const ground = Color(0xFFFFFFFF);
  static const panel = Color(0xFFE8F4FF);
  static const soft = Color(0xFFCDE7FF);
  static const line = Color(0xFFD5E3F3);
  static const edge = Color(0xFF74809F);
  static const text = Color(0xFF1C1140);
  static const muted = Color(0xFF535D7B);
  static const coralText = Color(0xFFCF134C);
  static const gem = Color(0xFF0A60CC);
  static const danger = Color(0xFFC4122F);
  static const ink = Color(0xFF1C1140);
  static const mango = Color(0xFFFFD11A);
  static const coral = Color(0xFFFF5C86);
  static const sky = Color(0xFF2FB4FF);

  // บนวิดีโอ
  static const stage = Color(0xFF0F0826);
  static const glass = Color(0xB8170F33);
  static const control = Color(0xEB453878);
  static const stageEdge = Color(0xFF9A8FC4);
  static const stageMuted = Color(0xFFCFC8E6);
  static const chatName = Color(0xFFFFD88A);
}

final theme = ThemeData(
  fontFamily: 'Anuphan',
  colorScheme: ColorScheme.fromSeed(seedColor: C.coral, primary: C.coralText, surface: C.ground, onSurface: C.text, error: C.danger),
  scaffoldBackgroundColor: C.ground,
  textTheme: const TextTheme(
    headlineMedium: TextStyle(fontSize: 28, fontWeight: FontWeight.w700, height: 1.35),
    titleLarge: TextStyle(fontSize: 22, fontWeight: FontWeight.w700, height: 1.4),
    bodyLarge: TextStyle(fontSize: 16, height: 1.5),
    bodyMedium: TextStyle(fontSize: 16, height: 1.5),
    bodySmall: TextStyle(fontSize: 14, height: 1.5, color: C.muted),
  ).apply(bodyColor: C.text, displayColor: C.text),
  filledButtonTheme: FilledButtonThemeData(
    style: FilledButton.styleFrom(
      backgroundColor: C.mango,
      foregroundColor: C.ink,
      minimumSize: const Size(64, 50),
      textStyle: const TextStyle(fontFamily: 'Anuphan', fontSize: 16, fontWeight: FontWeight.w700),
    ),
  ),
  dialogTheme: const DialogThemeData(backgroundColor: C.ground),
  datePickerTheme: const DatePickerThemeData(backgroundColor: C.ground),
  appBarTheme: const AppBarThemeData(
    backgroundColor: C.ground,
    titleTextStyle: TextStyle(fontFamily: 'Anuphan', fontSize: 22, fontWeight: FontWeight.w700, color: C.text),
  ),
  textButtonTheme: TextButtonThemeData(
    style: TextButton.styleFrom(
      foregroundColor: C.coralText,
      textStyle: const TextStyle(fontFamily: 'Anuphan', fontSize: 16, fontWeight: FontWeight.w700),
    ),
  ),
  inputDecorationTheme: InputDecorationThemeData(
    filled: true,
    fillColor: C.panel,

    helperStyle: const TextStyle(fontSize: 14, color: C.muted),
    helperMaxLines: 2,
    errorMaxLines: 3,
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: const BorderSide(color: C.edge),
    ),
    enabledBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: const BorderSide(color: C.edge),
    ),
    focusedBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: const BorderSide(color: C.gem, width: 2),
    ),
  ),
);

/// ปุ่มรอง พื้นสีฟ้าอ่อน
final secondaryButton = FilledButton.styleFrom(backgroundColor: C.soft, foregroundColor: C.text);
