// The Simulator and Missions, without a browser: every hand-made level is built from its hidden reference solution
// and must be won; and part models are checked in real circuits (TT motor on an L298N).
//   node tests/run-simulator.mjs            missions + parts
//   node tests/run-simulator.mjs parts      parts only

/* ---------- a minimal browser for the bench ---------- */
const noop = () => {};
const ctx2d = new Proxy({}, { get: (t, k) => (k === 'measureText' ? () => ({ width: 0 }) : /^create(Linear|Radial|Conic)Gradient$|^createPattern$/.test(k) ? () => ({ addColorStop: noop }) : k === 'getImageData' ? () => ({ data: new Uint8ClampedArray(4) }) : k in t ? t[k] : noop), set: (t, k, v) => { t[k] = v; return true; } });
const canvas = () => ({ closest: () => null, getContext: () => ctx2d, addEventListener: noop, removeEventListener: noop, clientWidth: 900, clientHeight: 540, width: 900, height: 540, style: {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 540 }) });
globalThis.window = { devicePixelRatio: 1, matchMedia: () => ({ matches: false }), addEventListener: noop };
globalThis.document = { addEventListener: noop, removeEventListener: noop, createElement: canvas };
globalThis.localStorage = { s: {}, getItem(k) { return this.s[k] ?? null; }, setItem(k, v) { this.s[k] = String(v); }, removeItem(k) { delete this.s[k]; } };
let frameCb = null, ts = 0;
globalThis.requestAnimationFrame = (cb) => { frameCb = cb; return 1; };
globalThis.cancelAnimationFrame = noop;

const { createBench } = await import('../src/engine.js');
const { mission, HAND_LEVELS, truthTest, logicRules } = await import('../src/missions.js');
const bench = createBench(canvas(), canvas(), { onEvent: noop, onFail: noop, onSurge: noop });
/** Run the bench for this much simulated time (at normal speed, 60 frames a second). */
const step = async (sec) => { for (let i = 0, n = Math.round(sec * 60); i < n; i++) { ts += 1000 / 60; frameCb?.(ts); } };

