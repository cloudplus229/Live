// เครื่องส่งอีเมลจำลองสำหรับ e2e/settings.spec.ts รับที่พอร์ต 2525 และอ่านจดหมายได้ที่ http://127.0.0.1:2526/?to=<อีเมล>
// ที่อยู่ที่ขึ้นต้นด้วย reject ถูกปฏิเสธ
import http from "node:http";
import net from "node:net";

const mails = [];
const decode = (raw) => {
  const [head, ...body] = raw.split("\r\n\r\n");
  const text = body.join("\r\n\r\n");
  if (/transfer-encoding: base64/i.test(head)) return Buffer.from(text, "base64").toString();
  if (/transfer-encoding: quoted-printable/i.test(head)) return Buffer.from(text.replace(/=\r\n/g, "").replace(/=([0-9A-F]{2})/g, (_, hex) => String.fromCharCode(parseInt(hex, 16))), "latin1").toString();
  return text;
};

net
  .createServer((socket) => {
    let buffer = "";
    let to = "";
    let reading = false;
    const say = (line) => socket.write(`${line}\r\n`);
    say("220 fake");
    socket.on("error", () => {});
    socket.on("data", (chunk) => {
      buffer += chunk;
      for (;;) {
        const end = buffer.indexOf(reading ? "\r\n.\r\n" : "\r\n");
        if (end < 0) return;
        const part = buffer.slice(0, end);
        buffer = buffer.slice(end + (reading ? 5 : 2));
        if (reading) {
          mails.push({ to, text: decode(part) });
          reading = false;
          say("250 ok");
        } else if (/^RCPT/i.test(part)) {
          to = /<(.*?)>/.exec(part)[1];
          say(to.startsWith("reject") ? "550 rejected" : "250 ok");
        } else if (/^DATA/i.test(part)) {
          reading = true;
          say("354 go");
        } else if (/^STARTTLS/i.test(part)) {
          say("502 no tls");
        } else if (/^QUIT/i.test(part)) {
          say("221 bye");
          socket.end();
        } else say("250 ok");
      }
    });
  })
  .listen(2525, "127.0.0.1");

http
  .createServer((request, response) => {
    const to = new URL(request.url, "http://x").searchParams.get("to");
    response.setHeader("Content-Type", "application/json");
    response.end(JSON.stringify(mails.filter((m) => m.to === to).map((m) => m.text)));
  })
  .listen(2526, "127.0.0.1");
