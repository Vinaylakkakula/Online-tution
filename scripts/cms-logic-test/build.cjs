// Transpile the pure CMS modules to CommonJS so they can be exercised with Node.
const ts = require('typescript');
const fs = require('fs'); const path = require('path');
const src = path.resolve(__dirname, '../../src/lib');
const outDir = path.join(__dirname, '.build'); fs.mkdirSync(outDir, { recursive: true });
const files = { 'cms/fields.ts': 'fields.js', 'cms/validate.ts': 'validate.js', 'cms/normalise.ts': 'normalise.js', 'cms/types.ts': 'types.js', 'hero/types.ts': 'hero.js', 'cms/pricing.ts': 'pricing.js', 'utils.ts': 'utils.js', 'auth/roles.ts': 'roles.js', 'tests/parse-questions.ts': 'parse-questions.js', 'phone.ts': 'phone.js', 'palettes.ts': 'palettes.js', 'cms/menu.ts': 'menu.js', 'materials.ts': 'materials.js' };
for (const [f, out] of Object.entries(files)) {
  let code = ts.transpileModule(fs.readFileSync(path.join(src, f), 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020, esModuleInterop: true, resolveJsonModule: true } }).outputText;
  const local = { '@/lib/utils': 'utils', '@/lib/hero/types': 'hero', '@/lib/cms/validate': 'validate', '@/lib/palettes': 'palettes', '@/lib/phone': 'phone' };
  code = code
    .replace(/require\("\.\/starter-content\.json"\)/g, `require(${JSON.stringify(src + '/cms/starter-content.json')})`)
    .replace(/require\("\.\/(\w+)"\)/g, 'require("./$1.js")')
    .replace(/require\("(@\/[^"]+)"\)/g, (m, id) => (local[id] ? `require("./${local[id]}.js")` : m));
  fs.writeFileSync(path.join(outDir, out), code);
}
