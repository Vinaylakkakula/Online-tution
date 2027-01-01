// End-to-end tests of the payment, webhook, upload, playback and worker code against a real local
// PostgreSQL. Razorpay and R2 are local stand-ins; no network or real account is used.
//   DB=triples_test ./supabase/tests/run_local.sh && DB=triples_test npm run test:server
import assert from "node:assert";
import { execFile, execFileSync, spawn } from "node:child_process";
import { createHmac, randomUUID } from "node:crypto";
import http from "node:http";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import net from "node:net";
import tls from "node:tls";
import { tmpdir } from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { promisify } from "node:util";
const require = createRequire(import.meta.url);
const esbuild = require("esbuild");
const root = path.resolve(import.meta.dirname, "../..");
const DB = process.env.DB || "triples_test";
let n = 0;
const ok = (c, m) => { assert.ok(c, m); n++; console.log("PASS", m); };

// ---- database: the small part of the Supabase client these routes use, on top of psql
const lit = (v) => (v === null || v === undefined ? "NULL" : typeof v === "object" ? `'${JSON.stringify(v).replace(/'/g, "''")}'` : `'${String(v).replace(/'/g, "''")}'`);
function sql(q, user) {
  const pre = user ? `SELECT set_config('request.jwt.claim.sub','${user}',false); SET ROLE authenticated;` : "SET ROLE service_role;";
  try {
    const out = execFileSync("psql", ["-X", "-q", "-A", "-t", "-v", "ON_ERROR_STOP=1", "-v", "VERBOSITY=verbose", "-d", DB, "-c", `${pre} ${q}`], { encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });
    return { data: out.trim().split("\n").pop(), error: null };
  } catch (e) {
    const m = /ERROR:\s+(\w{5}): (.*)/.exec(String(e.stderr));
    return { data: null, error: { code: m?.[1], message: m?.[2] ?? String(e.stderr) } };
  }
}
const parse = (r) => (r.error ? r : { data: r.data ? JSON.parse(r.data) : null, error: null });
const client = (user) => ({
  rpc(fn, args = {}) {
    const a = Object.entries(args).map(([k, v]) => `${k} => ${lit(v)}`).join(", ");
    const set = ["plan_quote", "claim_email_batch", "claim_video_job"].includes(fn);
    const run = () => parse(sql(set ? `SELECT COALESCE(json_agg(t), '[]') FROM ${fn}(${a}) t` : `SELECT to_json(${fn}(${a}))`, user));
    return { maybeSingle: async () => { const r = run(); return { ...r, data: r.data?.[0] ?? null }; }, then: (y, no) => Promise.resolve(run()).then(y, no) };
  },
  from(table) {
    const st = { where: [], cols: "*" };
    const w = () => (st.where.length ? ` WHERE ${st.where.join(" AND ")}` : "");
    const run = () => {
      if (st.op === "insert") return parse(sql(`INSERT INTO ${table} (${Object.keys(st.row)}) VALUES (${Object.values(st.row).map(lit)})`, user));
      if (st.op === "update") return parse(sql(`UPDATE ${table} SET ${Object.entries(st.row).map(([k, v]) => `${k} = ${lit(v)}`)}${w()}`, user));
      if (st.op === "delete") return parse(sql(`DELETE FROM ${table}${w()}`, user));
      return parse(sql(`SELECT COALESCE(jsonb_agg(t), '[]') FROM (SELECT ${st.cols} FROM ${table}${w()}) t`, user));
    };
    const q = {
      select: (c) => ((st.cols = c), q), insert: (row) => ((st.op = "insert"), (st.row = row), q), update: (row) => ((st.op = "update"), (st.row = row), q), delete: () => ((st.op = "delete"), q),
      eq: (k, v) => (st.where.push(`${k} = ${lit(v)}`), q), lt: (k, v) => (st.where.push(`${k} < ${lit(v)}`), q), gt: (k, v) => (st.where.push(`${k} > ${lit(v)}`), q),
      in: (k, v) => (st.where.push(`${k} IN (${v.map(lit)})`), q), order: () => q, limit: () => q,
      maybeSingle: async () => { const r = run(); return { ...r, data: r.data?.[0] ?? null }; }, then: (y, no) => Promise.resolve(run()).then(y, no),
    };
    return q;
  },
});

