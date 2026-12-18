// Minimal stand-ins so the compiled modules load without a Next.js build.
const fs = require('fs'); const path = require('path'); const Module = require('module');
const dir = path.join(__dirname, '.build');
fs.writeFileSync(path.join(dir, 'clsx.js'), 'exports.clsx=(...a)=>a.filter(Boolean).join(" ")');
fs.writeFileSync(path.join(dir, 'twm.js'), 'exports.twMerge=(s)=>s');
const orig = Module._resolveFilename;
Module._resolveFilename = function (r, ...a) {
  if (r === 'clsx') return path.join(dir, 'clsx.js');
  if (r === 'tailwind-merge') return path.join(dir, 'twm.js');
  return orig.call(this, r, ...a);
};
