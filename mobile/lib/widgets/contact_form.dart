import 'package:material_ui/material_ui.dart';

import '../models.dart';
import '../state.dart';
import 'common.dart';
import 'email_code.dart';

/// ตรวจคร่าว ๆ เซิร์ฟเวอร์ตรวจละเอียดอีกครั้ง
String? checkEmail(String? value) => RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch((value ?? '').trim()) ? null : 'อีเมลไม่ถูกต้อง';
String? checkPhone(String? value) => RegExp(r'\d').allMatches(value ?? '').length >= 8 ? null : 'เบอร์โทรไม่ถูกต้อง ตัวอย่าง 0812345678';

class EmailField extends StatelessWidget {
  const EmailField(this.controller, {super.key, this.label = 'อีเมล', this.validator = checkEmail});
  final TextEditingController controller;
  final String label;
  final FormFieldValidator<String> validator;

  @override
  Widget build(BuildContext context) => Field(
    label,
    child: TextFormField(
      controller: controller,
      keyboardType: TextInputType.emailAddress,
      autocorrect: false,
      enableSuggestions: false,
      maxLength: 254,
      autofillHints: const [AutofillHints.email],
      textInputAction: TextInputAction.next,
      decoration: const InputDecoration(counterText: ''),
      validator: validator,
    ),
  );
}

class PhoneField extends StatelessWidget {
  const PhoneField(this.controller, {super.key, required this.hint, this.validator = checkPhone});
  final String hint;
  final TextEditingController controller;
  final FormFieldValidator<String> validator;

  @override
  Widget build(BuildContext context) => Field(
    'เบอร์โทร',
    hint: hint,
    child: TextFormField(
      controller: controller,
      keyboardType: TextInputType.phone,
      maxLength: 25,
      autofillHints: const [AutofillHints.telephoneNumber],
      decoration: const InputDecoration(counterText: ''),
      validator: validator,
    ),
  );
}

/// ดูและแก้อีเมลกับเบอร์โทรในหน้าตั้งค่า
class ContactForm extends StatefulWidget {
  const ContactForm(this.contact, {super.key});
  final Contact contact;

  @override
  State<ContactForm> createState() => _ContactFormState();
}

class _ContactFormState extends State<ContactForm> {
  final _form = GlobalKey<FormState>();
  final _step = CodeStep();
  late final _email = TextEditingController(text: widget.contact.email);
  late final _phone = TextEditingController(text: formatPhone(widget.contact.phone ?? ''));

  @override
  void dispose() {
    _step.dispose();
    _email.dispose();
    _phone.dispose();
    super.dispose();
  }

  Future<void> _save() async {
    if (!_form.currentState!.validate()) return;
    final email = _email.text.trim(), phone = _phone.text.trim();
    // ช่องที่เว้นว่างไว้คือยังไม่ต้องการเพิ่ม
    final body = {if (email.isNotEmpty) 'email': email, if (phone.isNotEmpty) 'phone': phone};
    if (body.isNotEmpty && await _step.start(body, app.api.saveContact)) await _saved();
  }

  Future<void> _saved() async {
    if (mounted) say(context, 'บันทึกข้อมูลติดต่อแล้ว');
    try {
      await app.refresh();
    } catch (e) {
      _step.fail(e);
    }
  }

  /// ช่องที่เคยใส่แล้วลบไม่ได้ ช่องที่ยังไม่เคยใส่เว้นว่างได้
  FormFieldValidator<String> _optional(String? old, FormFieldValidator<String> check) =>
      (value) => value!.trim().isEmpty && old == null ? null : check(value);

  @override
  Widget build(BuildContext context) => ListenableBuilder(
    listenable: _step,
    builder: (context, _) {
      if (_step.waiting) return EmailCode(_step, action: 'ยืนยันอีเมล', onDone: _saved);
      final contact = widget.contact;
      return Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          spacing: 14,
          children: [
            EmailField(_email, label: contact.emailVerified ? 'อีเมล (ยืนยันแล้ว)' : (contact.unverified ? 'อีเมล (ยังไม่ได้ยืนยัน)' : 'อีเมล'), validator: _optional(contact.email, checkEmail)),
            PhoneField(_phone, hint: 'เห็นเฉพาะคุณและผู้ดูแลระบบ', validator: _optional(contact.phone, checkPhone)),
            if (_step.error != null) ErrorLine(_step.error!),
            FilledButton(onPressed: _step.busy ? null : _save, child: Text(_step.busy ? 'รอสักครู่' : (contact.unverified ? 'บันทึกและยืนยันอีเมล' : 'บันทึกข้อมูลติดต่อ'))),
          ],
        ),
      );
    },
  );
}
