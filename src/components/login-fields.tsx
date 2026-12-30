export function UsernameField({ creating }: { creating: boolean }) {
  return (
    <div className="field">
      <label htmlFor="username">ชื่อผู้ใช้</label>
      <input id="username" name="username" autoComplete="username" autoCapitalize="none" autoCorrect="off" spellCheck={false} required minLength={3} maxLength={20} pattern="[a-zA-Z0-9_]+" title="อังกฤษ ตัวเลข หรือ _" aria-describedby={creating ? "username-hint" : undefined} />
      {creating && <p id="username-hint" className="hint">อังกฤษ ตัวเลข หรือ _ ยาว 3 ถึง 20 ตัว</p>}
    </div>
  );
}

export function DisplayNameField({ initial }: { initial?: string }) {
  return (
    <div className="field">
      <label htmlFor="displayName">ชื่อที่แสดง</label>
      <input id="displayName" name="displayName" autoComplete="nickname" required maxLength={30} defaultValue={initial} />
    </div>
  );
}

export function BirthDateField() {
  return (
    <div className="field">
      <label htmlFor="birthDate">วันเกิด</label>
      <input id="birthDate" name="birthDate" type="date" autoComplete="bday" required aria-describedby="birth-hint" />
      <p id="birth-hint" className="hint">ต้องอายุ 18 ปีขึ้นไปจึงจะไลฟ์และส่งของขวัญได้</p>
    </div>
  );
}

export function EmailField() {
  return (
    <div className="field">
      <label htmlFor="email">อีเมล</label>
      <input id="email" name="email" type="email" autoComplete="email" autoCapitalize="none" autoCorrect="off" spellCheck={false} required maxLength={254} />
    </div>
  );
}

export function PhoneField() {
  return (
    <div className="field">
      <label htmlFor="phone">เบอร์โทร</label>
      <input id="phone" name="phone" type="tel" autoComplete="tel" required maxLength={25} aria-describedby="phone-hint" />
      <p id="phone-hint" className="hint">อีเมลและเบอร์โทรเห็นเฉพาะคุณและผู้ดูแลระบบ</p>
    </div>
  );
}
