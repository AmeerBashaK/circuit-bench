// Maker IDE: the TT motor rig (battery, L298N, motor) driven through the circuit solver on three boards.
//   node tests/run-ide-parts.mjs
globalThis.performance ??= { now: () => Date.now() };
const U = '../src/ide';
const B = await import(U + '/boards.js'); const Ci = await import(U + '/circuit.js');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
for (const id of ['esp32', 'uno', 'pico']) {
  const b = B.BOARDS[id];
  const layout = B.motorDemo(B.defaultLayout(id, [])); const nl = B.netlist(layout);
  const drv = layout.objects.find((o) => o.type === 'l298n').id, mt = layout.objects.find((o) => o.type === 'motor').id;
  const pins = {}; const env = {}; const fails = [];
  const c = Ci.createCircuit({ get: () => ({ layout, nl, env, pins }), onFail: (o, m) => fails.push(m), onWarn: () => {} });
  const set = (en, a, bb) => { pins[b.defaults.ena] = { mode: 'OUTPUT', value: en ? 1 : 0, pwm: en === true || en === 0 ? null : en }; pins[b.defaults.in1] = { mode: 'OUTPUT', value: a, pwm: null }; pins[b.defaults.in2] = { mode: 'OUTPUT', value: bb, pwm: null }; };
  const run = async (ms) => { const t = Date.now(); while (Date.now() - t < ms) { c.step(); await sleep(10); } };
  const read = () => { const m = c.part(mt), d = c.part(drv); return `${Math.round(m.rpm)} RPM ${(m.I * 1000).toFixed(0)} mA [${d.modeA}, logic ${d.logic}]`; };
  const out = [];
  set(true, 1, 0); await run(700); out.push('fwd ' + read());
  set(true, 0, 0); await run(500); out.push('brake ' + read());
  set(true, 0, 1); await run(700); out.push('rev ' + read());
  set(128, 1, 0); await run(900); out.push('pwm50% ' + read());
  set(0, 1, 0); await run(700); out.push('EN low ' + read());
  const n = (t) => +((/(-?\d+) RPM/.exec(out.find((o) => o.startsWith(t))) || [])[1]);
  const ok = n('fwd') > 120 && n('rev') < -120 && Math.abs(n('brake')) < 3 && n('pwm50%') > 60 && n('pwm50%') < n('fwd') && Math.abs(n('EN low')) < 3 && !fails.length;
  if (!ok) process.exitCode = 1;
  console.log(`${ok ? 'PASS' : 'FAIL'}  ${id.padEnd(6)}`, out.join(' | '), fails.length ? 'FAILS ' + fails : '');
}
