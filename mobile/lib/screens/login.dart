import 'package:flutter/services.dart';
import 'package:material_ui/material_ui.dart';

import '../api.dart';
import '../models.dart';
import '../state.dart';
import '../theme.dart';
import '../widgets/common.dart';
import '../widgets/contact_form.dart';
import '../widgets/email_code.dart';
import '../widgets/login_scene.dart';

/// คืน true เมื่อเข้าสู่ระบบแล้ว
Future<bool> requireLogin(BuildContext context, {String purpose = 'แล้วไปดูว่าคนที่ติดตามกำลังไลฟ์อะไรอยู่'}) async =>
    app.me != null || (await Navigator.of(context).push<bool>(MaterialPageRoute(fullscreenDialog: true, builder: (_) => LoginScreen(purpose: purpose))) ?? false);

class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.purpose});

  /// บอกว่าเข้าสู่ระบบแล้วจะได้ไปทำอะไรต่อ
  final String purpose;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _form = GlobalKey<FormState>();
  final _username = TextEditingController();
  final _displayName = TextEditingController();
  final _password = TextEditingController();
  final _birth = TextEditingController();
  final _email = TextEditingController();
  final _phone = TextEditingController();
  final _step = CodeStep();
  bool _creating = false, _shown = false;

  @override
  void dispose() {
    _step.dispose();
    for (final field in [_username, _displayName, _password, _birth, _email, _phone]) {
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
    if (!_form.currentState!.validate()) return;
    final account = {'username': _username.text.trim(), 'password': _password.text};
    final done = _creating
        ? await _step.start({...account, 'displayName': _displayName.text.trim(), 'birthDate': _birth.text, 'email': _email.text.trim(), 'phone': _phone.text.trim()}, app.api.register)
        : await _step.start(account, (_) async {
            await app.api.login(_username.text.trim(), _password.text);
            return null;
          });
    if (done) await _finish();
  }

  Future<void> _finish() async {
    try {
      await app.refresh();
      TextInput.finishAutofillContext();
      if (app.me == null) throw ApiError(0, 'เข้าสู่ระบบแล้วแต่โหลดบัญชีไม่ได้ ลองใหม่อีกครั้ง');
      if (mounted) Navigator.pop(context, true);
    } catch (e) {
      _step.fail(e);
    }
  }

  @override
  Widget build(BuildContext context) {
    final base = Theme.of(context);
    OutlineInputBorder border(Color color, [double width = 1]) => OutlineInputBorder(
      borderRadius: BorderRadius.circular(14),
      borderSide: BorderSide(color: color, width: width),
    );
    // ช่องกรอกในหน้านี้สูงและเข้มกว่าหน้าอื่นเหมือนเว็บ
    final theme = base.copyWith(
      inputDecorationTheme: base.inputDecorationTheme.copyWith(
        fillColor: C.panel,
        labelStyle: const TextStyle(fontSize: 15, fontWeight: FontWeight.w600, color: C.text),
        contentPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 15),
        focusedBorder: border(C.gem, 2),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(64, 54),
          textStyle: const TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: 17, fontWeight: FontWeight.w700),
        ).merge(base.filledButtonTheme.style),
      ),
    );
    return Theme(
      data: theme,
      child: Scaffold(
        backgroundColor: C.coral,
        body: CustomScrollView(
          physics: const ClampingScrollPhysics(),
          slivers: [
            SliverToBoxAdapter(
              child: LoginScene(small: _creating || MediaQuery.sizeOf(context).height <= 700, onClose: () => Navigator.pop(context, false)),
            ),
            SliverFillRemaining(
              hasScrollBody: false,
              child: Container(
                padding: EdgeInsets.fromLTRB(20, 28, 20, 20 + MediaQuery.viewPaddingOf(context).bottom),
                decoration: const BoxDecoration(
                  color: C.ground,
                  borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
                ),
                child: ListenableBuilder(listenable: _step, builder: (context, _) => _step.waiting ? _verify(context) : _fields(context)),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _verify(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    spacing: 22,
    children: [
      Text('ยืนยันอีเมล', style: Theme.of(context).textTheme.headlineMedium),
      EmailCode(_step, action: 'ยืนยันและสมัคร', onDone: _finish),
    ],
  );

  Widget _fields(BuildContext context) => Form(
    key: _form,
    child: AutofillGroup(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        spacing: 16,
        children: [
          Padding(
            padding: const EdgeInsets.only(bottom: 6),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(_creating ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ', style: Theme.of(context).textTheme.headlineMedium),
                Text(_creating ? 'สมัครฟรี รับ $trialCoins เหรียญทดลองไว้ส่งของขวัญ' : widget.purpose, style: const TextStyle(color: C.muted)),
              ],
            ),
          ),
          Field(
            'ชื่อผู้ใช้',
            hint: _creating ? 'อังกฤษ ตัวเลข หรือ _ ยาว 3 ถึง 20 ตัว' : null,
            child: TextFormField(
              controller: _username,
              autocorrect: false,
              enableSuggestions: false,
              maxLength: 20,
              autofillHints: const [AutofillHints.username],
              textInputAction: TextInputAction.next,
              decoration: const InputDecoration(counterText: ''),
              validator: (v) => RegExp(r'^[a-zA-Z0-9_]{3,20}$').hasMatch(v!.trim()) ? null : 'ชื่อผู้ใช้ต้องเป็นอังกฤษ ตัวเลข หรือ _ ยาว 3 ถึง 20 ตัว',
            ),
          ),
          if (_creating)
            Field(
              'ชื่อที่แสดง',
              child: TextFormField(
                controller: _displayName,
                maxLength: maxNameLength,
                textInputAction: TextInputAction.next,
                decoration: const InputDecoration(counterText: ''),
                validator: (v) => v!.trim().isEmpty ? 'ใส่ชื่อที่แสดง' : null,
              ),
            ),
          Field('รหัสผ่าน', hint: _creating ? 'อย่างน้อย 8 ตัวอักษร' : null, child: _passwordField()),
          if (_creating) ...[
            EmailField(_email),
            PhoneField(_phone, hint: 'อีเมลและเบอร์โทรเห็นเฉพาะคุณและผู้ดูแลระบบ'),
            Field(
              'วันเกิด',
              hint: 'ต้องอายุ 18 ปีขึ้นไปจึงจะไลฟ์และส่งของขวัญได้',
              child: TextFormField(controller: _birth, readOnly: true, onTap: _pickBirth, validator: (v) => v!.isEmpty ? 'เลือกวันเกิด' : null),
            ),
          ],
          if (_step.error != null)
            Container(
              padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 10),
              decoration: BoxDecoration(color: const Color(0xFFFFE3E8), borderRadius: BorderRadius.circular(12)),
              child: Semantics(
                liveRegion: true,
                child: Text(_step.error!, style: const TextStyle(color: C.danger)),
              ),
            ),
          FilledButton(onPressed: _step.busy ? null : _submit, child: Text(_step.busy ? 'รอสักครู่' : (_creating ? 'สมัครสมาชิก' : 'เข้าสู่ระบบ'))),
          TextButton(
            style: TextButton.styleFrom(
              foregroundColor: C.muted,
              textStyle: const TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: 16),
            ),
            onPressed: _step.busy ? null : _switchMode,
            child: Text.rich(
              TextSpan(
                children: [
                  TextSpan(text: _creating ? 'มีบัญชีแล้ว ' : 'ยังไม่มีบัญชี '),
                  TextSpan(
                    text: _creating ? 'เข้าสู่ระบบ' : 'สมัครสมาชิก',
                    style: const TextStyle(color: C.coralText, fontWeight: FontWeight.w700),
                  ),
                ],
              ),
            ),
          ),
        ],
      ),
    ),
  );

  void _switchMode() => setState(() {
    _creating = !_creating;
    _shown = false;
    _step.back();
  });

  Widget _passwordField() => TextFormField(
    controller: _password,
    obscureText: !_shown,
    autocorrect: false,
    enableSuggestions: false,
    autofillHints: [_creating ? AutofillHints.newPassword : AutofillHints.password],
    textInputAction: _creating ? TextInputAction.next : TextInputAction.done,
    onFieldSubmitted: _creating ? null : (_) => _submit(),
    decoration: InputDecoration(
      suffixIcon: Padding(
        padding: const EdgeInsets.only(right: 5),
        child: TextButton(
          style: TextButton.styleFrom(
            foregroundColor: C.muted,
            minimumSize: const Size(60, 44),
            textStyle: const TextStyle(fontFamily: 'Anuphan', letterSpacing: 0, fontSize: 15, fontWeight: FontWeight.w600),
          ),
          onPressed: () => setState(() => _shown = !_shown),
          child: Text(_shown ? 'ซ่อน' : 'แสดง', semanticsLabel: _shown ? 'ซ่อนรหัสผ่าน' : 'แสดงรหัสผ่าน'),
        ),
      ),
    ),
    validator: (v) => v!.isEmpty || (_creating && v.length < 8) ? (_creating ? 'รหัสผ่านต้องยาวอย่างน้อย 8 ตัวอักษร' : 'ใส่รหัสผ่าน') : null,
  );
}
