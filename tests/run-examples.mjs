// Every built-in example and lesson, on every board, must translate and run its setup() without an error.
//   node tests/run-examples.mjs
import { BOARDS, defaultLayout, componentDemo, gameDemo, motorDemo, rgbDemo, netlist, sketchPins } from '../src/ide/boards.js';
import { SKETCHES, fillSketch } from '../src/ide/examples.js';
import { LESSONS } from '../src/ide/lessons.js';
import { createRuntime } from '../src/ide/runtime.js';
import { routeAll } from '../src/ide/router.js';

globalThis.localStorage ??= { store: {}, getItem(k) { return this.store[k] ?? null; }, setItem(k, v) { this.store[k] = String(v); }, removeItem(k) { delete this.store[k]; } };
let count = 0, failed = 0;
// Every board's default pins (where examples wire their parts) must exist on that board.
for (const [id, b] of Object.entries(BOARDS)) {
  const bad = Object.entries(b.defaults).filter(([, g]) => !b.pins.some((p) => p.kind === 'gpio' && p.gpio === g));
  if (bad.length) { failed++; console.log(`FAIL  ${id}: default pins that do not exist: ${bad.map(([k, g]) => `${k}=${g}`).join(', ')}`); }
}
for (const id of Object.keys(BOARDS)) {
  const B = BOARDS[id];
  const jobs = Object.entries(SKETCHES).map(([k, ex]) => {
    let L = defaultLayout(id, ex.parts || []); if (ex.demo) L = componentDemo(L); if (ex.rgb) L = rgbDemo(L, ex.rgb); if (ex.game) L = gameDemo(L); if (ex.motor) L = motorDemo(L);
    // Every wire of the example's circuit must reach a pin and route.
    const unwired = L.wires.filter((w) => /:undefined$/.test(w.a) || /:undefined$/.test(w.b)), routes = routeAll(L);
    if (unwired.length || routes.size !== L.wires.length) { failed++; console.log(`FAIL  ${id.padEnd(8)} example ${k}: ${unwired.length} wires to missing pins, ${L.wires.length - routes.size} not routed`); }
    return [`example ${k}`, fillSketch(ex.code, sketchPins(L, netlist(L)))];
  });
  for (const l of LESSONS) if (l.code) jobs.push([`lesson ${l.id || l.title}`, l.code]);
  for (const [name, code] of jobs) {
    count++;
    let err = null;
    const io = { digital: () => null, analog: () => 0.4, echo: () => null, dht: () => null, i2c: () => true };
    const rt = createRuntime({ board: B, io, onSerial() {}, onShow() {}, onTone() {} });
    const running = rt.run(code).catch((e) => { err = e; });
    await Promise.race([running, new Promise((r) => setTimeout(r, 120))]);
    rt.stop();
    if (err) { failed++; console.log(`FAIL  ${id.padEnd(8)} ${name}: ${err.line ? `line ${err.line}: ` : ''}${err.message}`); }
  }
}
console.log(`${count - failed} of ${count} examples and lessons run (all boards)`);
if (failed) process.exitCode = 1;
