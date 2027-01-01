// Writes the sign-in e-mails to supabase/templates from the shared design in src/lib/server/email-layout.ts.
//   node scripts/email-templates.mjs          (--check: fail if the files are out of date)
import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const { transformSync } = createRequire(import.meta.url)("esbuild");
const root = path.resolve(import.meta.dirname, "..");
const { code } = transformSync(readFileSync(path.join(root, "src/lib/server/email-layout.ts"), "utf8"), { loader: "ts", format: "esm" });
const { codeEmail } = await import("data:text/javascript;base64," + Buffer.from(code).toString("base64"));
const files = {
  "magic-link.html": codeEmail("Your sign-in code", "Enter this code on the website to sign in to your account."),
  "confirm-signup.html": codeEmail("Welcome to Triples Academy", "Thank you for registering. Enter this code on the website to confirm your e-mail address and open your account."),
};
for (const [name, html] of Object.entries(files)) {
  const file = path.join(root, "supabase/templates", name);
  if (!process.argv.includes("--check")) writeFileSync(file, html);
  else if (readFileSync(file, "utf8") !== html) throw new Error(`${name} is out of date. Run: node scripts/email-templates.mjs`);
}
