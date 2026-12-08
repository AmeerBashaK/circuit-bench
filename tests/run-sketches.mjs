// Runs every test sketch through the real translator and runtime (no browser needed) and checks the serial output.
//   node tests/run-sketches.mjs            all sketches
//   node tests/run-sketches.mjs "class"    only names containing "class"
import { SKETCHES } from './sketches.mjs';
import { BOARDS } from '../src/ide/boards.js';
import { createRuntime, transpile } from '../src/ide/runtime.js';

globalThis.localStorage ??= { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; } };
const only = process.argv[2];
let pass = 0, fail = 0;
for (const t of SKETCHES.filter((x) => !only || x.name.includes(only))) {
  const B = BOARDS[t.board || 'esp32'];
  let out = '', err = null;
  const io = { digital: () => null, analog: () => 0.5, echo: () => null, dht: () => null, i2c: () => false };
  const rt = createRuntime({ board: B, io, onSerial: (text, kind) => { if (kind === 'out') out += text; }, onShow() {}, onTone() {} });
  const lines = t.code.split('\n').length;
  if (!t.error) { try { const js = transpile(t.code, B); if (js.split('\n').length !== lines) err = new Error(`line count changed: ${lines} -> ${js.split('\n').length}`); } catch (e) { err = e; } }
  if (t.input) setTimeout(() => rt.send(t.input), 30);
  const running = err ? Promise.resolve() : rt.run(t.code).catch((e) => { err = e; });
  await Promise.race([running, new Promise((r) => setTimeout(r, t.ms || 300))]);
  rt.stop();
  let ok;
  if (t.error) ok = err && String(err.message).includes(t.error);
  else {
    const got = out.split(/\r?\n/).map((l) => l.trim());
    let i = 0; for (const e of t.expect) { const j = got.indexOf(e.trim(), i); if (j < 0) { i = -1; break; } i = j + 1; }
    ok = !err && i >= 0;
  }
  if (ok) pass++; else fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${t.name}${ok ? '' : `\n      expected ${JSON.stringify(t.expect || t.error)}\n      got      ${JSON.stringify(out.split('\n').filter(Boolean).slice(0, 14))}${err ? `\n      error    ${err.line ? `line ${err.line}: ` : ''}${err.message}` : ''}`}`);
}
console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
