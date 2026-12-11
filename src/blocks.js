// Multi-pin parts for the Simulator: a potentiometer, a 4-leg RGB LED and sensor modules.
// Each block sits on one grid point (its first pin) with its other pins in a row to the right, like a breakout
// board on a breadboard, and can be rotated in 90° steps like the transistor. A block says how to stamp itself into
// the nodal solver, how to work out its state afterwards, how to draw its body, and how the player uses it.
import { LEDC, dcalc, dlimit, dpar } from './models.js';

/* ---------- sensor modules ---------- */
// A module needs 2.7 to 5.5 V between VCC and GND, draws about 5 mA, and drives each output through 200 Ω
// toward a fraction of its own supply. Over-voltage or a reversed supply heats it until it fails.
const VS_MIN = 2.7, VS_MAX = 5.5, R_OUT = 200, R_LOAD = 1000;
function moduleStamp(h, outs) {
  const { e } = h, vcc = h.pin('VCC'), gnd = h.pin('GND');
  const vs = h.vn(vcc) - h.vn(gnd);
  h.sg(vcc, gnd, 1 / R_LOAD);
  const conv = Math.abs(vs - (e.lastVs ?? vs)) < 1e-6; e.lastVs = vs;
  e.powered = vs >= VS_MIN;
  if (!e.powered) return conv;
  for (const [name, frac, r = R_OUT] of outs(vs)) {
    const o = h.pin(name), g = 1 / r;
    h.sg(o, gnd, g); h.si(gnd, o, g * frac * vs); // Norton source: pushes the pin toward frac × supply
  }
  return conv;
}
function modulePost(h, label) {
  const { e } = h, vs = h.vn(h.pin('VCC')) - h.vn(h.pin('GND'));
  e.Vd = vs; e.I = vs / R_LOAD; e.P = vs * e.I;
  const over = vs > VS_MAX ? vs / VS_MAX : vs < -0.5 ? 1 + (-vs) : 0;
  e.stress = Math.max(vs / VS_MAX, 0); h.heat(over, 1.2);
  if (e.heat >= 1) h.fail(vs < 0 ? `${e.name} burned out: its supply was wired backwards (${vs.toFixed(1)} V).` : `${e.name} burned out: ${vs.toFixed(1)} V on a ${label} rated for 5 V.`);
}
const mod = (o) => ({ module: true, box: o.box, ...o });