let pass = 0, fail = 0;
const report = (ok, name, detail = '') => { if (ok) pass++; else fail++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : `  ${detail}`}`); };

/* ---------- parts ---------- */
async function parts() {
  // 9 V into an L298N; switches give IN1 / IN2 their 5 V logic levels; motor on OUT1/OUT2.
  bench.load((add) => {
    add('dc', { x: 0, y: 0 }, { x: 0, y: 10 }, { V: 9, r: 0.05 }, false, 'V1'); // + at the top
    add('l298n', { x: 4, y: 10 }, 0, null, false, 'U1');
    add('motor', { x: 4, y: 2 }, 0, null, false, 'MT1');
    add('wire', { x: 0, y: 0 }, { x: 2, y: 0 }); add('wire', { x: 2, y: 0 }, { x: 2, y: 10 }); add('wire', { x: 2, y: 10 }, { x: 4, y: 10 }); // + to 12V
    add('wire', { x: 0, y: 10 }, { x: 0, y: 12 }); add('wire', { x: 0, y: 12 }, { x: 5, y: 12 }); add('wire', { x: 5, y: 12 }, { x: 5, y: 10 }); // − to GND
    add('switch', { x: 6, y: 10 }, { x: 8, y: 13 }, { closed: true }, false, 'S1'); // 5V to IN1
    add('switch', { x: 6, y: 14 }, { x: 9, y: 10 }, { closed: false }, false, 'S2'); // 5V to IN2
    add('wire', { x: 6, y: 10 }, { x: 6, y: 14 });
    add('wire', { x: 8, y: 13 }, { x: 8, y: 10 });
    add('wire', { x: 4, y: 5 }, { x: 4, y: 2 }); add('wire', { x: 5, y: 5 }, { x: 7, y: 5 }); add('wire', { x: 7, y: 5 }, { x: 7, y: 2 }); // OUT1→MT+, OUT2→MT−
  }, { persist: false });
  const mt = bench.byName('MT1'), u = bench.byName('U1');
  await step(1.5); const fwd = mt.rpm;
  report(u.logic && u.modeA === 'FWD' && fwd > 150 && fwd < 230, 'Simulator: L298N forward drives the TT motor', `logic ${u.logic} mode ${u.modeA} rpm ${fwd}`);
  bench.setInput('S2', true); await step(1.0);
  report(u.modeA === 'BRAKE' && Math.abs(mt.rpm) < 2, 'Simulator: IN1 = IN2 brakes the motor', `mode ${u.modeA} rpm ${mt.rpm}`);
  bench.setInput('S1', false); await step(1.5);
  report(u.modeA === 'REV' && mt.rpm < -150, 'Simulator: swapping IN1/IN2 reverses it', `mode ${u.modeA} rpm ${mt.rpm}`);
  mt.props.load = 100; await step(1.0);
  report(Math.abs(mt.rpm) < 2 && Math.abs(mt.I) > 0.8, 'Simulator: full load stalls it at about 1 A', `rpm ${mt.rpm} I ${mt.I}`);
  // A motor straight on 12 V burns out (rated 3 to 6 V).
  bench.load((add) => { add('dc', { x: 0, y: 0 }, { x: 0, y: 4 }, { V: 12, r: 0.05 }, false, 'V1'); add('motor', { x: 2, y: 4 }, 0, null, false, 'MT1'); add('wire', { x: 0, y: 0 }, { x: 2, y: 0 }); add('wire', { x: 2, y: 0 }, { x: 2, y: 4 }); add('wire', { x: 0, y: 4 }, { x: 0, y: 6 }); add('wire', { x: 0, y: 6 }, { x: 5, y: 6 }); add('wire', { x: 5, y: 6 }, { x: 5, y: 4 }); }, { persist: false });
  await step(8);
  report(bench.byName('MT1').failed, 'Simulator: 12 V straight on the motor burns it out', `heat ${bench.byName('MT1').heat}`);
}

/* ---------- missions ---------- */
async function missions() {
  let won = 0;
  for (let lv = 1; lv <= HAND_LEVELS; lv++) {
    const m = mission(lv);
    bench.load((add) => { m.setup(add); m.solution(add); }, { allowed: m.allowed, persist: false });
    try {
      if (m.act) await m.act(bench, step);
      let ok, why = '';
      if (m.logic) {
        const problems = logicRules(bench, m);
        const rows = await truthTest(bench, m, (s = 0.5) => step(s));
        ok = !problems.length && rows.every((r) => r.ok); if (!ok) why = problems[0] || JSON.stringify(rows.filter((r) => !r.ok)[0]);
      } else {
        // Every goal must stay true for the level's hold time.
        // Like the game: the hold timer runs while every goal is true, from the moment they first are.
        let held = 0;
        for (let k = 0; k < Math.ceil((m.hold + 3) * 10) && held < m.hold; k++) { await step(0.1); const all = m.goals.every((g) => { try { return g.test(bench); } catch { return false; } }); held = all ? held + 0.1 : 0; }
        ok = held >= m.hold; if (!ok) why = m.goals.filter((g) => { try { return !g.test(bench); } catch { return true; } }).map((g) => g.text).join('; ');
      }
      if (ok) won++; else report(false, `Mission ${lv}: ${m.title}`, why);
    } catch (e) { report(false, `Mission ${lv}: ${m.title}`, e.message); }
  }
  report(won === HAND_LEVELS, `Missions: ${won} of ${HAND_LEVELS} levels won by their reference solution`);
}

await parts();
if (process.argv[2] !== 'parts') await missions();
console.log(`\n${pass} passed, ${fail} failed`);
if (fail) process.exitCode = 1;