// ---- stand-ins for Razorpay and R2
const rzp = { orders: {}, payments: {} };
const store = new Map();
const uploads = new Map();
const s3 = http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const u = new URL(req.url, "http://x");
  const key = decodeURIComponent(u.pathname.replace(/^\/course-videos\//, ""));
  if (!u.searchParams.get("X-Amz-Signature")) return res.writeHead(403).end();
  if (req.method === "POST" && u.searchParams.has("uploads")) { const id = randomUUID(); uploads.set(id, []); return res.end(`<r><UploadId>${id}</UploadId></r>`); }
  if (req.method === "PUT" && u.searchParams.has("partNumber")) { uploads.get(u.searchParams.get("uploadId"))[u.searchParams.get("partNumber") - 1] = body; return res.writeHead(200, { ETag: `"etag-${u.searchParams.get("partNumber")}0000"` }).end(); }
  if (req.method === "POST") { store.set(key, Buffer.concat(uploads.get(u.searchParams.get("uploadId")))); return res.end("<ok/>"); }
  if (req.method === "PUT") { store.set(key, body); return res.end(); }
  if (req.method === "DELETE") { store.delete(key); return res.writeHead(204).end(); }
  if (!store.has(key)) return res.writeHead(404).end();
  res.writeHead(200, { "Content-Length": store.get(key).length }).end(req.method === "HEAD" ? undefined : store.get(key));
}).listen(0);
const s3url = `http://127.0.0.1:${s3.address().port}`;
const realFetch = fetch;
globalThis.fetch = async (url, init) => {
  if (!String(url).startsWith("https://api.razorpay.com/v1")) return realFetch(url, init);
  const p = String(url).slice("https://api.razorpay.com/v1".length);
  const reply = (d, s = 200) => new Response(JSON.stringify(d), { status: s });
  if (p === "/orders") { const id = "order_" + randomUUID().slice(0, 8); const b = JSON.parse(init.body); rzp.orders[id] = b; return reply({ id, ...b }); }
  const m = /^\/orders\/(.+)\/payments$/.exec(p);
  if (m) return reply({ items: Object.values(rzp.payments).filter((x) => x.order_id === m[1]) });
  const pay = rzp.payments[p.split("/")[2]];
  return pay ? reply(pay) : reply({ error: { description: "not found" } }, 400);
};

Object.assign(process.env, {
  RAZORPAY_KEY_ID: "rzp_test_abc123", RAZORPAY_KEY_SECRET: "secret_key", RAZORPAY_WEBHOOK_SECRET: "webhook_secret_1", CRON_SECRET: "cron-secret-0123456789",
  R2_ENDPOINT: s3url, R2_ACCESS_KEY_ID: "ak", R2_SECRET_ACCESS_KEY: "sk", R2_BUCKET: "course-videos",
});
let me = null;
globalThis.__after = [];
globalThis.__test = { session: () => me && { user: { id: me.id }, profile: { id: me.id, role: me.role, email: `${me.role}@test.local`, full_name: "Test", is_active: true }, supabase: client(me.id) }, service: () => client(null) };

