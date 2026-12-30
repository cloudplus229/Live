import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import 'common.dart';

/// ส่งฟอร์มที่อาจต้องยืนยันอีเมล ถ้าเซิร์ฟเวอร์ตอบ verify แปลว่าส่งรหัสไปแล้ว ให้แสดง [EmailCode]
/// แล้วส่งข้อมูลชุดเดิมอีกครั้งพร้อมรหัส ทำงานแบบเดียวกับ src/components/use-code-step.ts ของเว็บ
class CodeStep extends ChangeNotifier {
  bool busy = false;
  String? error;
  Future<String?> Function(Json body)? _post;
  Json? _body;
  String? _id;
  bool _gone = false;

  bool get waiting => _id != null;
  String get email => _body?['email'] as String? ?? '';

  /// คืน true เมื่อเซิร์ฟเวอร์บันทึกแล้ว และ [post] ต้องคืนเลขที่ของรหัส หรือ null เมื่อไม่ต้องยืนยัน
  Future<bool> start(Json body, Future<String?> Function(Json body) post) {
    _post = post;
    _body = body;
    return _send(body);
  }

  Future<bool> submit(String code) => _send({..._body!, 'verification': _id, 'code': code});

  /// คืน true เมื่อส่งรหัสใหม่แล้ว
  Future<bool> resend() async {
    await _send(_body!);
    return error == null;
  }

  void back() {
    _id = error = null;
    notifyListeners();
  }

  void fail(Object e) {
    error = errorText(e);
    if (!_gone) notifyListeners();
  }

  Future<bool> _send(Json body) async {
    if (busy) return false;
    busy = true;
    error = null;
    notifyListeners();
    try {
      _id = await _post!(body);
      return _id == null;
    } catch (e) {
      error = errorText(e);
      return false;
    } finally {
      busy = false;
      if (!_gone) notifyListeners();
    }
  }

  @override
  void dispose() {
    _gone = true;
    super.dispose();
  }
}

class EmailCode extends StatefulWidget {
  const EmailCode(this.step, {super.key, required this.action, required this.onDone});
  final CodeStep step;
  final String action;
  final VoidCallback onDone;

  @override
  State<EmailCode> createState() => _EmailCodeState();
}

class _EmailCodeState extends State<EmailCode> {
  final _code = TextEditingController();
  String? _invalid;
  bool _resent = false;

  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final code = _code.text.trim();
    setState(() {
      _resent = false;
      _invalid = code.length == 6 ? null : 'ใส่รหัส 6 หลักจากอีเมล';
    });
    if (_invalid == null && await widget.step.submit(code)) widget.onDone();
  }

  Future<void> _resend() async {
    setState(() => _resent = false);
    final sent = await widget.step.resend();
    if (mounted) setState(() => _resent = sent);
  }

  @override
  Widget build(BuildContext context) {
    final step = widget.step;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      spacing: 14,
      children: [
        Text.rich(
          TextSpan(
            children: [
              const TextSpan(text: 'ส่งรหัส 6 หลักไปที่ '),
              TextSpan(
                text: step.email,
                style: const TextStyle(fontWeight: FontWeight.w700),
              ),
              const TextSpan(text: ' แล้ว ถ้าไม่เจอให้ดูในจดหมายขยะ'),
            ],
          ),
        ),
        TextField(
          controller: _code,
          autofocus: true,
          keyboardType: TextInputType.number,
          inputFormatters: [FilteringTextInputFormatter.digitsOnly, LengthLimitingTextInputFormatter(6)],
          autofillHints: const [AutofillHints.oneTimeCode],
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 26, letterSpacing: 8, fontWeight: FontWeight.w600),
          decoration: InputDecoration(labelText: 'รหัสยืนยัน', errorText: _invalid),
          onSubmitted: (_) => _submit(),
        ),
        if (step.error != null) ErrorLine(step.error!),
        if (_resent && step.error == null) Semantics(liveRegion: true, child: const Text('ส่งรหัสใหม่แล้ว ใช้รหัสจากอีเมลฉบับล่าสุด')),
        FilledButton(onPressed: step.busy ? null : _submit, child: Text(step.busy ? 'รอสักครู่' : widget.action)),
        Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            TextButton(onPressed: step.busy ? null : step.back, child: const Text('แก้อีเมล')),
            TextButton(onPressed: step.busy ? null : _resend, child: const Text('ส่งรหัสใหม่')),
          ],
        ),
      ],
    );
  }
}