export const BLOCKS = {
  pot: {
    label: 'Potentiometer', pre: 'RV', pins: [['1', 0, 0], ['W', 2, 0], ['3', 4, 0]], box: [-0.7, -2.8, 4.7, -0.7],
    def: () => ({ R: 10000, pos: 50 }), dial: { key: 'pos', step: 5, min: 0, max: 100 },
    fields: [['R', 'Track resistance', 'sel', [[1000, '1 kΩ'], [10000, '10 kΩ'], [100000, '100 kΩ']]], ['pos', 'Knob', 'range', 0, 100, '%']],
    value: (e) => `${Math.round(e.props.pos)}%`,
    input: (e, on) => { e.props.pos = on ? 100 : 0; },
    // Like the Maker IDE: turning the knob up moves the wiper toward pin 1. Wire pin 1 to +, and up means brighter / higher.
    sections: (e) => { const t = Math.min(1, Math.max(0, e.props.pos / 100)); return [Math.max(5, e.props.R * (1 - t)), Math.max(5, e.props.R * t)]; },
    stamp(h) { const [r1, r2] = BLOCKS.pot.sections(h.e); h.sg(h.pin('1'), h.pin('W'), 1 / r1); h.sg(h.pin('W'), h.pin('3'), 1 / r2); return true; },
    post(h) {
      const { e } = h, [r1, r2] = BLOCKS.pot.sections(e), v1 = h.vn(h.pin('1')) - h.vn(h.pin('W')), v2 = h.vn(h.pin('W')) - h.vn(h.pin('3'));
      e.I = v1 / r1; e.Vd = h.vn(h.pin('W')) - h.vn(h.pin('3')); e.P = v1 * v1 / r1 + v2 * v2 / r2;
      e.stress = e.P / 0.25; h.heat(e.stress, 0.8);
      if (e.heat >= 1) h.fail(`${e.name} burned out: ${(e.P * 1000).toFixed(0)} mW in a 0.25 W potentiometer. Its wiper was shorted across the supply.`);
    },
    draw(d) {
      const { ctx, e } = d, cx = 2 * d.G, cy = -1.75 * d.G, a = Math.PI * (0.75 + 1.5 * e.props.pos / 100);
      ctx.beginPath(); ctx.arc(cx, cy, 0.8 * d.G, 0, Math.PI * 2); ctx.stroke();
      d.line(cx, cy, cx + Math.cos(a) * 0.7 * d.G, cy + Math.sin(a) * 0.7 * d.G);
    },
  },

  rgb: {
    label: 'RGB LED (4-leg)', pre: 'RGB', pins: [['R', 0, 0], ['−', 1, 0], ['G', 2, 0], ['B', 3, 0]], box: [-0.7, -2.8, 3.7, -0.7],
    def: () => ({ Imax: 0.03 }), fields: [['Imax', 'Max current per colour', 'sel', [[0.02, '20 mA'], [0.03, '30 mA']]]],
    channels: [['R', 'red'], ['G', 'green'], ['B', 'blue']],
    value: (e) => (e.Ich ? e.Ich.map((i) => (i > 0.0005 ? Math.round(i * 1000) : 0)).join('/') + ' mA' : ''),
    stamp(h) {
      const { e } = h, k = h.pin('−'); e.vjc ||= [0, 0, 0]; let conv = true;
      BLOCKS.rgb.channels.forEach(([pin, color], i) => {
        const a = h.pin(pin), m = dpar(true, color), vraw = h.vn(a) - h.vn(k), v = dlimit(vraw, e.vjc[i], m); e.vjc[i] = v;
        const [id, gd] = dcalc(v, m); h.sg(a, k, gd); h.si(a, k, id - gd * v);
        if (Math.abs(v - vraw) > 1e-9) conv = false;
      });
      return conv;
    },
    post(h) {
      const { e } = h, k = h.pin('−');
      e.Ich = BLOCKS.rgb.channels.map(([pin, color]) => dcalc(h.vn(h.pin(pin)) - h.vn(k), dpar(true, color))[0]);
      e.I = e.Ich[0] + e.Ich[1] + e.Ich[2]; e.Vd = Math.max(...BLOCKS.rgb.channels.map(([pin]) => h.vn(h.pin(pin)) - h.vn(k)));
      e.P = e.I * e.Vd;
      const worst = Math.max(...e.Ich.map((i) => Math.abs(i))) / e.props.Imax; e.stress = worst; h.heat(worst, 1.5);
      if (e.heat >= 1) { const i = e.Ich.indexOf(Math.max(...e.Ich)); h.fail(`${e.name} burst: ${(e.Ich[i] * 1000).toFixed(0)} mA through its ${['red', 'green', 'blue'][i]} LED. Each colour needs its own resistor.`); }
    },
    // Perceived brightness: a gentle curve so a knob turned nearly down really looks nearly off.
    color(e) { const b = (e.Ich || [0, 0, 0]).map((i) => Math.min(1, (Math.max(0, i) / 0.02) ** 1.5)); return { r: b[0], g: b[1], b: b[2], on: b.some((x) => x > 0.03) }; },
    draw(d) {
      const { ctx, e } = d, { r, g, b, on } = BLOCKS.rgb.color(e), cx = 1.5 * d.G, cy = -1.8 * d.G;
      const col = `rgb(${Math.round(40 + 215 * r)},${Math.round(40 + 215 * g)},${Math.round(40 + 215 * b)})`;
      if (on && !e.failed) { ctx.save(); ctx.shadowBlur = 0; const gr = ctx.createRadialGradient(cx, cy, 2, cx, cy, 44); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.globalAlpha = 0.9; ctx.fillStyle = gr; ctx.beginPath(); ctx.arc(cx, cy, 44, 0, Math.PI * 2); ctx.fill(); ctx.restore(); }
      ctx.beginPath(); ctx.arc(cx, cy, 0.75 * d.G, Math.PI, 0); ctx.lineTo(cx + 0.75 * d.G, cy + 0.6 * d.G); ctx.lineTo(cx - 0.75 * d.G, cy + 0.6 * d.G); ctx.closePath();
      ctx.save(); ctx.fillStyle = e.failed ? '#151515' : on ? col : '#1c1c1c'; if (on && !e.failed) { ctx.shadowColor = col; ctx.shadowBlur = 20; } ctx.fill(); ctx.restore(); ctx.stroke();
    },
  },

  pir: mod({
    label: 'PIR motion sensor', pre: 'PIR', pins: [['VCC', 0, 0], ['OUT', 1, 0], ['GND', 2, 0]], box: [-0.7, -2.8, 2.7, -0.7],
    def: () => ({ motion: false }), fields: [['motion', 'Motion in front', 'chk']], click: 'motion',
    value: (e) => (e.props.motion ? 'MOTION' : 'STILL'), input: (e, on) => { e.props.motion = !!on; },
    stamp: (h) => moduleStamp(h, () => [['OUT', h.e.props.motion ? 1 : 0]]), post: (h) => modulePost(h, 'PIR sensor'),
    draw(d) { const { ctx } = d, cx = d.G, cy = -1.75 * d.G; ctx.beginPath(); ctx.arc(cx, cy, 0.7 * d.G, Math.PI, 0); ctx.closePath(); ctx.save(); ctx.fillStyle = d.active ? 'rgba(255,255,255,.25)' : '#161616'; ctx.fill(); ctx.restore(); ctx.stroke(); },
  }),
  sonar: mod({
    label: 'Ultrasonic sensor (HC-SR04)', pre: 'US', pins: [['VCC', 0, 0], ['TRIG', 1, 0], ['ECHO', 2, 0], ['GND', 3, 0]], box: [-0.7, -2.8, 3.7, -0.7],
    def: () => ({ distance: 42 }), dial: { key: 'distance', step: 5, min: 2, max: 400 }, fields: [['distance', 'Object distance', 'range', 2, 400, ' cm']],
    value: (e) => `${Math.round(e.props.distance)} cm`, input: (e, on) => { e.props.distance = on ? 350 : 10; },
    // Without a microcontroller: hold TRIG high and ECHO pulses continuously. Its pulse gets longer with distance,
    // so a meter on ECHO reads the average: about 1.25 V per metre on a 5 V supply.
    stamp: (h) => {
      const trig = h.pin('TRIG'), gnd = h.pin('GND'); h.sg(trig, gnd, 1 / 10000);
      const on = h.vn(trig) - h.vn(gnd) > 2;
      return moduleStamp(h, () => [['ECHO', on ? Math.min(1, h.e.props.distance / 400) : 0]]);
    },
    post: (h) => modulePost(h, 'ultrasonic sensor'),
    draw(d) { const { ctx } = d; for (const x of [0.9, 2.1]) { ctx.beginPath(); ctx.arc(x * d.G, -1.75 * d.G, 0.55 * d.G, 0, Math.PI * 2); ctx.stroke(); } },
  }),
  soil: mod({
    label: 'Soil moisture sensor', pre: 'SOIL', pins: [['AOUT', 0, 0], ['VCC', 1, 0], ['GND', 2, 0]], box: [-0.7, -2.8, 2.7, -0.7],
    def: () => ({ moisture: 55 }), dial: { key: 'moisture', step: 2, min: 0, max: 100 }, fields: [['moisture', 'Soil wetness', 'range', 0, 100, '%']],
    value: (e) => `${Math.round(e.props.moisture)}% WET`, input: (e, on) => { e.props.moisture = on ? 100 : 10; },
    // Capacitive probe: the output falls as the soil gets wetter.
    stamp: (h) => moduleStamp(h, () => [['AOUT', 0.806 - h.e.props.moisture * 0.00513, 10000]]), post: (h) => modulePost(h, 'soil sensor'),
    draw(d) { const { ctx, e } = d; ctx.save(); ctx.fillStyle = 'rgba(90,169,255,.35)'; const hgt = 1.4 * d.G * e.props.moisture / 100; ctx.fillRect(0.5 * d.G, -1.05 * d.G - hgt, 1 * d.G, hgt); ctx.restore(); ctx.strokeRect(0.5 * d.G, -2.45 * d.G, 1 * d.G, 1.4 * d.G); },
  }),
  ldr: mod({
    label: 'Light sensor module', pre: 'LS', pins: [['VCC', 0, 0], ['GND', 1, 0], ['AOUT', 2, 0]], box: [-0.7, -2.8, 2.7, -0.7],
    def: () => ({ light: 70 }), dial: { key: 'light', step: 2, min: 0, max: 100 }, fields: [['light', 'Ambient light', 'range', 0, 100, '%']],
    value: (e) => `${Math.round(e.props.light)}% LIGHT`, input: (e, on) => { e.props.light = on ? 90 : 5; },
    stamp: (h) => moduleStamp(h, () => [['AOUT', h.e.props.light / 100, 10000]]), post: (h) => modulePost(h, 'light sensor'),
    draw(d) { const { ctx, e } = d; ctx.beginPath(); ctx.arc(d.G, -1.75 * d.G, 0.6 * d.G, 0, Math.PI * 2); ctx.save(); ctx.fillStyle = `rgba(255,220,120,${0.1 + 0.6 * e.props.light / 100})`; ctx.fill(); ctx.restore(); ctx.stroke(); },
  }),
  ir: mod({
    label: 'IR obstacle sensor', pre: 'IR', pins: [['OUT', 0, 0], ['GND', 1, 0], ['VCC', 2, 0]], box: [-0.7, -2.8, 2.7, -0.7],
    def: () => ({ obstacle: false }), fields: [['obstacle', 'Object in front', 'chk']], click: 'obstacle',
    value: (e) => (e.props.obstacle ? 'OBJECT' : 'CLEAR'), input: (e, on) => { e.props.obstacle = !!on; },
    // Active LOW, like the real FC-51: OUT drops to 0 V when something is in front.
    // Its comparator chip drives OUT hard (about 50 Ω), so it can sink an LED or buzzer and still read LOW.
    stamp: (h) => moduleStamp(h, () => [['OUT', h.e.props.obstacle ? 0 : 1, 50]]), post: (h) => modulePost(h, 'IR sensor'),
    draw(d) { const { ctx } = d; for (const x of [0.6, 1.4]) { ctx.beginPath(); ctx.arc(x * d.G, -1.75 * d.G, 0.35 * d.G, 0, Math.PI * 2); ctx.stroke(); } },
  }),
  touch: mod({
    label: 'Touch sensor (TTP223)', pre: 'TS', pins: [['VCC', 0, 0], ['SIG', 1, 0], ['GND', 2, 0]], box: [-0.7, -2.8, 2.7, -0.7],
    def: () => ({ touched: false }), fields: [], hold: 'touched',
    value: (e) => (e.props.touched ? 'TOUCHED' : 'IDLE'), input: (e, on) => { e.props.touched = !!on; },
    stamp: (h) => moduleStamp(h, () => [['SIG', h.e.props.touched ? 1 : 0]]), post: (h) => modulePost(h, 'touch sensor'),
    draw(d) { const { ctx } = d; ctx.beginPath(); ctx.arc(d.G, -1.75 * d.G, 0.6 * d.G, 0, Math.PI * 2); ctx.stroke(); ctx.beginPath(); ctx.arc(d.G, -1.75 * d.G, 0.3 * d.G, 0, Math.PI * 2); ctx.stroke(); },
  }),
  gas: mod({
    label: 'Gas sensor (MQ-2)', pre: 'GAS', pins: [['VCC', 0, 0], ['GND', 1, 0], ['DO', 2, 0], ['AO', 3, 0]], box: [-0.7, -2.8, 3.7, -0.7],
    def: () => ({ gas: 5, threshold: 40 }), dial: { key: 'gas', step: 2, min: 0, max: 100 },
    fields: [['gas', 'Gas or smoke in the air', 'range', 0, 100, '%'], ['threshold', 'Alarm level (onboard knob)', 'range', 5, 95, '%']],
    value: (e) => `${Math.round(e.props.gas)}% GAS`, input: (e, on) => { e.props.gas = on ? 80 : 5; },
    // AO rises with the gas level; DO is active LOW: it drops to 0 V once the gas passes the onboard alarm level.
    stamp: (h) => moduleStamp(h, () => [['AO', 0.05 + 0.9 * h.e.props.gas / 100, 1000], ['DO', h.e.props.gas >= h.e.props.threshold ? 0 : 1, 50]]),
    post: (h) => modulePost(h, 'gas sensor'),
    draw(d) { const { ctx } = d; ctx.beginPath(); ctx.arc(1.5 * d.G, -1.75 * d.G, 0.65 * d.G, 0, Math.PI * 2); ctx.stroke(); for (let i = -1; i <= 1; i++) d.line((1.5 + i * 0.3) * d.G, -2.25 * d.G, (1.5 + i * 0.3) * d.G, -1.25 * d.G); },
  }),
  dht: mod({
    label: 'DHT11 temperature + humidity', pre: 'DHT', pins: [['VCC', 0, 0], ['DATA', 1, 0], ['GND', 2, 0]], box: [-0.7, -2.8, 2.7, -0.7],
    def: () => ({ temp: 28, hum: 65 }), dial: { key: 'temp', step: 1, min: 0, max: 50 },
    fields: [['temp', 'Temperature', 'range', 0, 50, ' °C'], ['hum', 'Humidity', 'range', 20, 90, '%']],
    value: (e) => `${Math.round(e.props.temp)}°C ${Math.round(e.props.hum)}%`, input: (e, on) => { e.props.temp = on ? 40 : 20; },
    // DATA is a digital line: it only idles HIGH through the module's pull-up. Reading it needs a microcontroller.
    stamp: (h) => { const r = moduleStamp(h, () => []); if (h.e.powered) h.sg(h.pin('DATA'), h.pin('VCC'), 1 / 10000); return r; },
    post: (h) => modulePost(h, 'DHT11'),
    draw(d) { const { ctx } = d; ctx.strokeRect(0.45 * d.G, -2.45 * d.G, 1.1 * d.G, 1.4 * d.G); for (let i = 1; i < 4; i++) d.line(0.45 * d.G, (-2.45 + i * 0.35) * d.G, 1.55 * d.G, (-2.45 + i * 0.35) * d.G); },
  }),
};