// ---- load the real route files; only the session and database client are replaced
const out = mkdtempSync(path.join(tmpdir(), "routes-"));
async function route(file) {
  const outfile = path.join(out, file.replace(/\W/g, "_") + ".mjs");
  await esbuild.build({
    entryPoints: [path.join(root, "src", file)], bundle: true, platform: "node", format: "esm", outfile, logLevel: "error",
    plugins: [{ name: "t", setup(b) {
      b.onResolve({ filter: /^@\/lib\/(auth|supabase)\/server$/ }, (a) => ({ path: a.path, namespace: "t" }));
      b.onResolve({ filter: /^next\/server$/ }, (a) => ({ path: a.path, namespace: "t" }));
      b.onResolve({ filter: /^@\// }, (a) => ({ path: require.resolve(path.join(root, "src", a.path.slice(2)) + ".ts") }));
      b.onLoad({ filter: /.*/, namespace: "t" }, (a) => ({ contents: a.path === "next/server" ? "export const after = (f) => globalThis.__after.push(f()); export const NextResponse = { json: (d, i) => new Response(JSON.stringify(d), { ...i, headers: { 'Content-Type': 'application/json', ...i?.headers } }) }" : a.path.includes("auth") ? "export const getSessionProfile = async () => globalThis.__test.session()" : "export const createServiceClient = () => globalThis.__test.service()" }));
    } }],
  });
  return import(pathToFileURL(outfile));
}
const HOST = "tuition.example";
const post = (url, body, headers = {}) => new Request(`https://${HOST}${url}`, { method: "POST", body: typeof body === "string" ? body : JSON.stringify(body), headers: { host: HOST, origin: `https://${HOST}`, ...headers } });
const get = (url) => new Request(`https://${HOST}${url}`, { headers: { host: HOST } });
const read = async (r) => ({ status: r.status, body: await r.clone().json().catch(() => null), text: await r.text() });
const err = console.error;
const quiet = async (f) => { console.error = () => {}; try { return await f(); } finally { console.error = err; } };

// ---- signing
const { presign } = await import(pathToFileURL(path.join(root, "src/lib/storage/sigv4.ts")));
const aws = presign({ endpoint: "https://examplebucket.s3.amazonaws.com", region: "us-east-1", bucket: "", accessKeyId: "AKIAIOSFODNN7EXAMPLE", secretAccessKey: "wJalrXUtnFEMI/K7MDENG/bPxRfiCYEXAMPLEKEY" }, "GET", "test.txt", 86400, {}, new Date("2013-05-24T00:00:00Z"));
ok(aws.endsWith("aeeed9bbccd4d02ee5c0109b86d86835f995330da4c265957d157751f604d404"), "storage signature matches the example published by AWS");

// ---- payments
const order = await route("app/api/payments/order/route.ts");
const verify = await route("app/api/payments/verify/route.ts");
const hook = await route("app/api/webhooks/razorpay/route.ts");
const hourly = await route("app/api/cron/hourly/route.ts");
const daily = await route("app/api/cron/daily/route.ts");
const student = randomUUID();
execFileSync("psql", ["-q", "-d", DB, "-c", `INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ('${student}', '${student}@t.local', '{"full_name":"Route Student"}')`]);
const PLAN = "33333333-0000-0000-0000-000000000001";
const sub = () => parse(sql(`SELECT COALESCE(json_agg(t), '[]') FROM (SELECT status, ends_at FROM subscriptions WHERE student_id='${student}') t`)).data;

ok((await order.POST(post("/api/payments/order", { planId: PLAN }))).status === 401, "signed-out visitors cannot create an order");
me = { id: student, role: "student" };
ok((await order.POST(post("/api/payments/order", { planId: PLAN }, { origin: "https://evil.example" }))).status === 403, "orders from another website are refused (CSRF)");
const setClass = (cls) => execFileSync("psql", ["-q", "-v", "ON_ERROR_STOP=1", "-d", DB, "-c", `UPDATE profiles SET class_level = ${cls} WHERE id = '${student}'`]);
setClass("'Class 12'");
let r = await read(await order.POST(post("/api/payments/order", { planId: PLAN })));
ok(r.status === 403 && /another class/.test(r.body.error) && !Object.keys(rzp.orders).length, "a plan for another class cannot be bought, and no order is made");
setClass(`(SELECT c.target_class[1]::class_level FROM pricing_plans p JOIN courses c ON c.id = p.course_id WHERE p.id = '${PLAN}')`);
r = await read(await order.POST(post("/api/payments/order", { planId: PLAN, amount: 1 })));
ok(r.status === 200 && r.body.amount === 90000 && rzp.orders[r.body.orderId].amount === 90000, "the order uses the database price and ignores an amount sent by the browser");
ok(!r.text.includes("secret_key"), "the Razorpay secret never reaches the browser");
const o1 = r.body.orderId;
rzp.payments.pay_1 = { id: "pay_1", order_id: o1, amount: 90000, currency: "INR", status: "authorized" };
const sig = (o, p) => createHmac("sha256", "secret_key").update(`${o}|${p}`).digest("hex");
const ver = (o, p, s) => post("/api/payments/verify", { razorpay_order_id: o, razorpay_payment_id: p, razorpay_signature: s });
ok((await verify.POST(ver(o1, "pay_1", "0".repeat(64)))).status === 400 && sub().length === 0, "a forged browser success is refused");
ok((await verify.POST(ver(o1, "pay_1", sig(o1, "pay_1")))).status === 202 && sub().length === 0, "a payment that is not captured yet gives no access");
rzp.payments.pay_1.status = "captured";
r = await read(await verify.POST(ver(o1, "pay_1", sig(o1, "pay_1"))));
ok(r.status === 200 && sub().length === 1 && sub()[0].status === "active", "a captured payment activates the course");
const end1 = sub()[0].ends_at;

ok(globalThis.__after.length === 0, "without an e-mail account nothing is attempted and the queue waits");

// ---- receipts through a real SMTP conversation with STARTTLS, against a local mail server
const pem = path.join(out, "key.pem"), crt = path.join(out, "crt.pem");
execFileSync("openssl", ["req", "-x509", "-newkey", "rsa:2048", "-nodes", "-keyout", pem, "-out", crt, "-days", "2", "-subj", "/CN=localhost", "-addext", "subjectAltName=DNS:localhost"], { stdio: "ignore" });
const box = []; let logins = 0, starttls = true;
const talk = (sock, secure) => {
  let buf = "", data = false, to = "";
  sock.on("error", () => {});
  const say = (s) => sock.write(s + "\r\n");
  sock.on("data", (d) => {
    buf += d;
    for (let i; (i = buf.indexOf(data ? "\r\n.\r\n" : "\r\n")) >= 0; ) {
      const line = buf.slice(0, i);
      buf = buf.slice(i + (data ? 5 : 2));
      if (data) { data = false; box.push({ to, raw: line, secure }); say("250 queued"); }
      else if (/^EHLO/.test(line)) say(secure ? "250-hello\r\n250 AUTH LOGIN PLAIN" : starttls ? "250-hello\r\n250 STARTTLS" : "250 hello");
      else if (line === "STARTTLS") { say("220 go"); sock.removeAllListeners("data"); talk(new tls.TLSSocket(sock, { isServer: true, key: readFileSync(pem), cert: readFileSync(crt) }), true); }
      else if (/^AUTH PLAIN/.test(line)) { logins++; say(Buffer.from(line.slice(11), "base64").toString() === "\0office@triples.test\0app pass" ? "235 ok" : "535 Username and Password not accepted"); }
      else if (/^RCPT TO/.test(line)) { to = line.slice(9, -1); say(/^bounce/.test(to) ? "550 no such mailbox" : "250 ok"); }
      else if (line === "DATA") { data = true; say("354 go"); }
      else if (line === "QUIT") { say("221 bye"); sock.end(); }
      else say("250 ok");
    }
  });
};
const smtp = net.createServer((c) => { talk(c, false); c.write("220 mail\r\n"); }).listen(0);
tls.setDefaultCACertificates([readFileSync(crt, "utf8")]);
const body = (m, type) => Buffer.from(new RegExp(`Content-Type: ${type}[^]*?\\r\\n\\r\\n([^]*?)\\r\\n--`).exec(m.raw)[1], "base64").toString();
const settle = async () => { await Promise.all(globalThis.__after); globalThis.__after = []; };
Object.assign(process.env, { SMTP_HOST: "localhost", SMTP_PORT: String(smtp.address().port), SMTP_USER: "office@triples.test", SMTP_PASS: "wrong" });
execFileSync("psql", ["-q", "-d", DB, "-c", `UPDATE email_outbox SET status = 'failed' WHERE notification_id NOT IN (SELECT id FROM notifications WHERE user_id = '${student}'); UPDATE profiles SET full_name = E'Asha <b>Rao</b>\\r\\nBcc: x@evil.test' WHERE id = '${student}'`]);
const queued = () => parse(sql(`SELECT json_agg(t) FROM (SELECT o.status, o.last_error FROM email_outbox o JOIN notifications n ON n.id = o.notification_id WHERE n.user_id = '${student}') t`)).data;
await verify.POST(ver(o1, "pay_1", sig(o1, "pay_1"))); await settle();
ok(box.length === 0 && queued()[0].status === "queued" && /535/.test(queued()[0].last_error) && !/wrong/.test(queued()[0].last_error), "a refused mail sign-in keeps the receipt queued and says why");
process.env.SMTP_PASS = "app pass";
execFileSync("psql", ["-q", "-d", DB, "-c", "UPDATE email_outbox SET next_attempt_at = NOW()"]);
starttls = false; await verify.POST(ver(o1, "pay_1", sig(o1, "pay_1"))); await settle();
ok(logins === 1 && box.length === 0, "the password is never sent without encryption");
starttls = true; execFileSync("psql", ["-q", "-d", DB, "-c", "UPDATE email_outbox SET next_attempt_at = NOW()"]);
r = await read(await verify.POST(ver(o1, "pay_1", sig(o1, "pay_1")))); await settle();
ok(box.length === 1 && box[0].secure && box[0].to === `${student}@t.local` && queued()[0].status === "sent", "the student gets one receipt by e-mail over an encrypted connection");
ok(/Receipt number: \S+-\d{4}-\d+/.test(body(box[0], "text/plain")) && /Amount paid: ₹900\.00/.test(body(box[0], "text/plain")) && /pay_1/.test(body(box[0], "text/html")) && /No real money/.test(body(box[0], "text/html")) && /\/dashboard\/invoices\/[0-9a-f-]{36}"/.test(body(box[0], "text/html")), "it shows the receipt number, amount, payment ID and invoice link, and marks a test payment");
ok(!/^Bcc:/im.test(box[0].raw) && !/<b>Rao/.test(body(box[0], "text/html")), "a name cannot add mail headers or HTML");
await verify.POST(ver(o1, "pay_1", sig(o1, "pay_1"))); await settle();
ok(box.length === 1, "the receipt is not sent twice");
const sample = await route("app/api/payments/test-receipt/route.ts");
ok((await sample.POST(post("/api/payments/test-receipt", ""))).status === 403, "students cannot send sample receipts");
me = { id: "00000000-0000-0000-0000-00000000000a", role: "admin" };
ok((await read(await sample.POST(post("/api/payments/test-receipt", "")))).body.sentTo === "admin@test.local" && box[1].to === "admin@test.local", "an admin can send a sample receipt, to their own address only");
me = { id: student, role: "student" };
smtp.close(); for (const k of ["SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_PASS"]) delete process.env[k];

const event = (type, payload, id = randomUUID(), secret = "webhook_secret_1") => {
  const raw = JSON.stringify({ event: type, payload }, null, 1); // odd spacing: only the raw body verifies
  return post("/api/webhooks/razorpay", raw, { "x-razorpay-signature": createHmac("sha256", secret).update(raw).digest("hex"), "x-razorpay-event-id": id });
};
const cap = { payment: { entity: rzp.payments.pay_1 } };
ok((await hook.POST(event("payment.captured", cap, "evt_x", "wrong_secret_123"))).status === 401, "a webhook with a bad signature is refused");
ok((await hook.POST(event("payment.captured", cap, "evt_1"))).status === 200 && (await read(await hook.POST(event("payment.captured", cap, "evt_1")))).body.duplicate && (await hook.POST(event("order.paid", cap, "evt_2"))).status === 200 && sub()[0].ends_at === end1, "repeated and overlapping webhooks never add time");
ok((await hook.POST(event("payment.failed", cap, "evt_3"))).status === 200 && sub()[0].status === "active", "a late failure event does not undo a success");

const o2 = (await read(await order.POST(post("/api/payments/order", { planId: PLAN })))).body.orderId;
rzp.payments.pay_2 = { id: "pay_2", order_id: o2, amount: 90000, currency: "INR", status: "captured" };
const refund = () => event("refund.processed", { refund: { entity: { id: "rfnd_9", payment_id: "pay_2", amount: 90000 } } }, "evt_r");
ok((await quiet(() => hook.POST(refund()))).status === 500, "a refund that arrives before its payment is answered with an error so it is sent again");
sql(`UPDATE payments SET created_at = NOW() - interval '30 minutes' WHERE provider_order_id = '${o2}'`);
ok((await hourly.POST(post("/api/cron/hourly", "", { authorization: "Bearer nope" }))).status === 401, "scheduled jobs need their secret");
r = await read(await hourly.POST(post("/api/cron/hourly", "", { authorization: "Bearer cron-secret-0123456789" })));
ok(r.body.payments.recovered === 1 && Date.parse(sub()[0].ends_at) > Date.parse(end1), "a payment whose webhook was lost is recovered by the hourly job");
ok((await hook.POST(refund())).status === 200 && sub()[0].ends_at === end1, "the retried refund takes back exactly that payment's month");
ok((await daily.POST(post("/api/cron/daily", "", { authorization: "Bearer cron-secret-0123456789" }))).status === 200, "daily job runs");
for (let i = 0; i < 8; i++) await order.POST(post("/api/payments/order", { planId: PLAN }));
ok((await order.POST(post("/api/payments/order", { planId: PLAN }))).status === 429, "order creation is rate limited");
process.env.RAZORPAY_KEY_ID = "rzp_live_abc123";
ok((await order.POST(post("/api/payments/order", { planId: PLAN }))).status === 503, "a live key alone cannot take real money");
// ---- registration: is this e-mail taken? and the e-mail design
const emailCheck = await route("app/api/auth/email-check/route.ts");
execFileSync("psql", ["-q", "-d", DB, "-c", "INSERT INTO auth.users (email, email_confirmed_at) VALUES ('taken@test.local', NOW()), ('halfway@test.local', NULL)"]);
const taken = async (email, origin) => { const r = await emailCheck.POST(new Request("http://localhost/api/auth/email-check", { method: "POST", headers: { origin: origin ?? "http://localhost", host: "localhost", "x-real-ip": "10.0.0.9" }, body: JSON.stringify({ email }) })); return [r.status, (await r.json()).registered]; };
ok((await taken(" Taken@Test.local "))[1] === true, "an e-mail that already has an account cannot register again");
ok((await taken("brand-new@test.local"))[1] === false && (await taken("halfway@test.local"))[1] === false, "a new e-mail, or one that never entered its code, can register");
ok((await taken("taken@test.local", "https://evil.example"))[0] === 403 && (await taken("nonsense"))[0] === 400, "other websites and malformed addresses are refused");
let last; for (let i = 0; i < 20; i++) last = await taken("taken@test.local");
ok(last[0] === 429, "one visitor cannot test long lists of addresses");
execFileSync("node", [path.join(root, "scripts/email-templates.mjs"), "--check"]);
ok(true, "the sign-in e-mail templates match the design in the code");

const setup = await route("app/api/payments/status/route.ts");
ok((await setup.GET(get("/api/payments/status"))).status === 403, "students cannot see the payment setup");
me = { id: "00000000-0000-0000-0000-00000000000a", role: "admin" };
r = await read(await setup.GET(get("/api/payments/status")));
ok(r.body.keys === "live" && r.body.allowLive === false && r.body.webhookSecret && r.body.lastWebhook && r.body.webhookUrl.endsWith("/api/webhooks/razorpay") && !/secret_key|webhook_secret|abc123/.test(r.text), "an admin sees the setup as yes or no, without any key or secret");
me = { id: student, role: "student" };
const isTest = (o) => parse(sql(`SELECT to_json(is_test) FROM payments WHERE provider_order_id = '${o}'`)).data;
ok(isTest(o1) === true, "test payments are marked as test");

// A browser that closed right after paying, with no webhook: opening the page settles it.
sql("DELETE FROM rate_limits");
process.env.RAZORPAY_ALLOW_LIVE = "true";
const check = await route("app/api/payments/check/route.ts");
const o3 = (await read(await order.POST(post("/api/payments/order", { planId: PLAN })))).body.orderId;
ok(isTest(o3) === false, "with live keys and the switch on, a payment is real");
rzp.payments.pay_3 = { id: "pay_3", order_id: o3, amount: 90000, currency: "INR", status: "captured" };
sql(`UPDATE payments SET created_at = NOW() - interval '2 minutes' WHERE provider_order_id = '${o3}'`);
const before3 = sub()[0].ends_at;
ok((await check.POST(post("/api/payments/check", {}, { origin: "https://evil.example" }))).status === 403, "the payment check refuses other websites");
r = await read(await check.POST(post("/api/payments/check", {})));
ok(r.body.recovered === 1 && Date.parse(sub()[0].ends_at) > Date.parse(before3), "a payment nobody reported is found when the student opens the page");
ok((await read(await check.POST(post("/api/payments/check", {})))).body.recovered === 0, "and is only counted once");
delete process.env.RAZORPAY_ALLOW_LIVE;
process.env.RAZORPAY_KEY_ID = "rzp_test_abc123";

// ---- upload -> worker -> protected playback, with a real FFmpeg encode
const media = await route("app/api/media/uploads/route.ts");
const play = await route("app/api/playback/[lessonId]/route.ts");
const list = await route("app/api/playback/[lessonId]/[file]/route.ts");
const clip = path.join(out, "clip.mp4");
execFileSync("ffmpeg", ["-v", "error", "-y", "-f", "lavfi", "-i", "testsrc2=size=1280x720:rate=30:duration=14", "-f", "lavfi", "-i", "sine=duration=14", "-c:v", "libx264", "-preset", "ultrafast", "-b:v", "14M", "-minrate", "14M", "-maxrate", "14M", "-bufsize", "14M", "-x264-params", "nal-hrd=cbr", "-c:a", "aac", clip]);
const bytes = require("node:fs").readFileSync(clip);
const up = (b) => media.POST(post("/api/media/uploads", b));
ok((await up({ action: "create", name: "x.mp4", type: "video/mp4", size: 5 })).status === 403, "students cannot upload course videos");
me = { id: "00000000-0000-0000-0000-00000000000b", role: "faculty" };
ok((await up({ action: "create", name: "x.exe", type: "application/x-msdownload", size: 5 })).status === 400, "other file types are refused");
const c = (await read(await up({ action: "create", name: "../../x.mp4", type: "video/mp4", size: bytes.length }))).body;
ok(c.parts === 2, "a large file is split into parts");
ok((await up({ action: "complete", assetId: c.assetId, parts: [{ n: 1, etag: '"etag-10000"' }] })).status === 400, "an incomplete upload cannot be finished");
const urls = (await read(await up({ action: "sign", assetId: c.assetId, parts: [1, 2, 99] }))).body.urls;
ok(Object.keys(urls).join() === "1,2", "only real part numbers are signed");
const parts = [];
for (const i of [2, 1]) parts.push({ n: i, etag: (await realFetch(urls[i], { method: "PUT", body: bytes.subarray((i - 1) * c.partSize, i * c.partSize) })).headers.get("etag") });
ok((await up({ action: "complete", assetId: c.assetId, parts })).status === 200 && store.get(`originals/${c.assetId}/source.mp4`).equals(bytes), "parts sent out of order are joined correctly, and the path ignores the visitor's file name");

const rest = http.createServer(async (req, res) => {
  let b = ""; for await (const x of req) b += x;
  const u = new URL(req.url, "http://x");
  const r = u.pathname.endsWith("claim_video_job") ? client(null).rpc("claim_video_job") : client(null).from("video_assets").update(JSON.parse(b)).eq("id", u.searchParams.get("id").slice(3));
  const v = await r; res.writeHead(v.error ? 500 : 200).end(JSON.stringify(v.error ?? v.data ?? []));
}).listen(0);
const bad = randomUUID();
sql(`UPDATE video_assets SET attempts = 3 WHERE id <> '${c.assetId}'`);
sql(`INSERT INTO video_assets (id, original_name, original_key, mime_type, size_bytes, status) VALUES ('${bad}', 'virus.mp4', 'originals/bad/source.mp4', 'video/mp4', 9, 'uploaded')`);
store.set("originals/bad/source.mp4", Buffer.from("not video"));
await new Promise((done) => spawn(process.execPath, [path.join(root, "worker/index.mjs"), "--once"], { env: { ...process.env, SUPABASE_URL: `http://127.0.0.1:${rest.address().port}`, SUPABASE_SERVICE_ROLE_KEY: "k" }, stdio: ["ignore", "inherit", "inherit"] }).on("close", done));
const asset = parse(sql(`SELECT to_json(v) FROM video_assets v WHERE id='${c.assetId}'`)).data;
ok(asset.status === "ready" && asset.renditions.map((x) => x.name).join() === "360p,480p,720p" && asset.duration_seconds === 14, "the worker makes 360p, 480p and 720p versions");
ok(parse(sql(`SELECT to_json(v) FROM video_assets v WHERE id='${bad}'`)).data.status === "failed", "a file that only pretends to be a video is rejected");

const lesson = randomUUID();
sql(`INSERT INTO lessons (id, title, course_id, is_published, video_asset_id) SELECT '${lesson}', 'Route lesson', id, true, '${c.assetId}' FROM courses WHERE slug='class-8-foundation'`);
const ctx = (file) => ({ params: Promise.resolve({ lessonId: lesson, file }) });
me = null;
ok((await play.GET(get(`/api/playback/${lesson}`), ctx())).status === 401, "signed-out visitors cannot play");
me = { id: "00000000-0000-0000-0000-00000000000d", role: "student" };
ok((await play.GET(get(`/api/playback/${lesson}`), ctx())).status === 403, "a student without this course cannot play");
me = { id: student, role: "student" };
const p = (await read(await play.GET(get(`/api/playback/${lesson}`), ctx()))).body;
const master = await (await list.GET(get(p.hls), ctx("master.m3u8"))).text();
ok(/RESOLUTION=1280x720\n720p\.m3u8\?s=/.test(master) && (master.match(/STREAM-INF/g) ?? []).length === 3, "the paying student gets a playlist with every quality");
const media720 = await (await list.GET(get(`/api/playback/${lesson}/720p.m3u8?s=${p.session}`), ctx("720p.m3u8"))).text();
const seg = media720.split("\n").filter((l) => l.startsWith("http"));
ok(seg.length === 3 && seg.every((s) => /X-Amz-Expires=3600/.test(s)), "each segment address is signed and expires");
ok((await list.GET(get(`/api/playback/${lesson}/..%2F..%2Fx.m3u8?s=${p.session}`), ctx("../../x.m3u8"))).status === 404, "playlist names cannot reach other files");
const ts = path.join(out, "v.m3u8"); writeFileSync(ts, media720);
// Decode it all, without blocking this process: it is also the storage server.
const { stdout } = await promisify(execFile)("ffmpeg", ["-v", "error", "-protocol_whitelist", "file,http,tcp", "-i", ts, "-map", "0:v", "-f", "null", "-progress", "pipe:1", "-"], { timeout: 60000 });
const dur = Number([...stdout.matchAll(/out_time_ms=(\d+)/g)].pop()[1]) / 1e6;
ok(Math.abs(Number(dur) - 14) < 0.5, "the signed playlist plays from start to finish");
execFileSync("psql", ["-q", "-d", DB, "-c", `UPDATE subscriptions SET starts_at = NOW() - interval '2 days', ends_at = NOW() - interval '1 second' WHERE student_id='${student}'`]);
ok((await play.POST(post(`/api/playback/${lesson}`, { s: p.session }), ctx())).status === 403, "playback stops at the next heartbeat once the subscription ends");

console.log(`\n${n} checks passed`);
s3.close(); rest.close(); s3.closeAllConnections(); rest.closeAllConnections();
