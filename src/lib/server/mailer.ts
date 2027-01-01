import net from "node:net";
import tls from "node:tls";
import { hostname } from "node:os";

// Sends e-mail through any SMTP account (the one Supabase uses will do) or Brevo's HTTP API. SERVER ONLY.
export type Mail = { to: string; toName: string; subject: string; html: string; text: string };
export type Mailer = { send: (m: Mail) => Promise<void>; close: () => void };

const ADDRESS = /^[^\s@<>"',;:\\]+@[^\s@<>"',;:\\]+$/;
const env = (k: string) => (process.env[k] ?? "").trim();

function config() {
  const from = env("EMAIL_FROM") || env("SMTP_USER");
  if (!ADDRESS.test(from)) return null;
  const sender = { from, name: env("EMAIL_FROM_NAME") || "Triples Academy" };
  // Google shows app passwords with spaces, which are not part of the password.
  const pass = /gmail\.com$/i.test(env("SMTP_HOST")) ? env("SMTP_PASS").replace(/\s/g, "") : env("SMTP_PASS");
  if (env("SMTP_HOST") && env("SMTP_USER") && pass) return { ...sender, smtp: { host: env("SMTP_HOST"), port: Number(env("SMTP_PORT")) || 465, user: env("SMTP_USER"), pass } };
  if (env("BREVO_API_KEY")) return { ...sender, brevo: env("BREVO_API_KEY") };
  return null;
}
type Config = NonNullable<ReturnType<typeof config>>;
export const emailReady = () => config() !== null;

export function mailer(): Mailer | null {
  const cfg = config();
  if (!cfg) return null;
  return "smtp" in cfg && cfg.smtp ? smtpMailer(cfg, cfg.smtp) : brevoMailer(cfg, "brevo" in cfg ? cfg.brevo : "");
}

const brevoMailer = (cfg: Config, key: string): Mailer => ({
  async send(m) {
    const res = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: { "api-key": key, "Content-Type": "application/json" },
      body: JSON.stringify({ sender: { email: cfg.from, name: cfg.name }, to: [{ email: m.to, name: m.toName || m.to }], subject: m.subject, htmlContent: m.html, textContent: m.text }),
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) throw new Error(`Brevo ${res.status}`);
  },
  close() {},
});

/** Header text in RFC 2047 form: always plain ASCII, so a name can never add a header line. */
export function headerText(s: string) {
  const words: string[] = [];
  let part = "";
  for (const ch of s.replace(/[\r\n]+/g, " ")) {
    if (Buffer.byteLength(part + ch) > 42) {
      words.push(part);
      part = "";
    }
    part += ch;
  }
  words.push(part);
  return words.map((w) => `=?UTF-8?B?${Buffer.from(w).toString("base64")}?=`).join("\r\n ");
}

const b64 = (s: string) => (Buffer.from(s).toString("base64").match(/.{1,76}/g) ?? []).join("\r\n");

function message(cfg: Config, m: Mail) {
  const id = crypto.randomUUID();
  const part = (type: string, body: string) => `--${id}\r\nContent-Type: ${type}; charset=utf-8\r\nContent-Transfer-Encoding: base64\r\n\r\n${b64(body)}\r\n`;
  return [
    `From: ${headerText(cfg.name)} <${cfg.from}>`,
    `To: ${headerText(m.toName || m.to)} <${m.to}>`,
    `Subject: ${headerText(m.subject)}`,
    `Date: ${new Date().toUTCString().replace("GMT", "+0000")}`,
    `Message-ID: <${id}@${cfg.from.split("@")[1]}>`,
    "MIME-Version: 1.0",
    `Content-Type: multipart/alternative; boundary="${id}"`,
    "",
    part("text/plain", m.text) + part("text/html", m.html) + `--${id}--`,
  ].join("\r\n");
}