/* ---------- logic gate ICs (74HC series, DIP-14) ---------- */
// Pin 1 sits at the anchor; pins 1–7 run along the bottom row, pins 14–8 along the top row (pin 14 above pin 1).
// Supply 2 to 6 V between VCC (14) and GND (7). Inputs read HIGH above half the supply; an unconnected input
// reads LOW (a 1 MΩ leak to ground). Each output drives toward VCC or GND through about 25 Ω.
const dip14 = (names) => names.map((n, i) => (i < 7 ? [n, i, 0] : [n, 13 - i, -4]));
const QUAD = ['1A', '1B', '1Y', '2A', '2B', '2Y', 'GND', '3Y', '3A', '3B', '4Y', '4A', '4B', 'VCC'];
const NOR_PINS = ['1Y', '1A', '1B', '2Y', '2A', '2B', 'GND', '3A', '3B', '3Y', '4A', '4B', '4Y', 'VCC'];
const HEX = ['1A', '1Y', '2A', '2Y', '3A', '3Y', 'GND', '4Y', '4A', '5Y', '5A', '6Y', '6A', 'VCC'];
function gateIC(part, label, pinNames, gates, fn) {
  return {
    label: `${part} ${label}`, pre: 'U', chip: true, pins: dip14(pinNames), box: [-0.7, -3.25, 6.7, -0.75],
    def: () => ({}), fields: [], gates, fn,
    value: (e) => (e.powered ? '' : 'NO POWER'),
    stamp(h) {
      const { e } = h, vcc = h.pin('VCC'), gnd = h.pin('GND'), vs = h.vn(vcc) - h.vn(gnd);
      h.sg(vcc, gnd, 1 / 50000);
      e.powered = vs >= 2;
      const outs = gates.map(([ins, out]) => {
        for (const i of ins) h.sg(h.pin(i), gnd, 1e-6);
        return e.powered && fn(...ins.map((i) => h.vn(h.pin(i)) - h.vn(gnd) > vs / 2));
      });
      const conv = !e.outs || outs.every((o, i) => o === e.outs[i]); e.outs = outs;
      if (e.powered) gates.forEach(([, out], i) => { const o = h.pin(out), g = 1 / 25; h.sg(o, gnd, g); h.si(gnd, o, g * (outs[i] ? vs : 0)); });
      return conv;
    },
    post(h) {
      const { e } = h, vcc = h.pin('VCC'), gnd = h.pin('GND'), vs = h.vn(vcc) - h.vn(gnd);
      let worst = 0;
      if (e.powered) gates.forEach(([, out], i) => { const I = ((e.outs[i] ? vs : 0) - (h.vn(h.pin(out)) - h.vn(gnd))) / 25; worst = Math.max(worst, Math.abs(I)); });
      e.Vd = vs; e.I = worst; e.P = worst * worst * 25;
      e.stress = Math.max(vs / 6, worst / 0.025);
      h.heat(vs > 7 ? vs / 6 : vs < -0.5 ? 2 : worst / 0.035, 1.2);
      if (e.heat >= 1) h.fail(vs > 7 ? `${e.name} burned out: ${vs.toFixed(1)} V on a chip rated for 2 to 6 V.` : vs < -0.5 ? `${e.name} burned out: its supply was wired backwards.` : `${e.name} burned out: an output tried to supply ${(worst * 1000).toFixed(0)} mA. Outputs give about 25 mA; use a resistor, and never join two outputs.`);
    },
    draw(d) {
      const { ctx, G: g } = d; ctx.beginPath(); ctx.arc(-0.7 * g, -2 * g, 0.35 * g, -Math.PI / 2, Math.PI / 2); ctx.stroke(); // the notch marks pin 1's end
      ctx.save(); ctx.shadowBlur = 0; ctx.font = `600 ${0.55 * g}px 'Geist Mono Variable', ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = d.e.failed ? '#555' : '#cfcfcf'; ctx.fillText(part, 3 * g, -2.35 * g);
      ctx.font = `400 ${0.42 * g}px 'Geist Mono Variable', ui-monospace, monospace`; ctx.fillStyle = '#8a8a8a'; ctx.fillText(label, 3 * g, -1.6 * g); ctx.restore();
    },
  };
}

/* ---------- 555 timer (DIP-8) ---------- */
// Bottom row: 1 GND, 2 TRIG, 3 OUT, 4 RESET; top row (8 above 1): 8 VCC, 7 DIS, 6 THR, 5 CTRL.
// Inside: CTRL sits at 2/3 of the supply. TRIG below half of CTRL sets the output HIGH and frees DIS;
// THR above CTRL sets it LOW and shorts DIS to GND; RESET below 0.7 V forces LOW. RESET has a weak pull-up
// here, but on real chips tie it to VCC.
const TIMER = {
  label: '555 timer', pre: 'U', chip: true, timer: true,
  pins: [['GND', 0, 0], ['TRIG', 1, 0], ['OUT', 2, 0], ['RESET', 3, 0], ['VCC', 0, -4], ['DIS', 1, -4], ['THR', 2, -4], ['CTRL', 3, -4]],
  box: [-0.7, -3.25, 3.7, -0.75], def: () => ({}), fields: [],
  value: (e) => (!e.powered ? 'NO POWER' : e.q ? 'OUT HIGH' : 'OUT LOW'),
  stamp(h) {
    const { e } = h, vcc = h.pin('VCC'), gnd = h.pin('GND'), vs = h.vn(vcc) - h.vn(gnd);
    h.sg(vcc, gnd, 1 / 1500); // about 3 mA quiescent current at 5 V
    const ctrl = h.pin('CTRL'), gc = 1 / 3333; h.sg(ctrl, gnd, gc); h.si(gnd, ctrl, gc * (2 / 3) * Math.max(vs, 0));
    h.sg(h.pin('RESET'), vcc, 1 / 100000);
    for (const p of ['TRIG', 'THR']) h.sg(h.pin(p), gnd, 1e-9);
    e.powered = vs >= 4.5;
    const out = h.pin('OUT'), go = 1 / 10, high = e.powered && e.q;
    h.sg(out, gnd, go); h.si(gnd, out, go * (high ? Math.max(0, vs - 1.5) : 0));
    if (!high) h.sg(h.pin('DIS'), gnd, 1 / 10);
    const conv = Math.abs(vs - (e.lastVs ?? vs)) < 1e-6; e.lastVs = vs; return conv;
  },
  post(h) {
    const { e } = h, gnd = h.pin('GND'), v = (p) => h.vn(h.pin(p)) - h.vn(gnd), vs = v('VCC');
    // Output current for this step, measured before the flip-flop decides the next state.
    const target = e.powered && e.q ? Math.max(0, vs - 1.5) : 0, I = (target - v('OUT')) / 10;
    if (vs >= 4.5) {
      const vc = v('CTRL');
      if (v('RESET') < 0.7) e.q = false;
      else if (v('TRIG') < vc / 2) e.q = true;
      else if (v('THR') > vc) e.q = false;
    } else e.q = false;
    e.Vd = vs; e.I = I; e.P = vs / 1500 * vs + I * I * 10;
    e.stress = Math.max(vs / 16, Math.abs(I) / 0.2); h.heat(vs > 16 ? vs / 16 : vs < -0.5 ? 2 : Math.abs(I) / 0.25, 1.2);
    if (e.heat >= 1) h.fail(vs > 16 ? `${e.name} burned out: ${vs.toFixed(1)} V on a 555 rated for 4.5 to 16 V.` : vs < -0.5 ? `${e.name} burned out: its supply was wired backwards.` : `${e.name} burned out: its output tried to supply ${(Math.abs(I) * 1000).toFixed(0)} mA (it gives about 200 mA).`);
  },
  draw(d) {
    const { ctx, G: g, e } = d; ctx.beginPath(); ctx.arc(-0.7 * g, -2 * g, 0.35 * g, -Math.PI / 2, Math.PI / 2); ctx.stroke();
    ctx.save(); ctx.shadowBlur = 0; ctx.font = `600 ${0.6 * g}px 'Geist Mono Variable', ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillStyle = e.failed ? '#555' : '#cfcfcf'; ctx.fillText('555', 1.5 * g, -2.3 * g);
    ctx.beginPath(); ctx.arc(1.5 * g, -1.45 * g, 0.22 * g, 0, Math.PI * 2); ctx.fillStyle = e.powered && e.q && !e.failed ? '#5fd38d' : '#2a2a2a'; ctx.fill(); ctx.restore();
  },
};
const GATE_ICS = {
  ic7400: gateIC('74HC00', 'quad NAND', QUAD, [[['1A', '1B'], '1Y'], [['2A', '2B'], '2Y'], [['3A', '3B'], '3Y'], [['4A', '4B'], '4Y']], (a, b) => !(a && b)),
  ic7402: gateIC('74HC02', 'quad NOR', NOR_PINS, [[['1A', '1B'], '1Y'], [['2A', '2B'], '2Y'], [['3A', '3B'], '3Y'], [['4A', '4B'], '4Y']], (a, b) => !(a || b)),
  ic7404: gateIC('74HC04', 'hex NOT', HEX, [1, 2, 3, 4, 5, 6].map((k) => [[`${k}A`], `${k}Y`]), (a) => !a),
  ic7408: gateIC('74HC08', 'quad AND', QUAD, [[['1A', '1B'], '1Y'], [['2A', '2B'], '2Y'], [['3A', '3B'], '3Y'], [['4A', '4B'], '4Y']], (a, b) => a && b),
  ic7432: gateIC('74HC32', 'quad OR', QUAD, [[['1A', '1B'], '1Y'], [['2A', '2B'], '2Y'], [['3A', '3B'], '3Y'], [['4A', '4B'], '4Y']], (a, b) => a || b),
  ic7486: gateIC('74HC86', 'quad XOR', QUAD, [[['1A', '1B'], '1Y'], [['2A', '2B'], '2Y'], [['3A', '3B'], '3Y'], [['4A', '4B'], '4Y']], (a, b) => a !== b),
  ic555: TIMER,
};
Object.assign(BLOCKS, GATE_ICS);

/* ---------- TT gear motor ---------- */
// The yellow robot-car motor: a small brushed DC motor behind a 1:48 plastic gearbox, rated 3 to 6 V.
// Modelled at the output shaft as a 6 Ω winding in series with a back-EMF of k·ω: about 200 RPM and 0.15 A with no
// load at 6 V, about 1 A when stalled. Torque k·I drives a small inertia against gearbox friction and the load you set,
// so it spins up over about 0.15 s, slows under load, and reverses when the voltage does.
const MOTOR = { R: 6, k: 0.244, J: 0.0015, Tf: 0.0366, b: 0.0004, Tstall: 0.244 };
export const motorRpm = (w) => (w * 60) / (2 * Math.PI);
export function motorStep(e, v, dt) {
  const { R, k, J, Tf, b, Tstall } = MOTOR;
  const w = e.w || 0, I = (v - k * w) / R;
  const load = (Math.min(100, Math.max(0, e.props?.load ?? 0)) / 100) * Tstall;
  const drive = k * I, still = Math.abs(w) < 0.05;
  let net;
  if (still && Math.abs(drive) <= Tf + load) net = 0; // static friction and the load hold it still
  else { const dir = still ? Math.sign(drive) : Math.sign(w); net = drive - dir * (Tf + load) - b * w; }
  let nw = still && net === 0 ? 0 : w + (net / J) * Math.min(dt, 0.05);
  if (w !== 0 && Math.sign(nw) !== Math.sign(w) && Math.abs(drive) <= Tf + load) nw = 0; // friction stops it, never reverses it
  e.w = nw; e.angle = ((e.angle || 0) + nw * Math.min(dt, 0.05)) % (Math.PI * 2);
  return I;
}
BLOCKS.motor = {
  label: 'TT gear motor', pre: 'MT', pins: [['+', 0, 0], ['−', 3, 0]], box: [-0.7, -3.4, 3.7, -0.7],
  def: () => ({ load: 0 }), dial: { key: 'load', step: 10, min: 0, max: 100 },
  fields: [['load', 'Load on the wheel', 'range', 0, 100, '%']],
  value: (e) => (e.failed ? 'BURNED' : `${Math.round(Math.abs(motorRpm(e.w || 0)))} RPM${(e.w || 0) < -0.5 ? ' REV' : ''}`),
  stamp(h) {
    const { e } = h, a = h.pin('+'), c = h.pin('−'), g = 1 / MOTOR.R;
    h.sg(a, c, g); h.si(c, a, g * MOTOR.k * (e.w || 0)); // winding resistance with the back-EMF in series
    return true;
  },
  post(h) {
    const { e } = h, v = h.vn(h.pin('+')) - h.vn(h.pin('−'));
    e.I = motorStep(e, v, h.dt); e.Vd = v; e.P = e.I * e.I * MOTOR.R + Math.abs(e.I * MOTOR.k * (e.w || 0));
    e.rpm = motorRpm(e.w || 0);
    // Rated 3 to 6 V. A stall at 6 V (1 A) is fine for a while; far over voltage, or a long hard stall, burns the winding.
    e.stress = Math.max(Math.abs(v) / 6, Math.abs(e.I) / 1.2);
    h.heat(Math.abs(v) > 9 ? Math.abs(v) / 9 : Math.abs(e.I) > 1.6 ? Math.abs(e.I) / 1.6 : 0, 0.6);
    if (e.heat >= 1) h.fail(Math.abs(v) > 9 ? `${e.name} burned out: ${Math.abs(v).toFixed(1)} V on a motor rated for 3 to 6 V.` : `${e.name} burned out: ${Math.abs(e.I).toFixed(1)} A for too long. It was stalled on too high a voltage.`);
  },
  draw(d) {
    const { ctx, G: g, e } = d;
    ctx.save(); ctx.shadowBlur = 0;
    ctx.fillStyle = e.failed ? '#3a3a3a' : '#e8c21a'; ctx.fillRect(-0.4 * g, -3.1 * g, 2.6 * g, 2.0 * g); // gearbox
    ctx.fillStyle = e.failed ? '#2a2a2a' : '#b9bcc2'; ctx.fillRect(2.2 * g, -2.8 * g, 1.2 * g, 1.4 * g); // motor can
    ctx.strokeRect(-0.4 * g, -3.1 * g, 2.6 * g, 2.0 * g);
    // The output shaft and a wheel hub with spokes, turning at the real speed.
    const cx = 0.9 * g, cy = -2.1 * g, r = 0.75 * g, a = e.angle || 0;
    ctx.beginPath(); ctx.arc(cx, cy, r, 0, Math.PI * 2); ctx.fillStyle = '#111'; ctx.fill(); ctx.strokeStyle = '#ddd'; ctx.stroke();
    for (let i = 0; i < 3; i++) { const t = a + (i * Math.PI * 2) / 3; ctx.beginPath(); ctx.moveTo(cx, cy); ctx.lineTo(cx + Math.cos(t) * r, cy + Math.sin(t) * r); ctx.stroke(); }
    ctx.restore();
  },
};

/* ---------- L298N dual H-bridge driver module ---------- */
// Logic header: ENA IN1 IN2 IN3 IN4 ENB (HIGH above 2.3 V, so 3.3 V boards work). Power: 12V (motor supply, 5 to 35 V),
// GND, and 5V, which the onboard regulator drives when its jumper is on (it needs about 7 V or more on 12V); with the
// jumper off, or a low supply, feed 5 V into it for the logic. Each channel: EN HIGH and IN1 ≠ IN2 runs the motor one
// way or the other; IN1 = IN2 brakes it; EN LOW lets it coast. The bipolar bridge drops about 2 V in total, so a 7.4 V
// pack gives the motor about 5.4 V. The ENA and ENB jumpers tie enable HIGH; pull them to drive EN with PWM for speed.
const L298_HI = 1.2, L298_LO = 0.9, L298_R = 0.6;
BLOCKS.l298n = {
  label: 'L298N motor driver', pre: 'U', module: true,
  pins: [['12V', 0, 0], ['GND', 1, 0], ['5V', 2, 0], ['ENA', 3, 0], ['IN1', 4, 0], ['IN2', 5, 0], ['IN3', 6, 0], ['IN4', 7, 0], ['ENB', 8, 0],
    ['OUT1', 0, -5], ['OUT2', 1, -5], ['OUT3', 7, -5], ['OUT4', 8, -5]],
  box: [-0.7, -4.3, 8.7, -0.7],
  def: () => ({ jumperA: true, jumperB: true, reg: true }),
  fields: [['jumperA', 'ENA jumper (always on)', 'sel', [[true, 'On'], [false, 'Off: drive ENA']]], ['jumperB', 'ENB jumper (always on)', 'sel', [[true, 'On'], [false, 'Off: drive ENB']]],
    ['reg', '5V regulator jumper', 'sel', [[true, 'On: 5V pin is an output'], [false, 'Off: feed 5 V in']]]],
  value: (e) => (e.failed ? 'BURNED' : !e.logic ? 'NO LOGIC POWER' : `A ${e.modeA || 'OFF'} · B ${e.modeB || 'OFF'}`),
  stamp(h) {
    const { e } = h, p = e.props || {}, gnd = h.pin('GND'), v = (n) => h.vn(h.pin(n)) - h.vn(gnd);
    const vs = v('12V');
    h.sg(h.pin('12V'), gnd, 1 / 1000); // the module's own draw
    // 5 V logic: from the onboard regulator (about 2 V of dropout), or fed in from outside.
    const regOut = p.reg !== false && vs > 3 ? Math.min(5, vs - 2) : 0;
    if (regOut > 0) { const g5 = 1 / 2; h.sg(h.pin('5V'), gnd, g5); h.si(gnd, h.pin('5V'), g5 * regOut); }
    else h.sg(h.pin('5V'), gnd, 1 / 250); // about 20 mA of logic current
    for (const n of ['ENA', 'IN1', 'IN2', 'IN3', 'IN4', 'ENB']) h.sg(h.pin(n), gnd, 1e-5); // weak pull-downs
    const logic = v('5V') >= 4.3, hi = (n) => v(n) > 2.3;
    e.logic = logic;
    const channel = (en, jumper, ia, ib, oa, ob) => {
      const on = logic && vs > 2 && (jumper !== false || hi(en)), A = hi(ia), B = hi(ib), g = 1 / L298_R;
      if (!on) { h.sg(h.pin(oa), gnd, 1e-6); h.sg(h.pin(ob), gnd, 1e-6); return 'COAST'; }
      for (const [o, high] of [[oa, A], [ob, B]]) { h.sg(h.pin(o), gnd, g); h.si(gnd, h.pin(o), g * (high ? Math.max(0, vs - L298_HI) : L298_LO)); }
      return A === B ? 'BRAKE' : A ? 'FWD' : 'REV';
    };
    e.modeA = channel('ENA', p.jumperA, 'IN1', 'IN2', 'OUT1', 'OUT2');
    e.modeB = channel('ENB', p.jumperB, 'IN3', 'IN4', 'OUT3', 'OUT4');
    const conv = Math.abs(vs - (e.lastVs ?? vs)) < 1e-6 && e.lastModes === `${e.modeA}${e.modeB}`; e.lastVs = vs; e.lastModes = `${e.modeA}${e.modeB}`;
    return conv;
  },
  post(h) {
    const { e } = h, gnd = h.pin('GND'), v = (n) => h.vn(h.pin(n)) - h.vn(gnd), vs = v('12V');
    const out = (o, mode, high) => (mode === 'COAST' ? 0 : ((high ? Math.max(0, vs - L298_HI) : L298_LO) - v(o)) / L298_R);
    const hiIn = (n) => v(n) > 2.3;
    const iA = Math.max(Math.abs(out('OUT1', e.modeA, hiIn('IN1'))), Math.abs(out('OUT2', e.modeA, hiIn('IN2'))));
    const iB = Math.max(Math.abs(out('OUT3', e.modeB, hiIn('IN3'))), Math.abs(out('OUT4', e.modeB, hiIn('IN4'))));
    e.IA = iA; e.IB = iB; e.I = iA + iB; e.Vd = vs; e.P = (iA + iB) * (L298_HI + L298_LO);
    // 2 A per channel continuous (3 A peak), 46 V supply at most; a reversed supply destroys it.
    e.stress = Math.max(iA / 2, iB / 2, vs / 46);
    h.heat(vs > 46 ? vs / 46 : vs < -0.5 ? 2 : Math.max(iA, iB) > 2 ? Math.max(iA, iB) / 2 : 0, 1.0);
    if (e.heat >= 1) h.fail(vs < -0.5 ? `${e.name} burned out: its motor supply was wired backwards.` : vs > 46 ? `${e.name} burned out: ${vs.toFixed(0)} V on a driver rated for 46 V.` : `${e.name} overheated: ${Math.max(iA, iB).toFixed(1)} A through one channel (it handles about 2 A). The motor output was shorted or stalled hard.`);
  },
  draw(d) {
    const { ctx, G: g, e } = d;
    ctx.save(); ctx.shadowBlur = 0;
    ctx.fillStyle = e.failed ? '#2a1414' : '#8f1d1d'; ctx.fillRect(-0.4 * g, -4.0 * g, 8.8 * g, 3.0 * g);
    ctx.fillStyle = '#1a1a1a'; ctx.fillRect(3.0 * g, -3.9 * g, 2.4 * g, 2.0 * g); // heatsink
    ctx.strokeStyle = '#555'; for (let i = 0; i < 6; i++) { const x = (3.2 + i * 0.4) * g; ctx.beginPath(); ctx.moveTo(x, -3.8 * g); ctx.lineTo(x, -2.0 * g); ctx.stroke(); }
    ctx.font = `600 ${0.42 * g}px 'Geist Mono Variable', ui-monospace, monospace`; ctx.textAlign = 'center'; ctx.fillStyle = '#f0d0d0';
    ctx.fillText('L298N', 4.2 * g, -1.4 * g);
    const led = (x, on) => { ctx.beginPath(); ctx.arc(x * g, -1.4 * g, 0.18 * g, 0, Math.PI * 2); ctx.fillStyle = on ? '#ff4040' : '#3a1010'; ctx.fill(); };
    led(0.6, e.logic && !e.failed);
    ctx.restore();
  },
};

/** What a sensor input means when a truth test switches it on or off (shown in truth tables). */
export const INPUT_WORDS = {
  switch: ['open', 'closed'], button: ['up', 'pressed'], pir: ['still', 'motion'], touch: ['idle', 'touched'], ir: ['clear', 'object'],
  gas: ['clean', 'gas'], ldr: ['dark', 'bright'], photo: ['dark', 'bright'], soil: ['dry', 'wet'], sonar: ['near', 'far'],
  ntc: ['cold', 'hot'], pot: ['0%', '100%'], dht: ['20°C', '40°C'],
};

/** Resistance of the bare photoresistor and thermistor parts (two-ended, in the toolbar). */
export const photoR = (light) => 200000 * 0.0025 ** (Math.min(100, Math.max(0, light)) / 100); // dark 200 kΩ … bright 500 Ω
export const ntcR = (temp) => 10000 * Math.exp(3950 * (1 / (temp + 273.15) - 1 / 298.15)); // 10 kΩ at 25 °C
