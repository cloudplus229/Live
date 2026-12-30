import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';

/// คืน true เมื่อเข้าสู่ระบบแล้ว
Future<bool> requireLogin(BuildContext context) async =>
    app.me != null || (await Navigator.of(context).push<bool>(MaterialPageRoute(fullscreenDialog: true, builder: (_) => const LoginScreen())) ?? false);

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key});

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _username = TextEditingController();
  final _displayName = TextEditingController();
  final _password = TextEditingController();
  final _birth = TextEditingController();
  bool _creating = false, _shown = false, _busy = false;
  String? _error;

  @override
  void dispose() {
    for (final field in [_username, _displayName, _password, _birth]) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _pickBirth() async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: DateTime.tryParse(_birth.text) ?? DateTime(now.year - 20),
      firstDate: DateTime(1900),
      lastDate: now,
      initialDatePickerMode: DatePickerMode.year,
      helpText: 'วันเกิด',
    );
    if (date != null) _birth.text = '${date.year}-${two(date.month)}-${two(date.day)}';
  }

  Future<void> _submit() async {
    if (_busy || !_form.currentState!.validate()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final username = _username.text.trim();
      if (_creating) {
        await app.api.register(username: username, displayName: _displayName.text.trim(), password: _password.text, birthDate: _birth.text);
      } else {
        await app.api.login(username, _password.text);
      }
      await app.refresh();
      TextInput.finishAutofillContext();
      if (app.me == null) throw ApiError(0, 'เข้าสู่ระบบแล้วแต่โหลดบัญชีไม่ได้ ลองใหม่อีกครั้ง');
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      if (mounted) setState(() => _error = errorText(e));
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final top = MediaQuery.viewPaddingOf(context).top;
    return Scaffold(
      backgroundColor: C.coral,
      body: Column(
        children: [
          SizedBox(
            height: (_creating ? 90 : 180) + top,
            child: Stack(
              children: [
                if (!_creating) const Positioned(left: 36, bottom: -34, child: Icon(Icons.videocam_rounded, size: 190, color: C.ink)),
                Positioned(
                  left: 20,
                  top: top + 16,
                  child: const Row(
                    spacing: 10,
                    children: [
                      Icon(Icons.videocam_rounded, size: 30, color: C.ink),
                      Text(
                        'Live',
                        style: TextStyle(fontSize: 26, height: 1.3, fontWeight: FontWeight.w700, color: C.ink),
                      ),
                    ],
                  ),
                ),
                Positioned(
                  right: 14,
                  top: top + 14,
                  child: RoundButton(Icons.close_rounded, label: 'ปิด', color: C.ground, iconColor: C.ink, onPressed: () => Navigator.pop(context, false)),
                ),
              ],
            ),
          ),
          Expanded(
            child: Container(
              width: double.infinity,
              clipBehavior: Clip.antiAlias,
              decoration: const BoxDecoration(
                color: C.ground,
                borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
              ),
              child: SingleChildScrollView(padding: EdgeInsets.fromLTRB(20, 28, 20, 24 + MediaQuery.viewPaddingOf(context).bottom), child: _fields(context)),
            ),
          ),
        ],
      ),
    );
  }

  Widget _fields(BuildContext context) => Form(
    key: _form,
    child: AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 16,
        children: [
          Text(_creating ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ', style: Theme.of(context).textTheme.headlineMedium),
          TextFormField(
            controller: _username,
            autocorrect: false,
            enableSuggestions: false,
            maxLength: 20,
            autofillHints: const [AutofillHints.username],
            textInputAction: TextInputAction.next,
            decoration: InputDecoration(counterText: '', labelText: 'ชื่อผู้ใช้', helperText: _creating ? 'อังกฤษ ตัวเลข หรือ _ ยาว 3 ถึง 20 ตัว' : null),
            validator: (v) => RegExp(r'^[a-zA-Z0-9_]{3,20}$').hasMatch(v!.trim()) ? null : 'ชื่อผู้ใช้ต้องเป็นอังกฤษ ตัวเลข หรือ _ ยาว 3 ถึง 20 ตัว',
          ),
          if (_creating)
            TextFormField(
              controller: _displayName,
              maxLength: maxNameLength,
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(counterText: '', labelText: 'ชื่อที่แสดง'),
              validator: (v) => v!.trim().isEmpty ? 'ใส่ชื่อที่แสดง' : null,
            ),
          TextFormField(
            controller: _password,
            obscureText: !_shown,
            autocorrect: false,
            enableSuggestions: false,
            autofillHints: [_creating ? AutofillHints.newPassword : AutofillHints.password],
            textInputAction: _creating ? TextInputAction.next : TextInputAction.done,
            onFieldSubmitted: _creating ? null : (_) => _submit(),
            decoration: InputDecoration(
              labelText: 'รหัสผ่าน',
              helperText: _creating ? 'อย่างน้อย 8 ตัวอักษร' : null,
              suffixIcon: IconButton(
                tooltip: _shown ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน',
                icon: Icon(_shown ? Icons.visibility_off_outlined : Icons.visibility_outlined),
                onPressed: () => setState(() => _shown = !_shown),
              ),
            ),
            validator: (v) => v!.isEmpty || (_creating && v.length < 8) ? (_creating ? 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร' : 'ใส่รหัสผ่าน') : null,
          ),
          if (_creating)
            TextFormField(
              controller: _birth,
              readOnly: true,
              onTap: _pickBirth,
              decoration: const InputDecoration(labelText: 'วันเกิด', helperText: 'ต้องอายุ 18 ปีขึ้นไปจึงจะไลฟ์และส่งของขวัญได้', suffixIcon: Icon(Icons.calendar_today_rounded)),
              validator: (v) => v!.isEmpty ? 'เลือกวันเกิด' : null,
            ),
          if (_error != null) ErrorLine(_error!),
          FilledButton(onPressed: _busy ? null : _submit, child: Text(_busy ? 'รอสักครู่' : (_creating ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ'))),
          TextButton(
            onPressed: _busy
                ? null
                : () => setState(() {
                    _creating = !_creating;
                    _shown = false;
                    _error = null;
                  }),
            child: Text(_creating ? 'มีบัญชีแล้ว เข้าสู่ระบบ' : 'ยังไม่มีบัญชี สมัครสมาชิก'),
          ),
        ],
      ),
    ),
  );
}
