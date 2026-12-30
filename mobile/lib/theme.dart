import 'package:material_ui/material_ui.dart';

/// ชุดสีเดียวกับเว็บ (src/app/globals.css) ตัวหนังสือบน mango และ coral ใช้ ink เสมอ
abstract final class C {
  static const ground = Color(0xFFFFFFFF);
  static const panel = Color(0xFFF5F0FF);
  static const soft = Color(0xFFE8DEFF);
  static const line = Color(0xFFE4DAF5);
  static const edge = Color(0xFF7D7199);
  static const text = Color(0xFF24124D);
  static const muted = Color(0xFF5F5480);
  static const coralText = Color(0xFF6A3FD0);
  static const gem = Color(0xFF6A3FD0);
  static const danger = Color(0xFFC4122F);
  static const ink = Color(0xFF24124D);
  static const mango = Color(0xFFB8A1FF);
  static const coral = Color(0xFFB8A1FF);
  static const sky = Color(0xFFD3C4FF);

  static const avatar = Color(0xFFDDD0FF);

  // บนวิดีโอ
  static const stage = Color(0xFF120A26);
  static const glass = Color(0xB81D1238);
  static const control = Color(0xEB49378A);
  static const stageEdge = Color(0xFFA294CF);
  static const stageMuted = Color(0xFFD3C9EE);
  static const stageFocus = Color(0xFFCBB8FF);
  static const chatName = Color(0xFFD6C7FF);
}

final theme = ThemeData(
  fontFamily: 'Anuphan',
  visualDensity: VisualDensity.standard,
  colorScheme: ColorScheme.fromSeed(seedColor: C.coral, primary: C.coralText, surface: C.ground, onSurface: C.text, error: C.danger),
  scaffoldBackgroundColor: C.ground,
  textTheme: const TextTheme(
    headlineMedium: TextStyle(letterSpacing: 0, color: C.text, fontSize: 28, fontWeight: FontWeight.w700, height: 1.35),
    titleLarge: TextStyle(letterSpacing: 0, color: C.text, fontSize: 24, fontWeight: FontWeight.w700, height: 1.5),
    bodyLarge: TextStyle(letterSpacing: 0, color: C.text, fontSize: 16, height: 1.5),
    bodyMedium: TextStyle(letterSpacing: 0, color: C.text, fontSize: 16, height: 1.5),
    bodySmall: TextStyle(letterSpacing: 0, fontSize: 14, height: 1.5, color: C.muted),
  ).apply(displayColor: C.text),
  filledButtonTheme: FilledButtonThemeData(
    style: FilledButton.styleFrom(
      backgroundColor: C.mango,
      foregroundColor: C.ink,
      minimumSize: const Size(64, 50),
      disabledBackgroundColor: C.mango.withValues(alpha: 0.55),
      disabledForegroundColor: C.ink.withValues(alpha: 0.55),
      textStyle: const TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: 16, fontWeight: FontWeight.w700),
    ),
  ),
  dialogTheme: const DialogThemeData(backgroundColor: C.ground),
  datePickerTheme: const DatePickerThemeData(backgroundColor: C.ground),
  textButtonTheme: TextButtonThemeData(
    style: TextButton.styleFrom(
      foregroundColor: C.coralText,
      textStyle: const TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: 16, fontWeight: FontWeight.w700),
    ),
  ),
  inputDecorationTheme: InputDecorationThemeData(
    filled: true,
    fillColor: C.ground,
    labelStyle: const TextStyle(fontSize: 14, color: C.muted),
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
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

/// ปุ่มรอง พื้นสีม่วงอ่อน
final secondaryButton = FilledButton.styleFrom(
  backgroundColor: C.soft,
  foregroundColor: C.text,
  disabledBackgroundColor: C.soft.withValues(alpha: 0.55),
  disabledForegroundColor: C.text.withValues(alpha: 0.55),
);