/** One connection for the whole batch, opened with the first e-mail. */
function smtpMailer(cfg: Config, s: { host: string; port: number; user: string; pass: string }): Mailer {
  let sock: net.Socket | null = null;
  let buffer = "";
  let waiting: { resolve: (r: string) => void; reject: (e: Error) => void } | null = null;
  let broken: Error | null = null;

  const fail = (e: Error) => {
    broken ??= e;
    waiting?.reject(e);
    waiting = null;
  };
  const deliver = () => {
    // A reply may span lines; the last one has a space after its code.
    const end = /^\d{3}(?: .*)?\r?\n/m.exec(buffer);
    if (!end || !waiting) return;
    const reply = buffer.slice(0, end.index + end[0].length);
    buffer = buffer.slice(reply.length);
    const w = waiting;
    waiting = null;
    w.resolve(reply);
  };
  const listen = (c: net.Socket) => {
    c.setTimeout(10000, () => c.destroy(new Error("The mail server did not answer in time.")));
    c.on("data", (d) => {
      buffer += d.toString("utf8");
      deliver();
    });
    c.on("error", fail);
    c.on("close", () => fail(new Error("The mail server closed the connection.")));
    sock = c;
  };
  const command = async (line: string | null, want: number, label: string) => {
    if (broken) throw broken;
    const reply = new Promise<string>((resolve, reject) => (waiting = { resolve, reject }));
    if (line !== null) sock!.write(line + "\r\n");
    deliver();
    const text = await reply;
    if (Math.floor(Number(text.slice(0, 3)) / 100) !== want) throw new Error(`${label}: ${text.replace(/\s+/g, " ").trim().slice(0, 200)}`);
    return text;
  };
  const hello = () => command(`EHLO ${hostname().replace(/[^\w.-]/g, "") || "localhost"}`, 2, "Greeting refused");

  async function connect() {
    const direct = s.port === 465;
    listen(direct ? tls.connect({ host: s.host, port: s.port, servername: s.host }) : net.connect(s.port, s.host));
    await command(null, 2, "Connection refused");
    let features = await hello();
    if (!direct) {
      // The password is never sent over an open connection.
      if (!/STARTTLS/i.test(features)) throw new Error("This mail server offers no encryption on this port. Use port 465 or 587.");
      await command("STARTTLS", 2, "Encryption refused");
      const plain = sock!;
      plain.removeAllListeners("data");
      plain.removeAllListeners("close");
      plain.setTimeout(0);
      buffer = "";
      listen(tls.connect({ socket: plain, servername: s.host }));
      features = await hello();
    }
    const enc = (v: string) => Buffer.from(v).toString("base64");
    if (/AUTH[ =][^\r\n]*PLAIN/i.test(features)) await command(`AUTH PLAIN ${enc(`\0${s.user}\0${s.pass}`)}`, 2, "Sign-in refused");
    else {
      await command("AUTH LOGIN", 3, "Sign-in refused");
      await command(enc(s.user), 3, "Sign-in refused");
      await command(enc(s.pass), 2, "Sign-in refused");
    }
  }

  let ready: Promise<void> | null = null;
  return {
    async send(m) {
      if (!ADDRESS.test(m.to)) throw new Error("Not a valid e-mail address");
      await (ready ??= connect());
      try {
        await command(`MAIL FROM:<${cfg.from}>`, 2, "Sender refused");
        await command(`RCPT TO:<${m.to}>`, 2, "Recipient refused");
        await command("DATA", 3, "Message refused");
        // Every body line is base64 or a boundary, so none can start with a dot.
        await command(`${message(cfg, m)}\r\n.`, 2, "Message refused");
      } catch (e) {
        // Clear the half-finished message so the next one in the batch starts clean.
        if (!broken) await command("RSET", 2, "Reset refused").catch(() => {});
        throw e;
      }
    },
    close() {
      broken ??= new Error("closed");
      sock?.end("QUIT\r\n");
      sock?.setTimeout(2000);
    },
  };
}
