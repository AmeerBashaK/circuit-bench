// Missions: 50 hand-made levels in six chapters, each adding one idea, then endless generated levels.
// Most levels list goals the live simulation must hold for `hold` simulated seconds.
// Logic levels (and the two switch levels) are checked with a truth test instead: every input combination in turn.
// Every hand-made level carries a hidden `solution` (and sometimes an `act`) that the Node test builds to prove it can be won.
import { BLOCKS, INPUT_WORDS, fA } from './engine.js';

const P = (x, y) => ({ x, y });
const LOCK = true;
const alive = (b, type) => b.els.filter((e) => e.type === type && !e.failed);
const leds = (b) => alive(b, 'led');
const lit = (e, min = 0.003) => e.I > min;
const partCount = (b) => b.els.filter((e) => e.type !== 'wire' && e.type !== 'meter' && !e.locked).length; // the multimeter is a tool, not a part
const maxStress = (b) => Math.max(0, ...b.els.filter((e) => !e.failed && e.type !== 'dc' && e.type !== 'ac').map((e) => e.stress || 0));
const inWindow = (e, lo, hi) => e.I >= lo && e.I <= hi;
const mA = (x) => x / 1000;
const across = (b, name) => { const e = b.byName(name); return e ? b.voltageAt(name, 0) - b.voltageAt(name, 1) : NaN; };
const onlyKilo = (b) => { const r = b.els.filter((e) => e.type === 'resistor' && !e.locked); return r.length > 0 && r.every((e) => Math.abs(e.props.R - 1000) < 1); };
const noOverload = { text: 'No part above its rating', test: (b) => maxStress(b) <= 1 };

// A battery on the left (+ at the top) and an optional dark LED on the right, joined by nothing.
function sourceAndLed(add, V, color, ledLocked = LOCK, extra) {
  add('dc', P(-10, -4), P(-10, 4), { V }, LOCK);
  if (color) add('led', P(8, -4), P(8, 4), { color, Imax: 0.03 }, ledLocked);
  extra?.(add);
}
// A battery, a ground wire along the bottom and a named load (a resistor used as a meter) on the right.
function sourceAndMeter(add, src, R, name = 'OUT') {
  if (src.ac) add('ac', P(-10, -4), P(-10, 4), { V: src.V, f: src.f }, LOCK); else add('dc', P(-10, -4), P(-10, 4), { V: src.V }, LOCK);
  add('resistor', P(8, -4), P(8, 4), { R, P: 0.25 }, LOCK, name);
  add('wire', P(8, 4), P(-10, 4), {}, LOCK);
}

// Hidden reference-solution helpers.
const k10 = { R: 10000, P: 0.25 }, k1 = { R: 1000, P: 0.25 };
const R = (add, a, b, ohms, P_ = 0.25) => add('resistor', a, b, { R: ohms, P: P_ });
const npn = (add, base) => add('bjt', base, 0); // collector at base +(2,−2), emitter at base +(2,+2)
function wire(add, a, b) { add('wire', a, b, {}); }
const led = (add, a, b, color = 'red') => add('led', a, b, { color, Imax: 0.03 });
const home = (add, from) => wire(add, from, P(-10, 4)); // back to the battery's minus

const BASICS = [
  {
    title: 'Close the loop',
    brief: 'The resistor and LED are already here. Join them to the battery with wires so current can go round.',
    hint: 'Current needs a full loop: battery +, resistor, LED, and back to battery −. Drag from one dot to another to draw a wire.',
    allowed: ['wire'], hold: 1.5,
    setup: (add) => { sourceAndLed(add, 9, 'red'); add('resistor', P(-4, -4), P(4, -4), { R: 470, P: 0.25 }, LOCK); },
    goals: [{ text: 'LED1 lit above 3 mA', test: (b) => leds(b).some((e) => lit(e)) }],
    solution: (add) => { wire(add, P(-10, -4), P(-4, -4)); wire(add, P(4, -4), P(8, -4)); home(add, P(8, 4)); },
  },
  {
    title: 'First light',
    brief: 'The red LED is dark. Wire it to the 9 V battery so it glows, without letting it burn out.',
    hint: 'Without a resistor the LED takes far too much current. Add one in series.',
    allowed: ['wire', 'resistor'], hold: 2,
    setup: (add) => sourceAndLed(add, 9, 'red'),
    goals: [{ text: 'LED1 lit above 5 mA', test: (b) => leds(b).some((e) => lit(e, mA(5))) }, noOverload],
    solution: (add) => { R(add, P(-10, -4), P(8, -4), 470); home(add, P(8, 4)); },
  },
  {
    title: 'Flip the switch',
    brief: 'Put switch S1 in the loop so it controls the LED, then close it to switch the light on.',
    hint: 'A switch is a gap you can open and close. It goes in series, in the same loop as the LED. Select it and press Close.',
    allowed: ['wire', 'resistor'], hold: 1.5,
    setup: (add) => { sourceAndLed(add, 9, 'red'); add('switch', P(-6, -6), P(-2, -6), { closed: false }, LOCK, 'S1'); },
    goals: [
      { text: 'S1 is closed', test: (b) => !!b.byName('S1')?.props.closed },
      { text: 'Current flows through S1 and LED1 (above 5 mA)', test: (b) => Math.abs(b.byName('S1')?.I || 0) > mA(5) && leds(b).some((e) => lit(e, mA(5))) },
      noOverload,
    ],
    solution: (add) => { wire(add, P(-10, -4), P(-6, -6)); R(add, P(-2, -6), P(8, -4), 470); home(add, P(8, 4)); },
    act: async (b, step) => { b.setInput('S1', true); await step(0.2); },
  },
  {
    title: 'Push to light',
    brief: 'Wire push button PB1 so the LED is lit only while you hold it down. Hold it for one second.',
    hint: 'A push button is a switch that springs back open. Wire it like S1 last level, then click and hold it on the bench.',
    allowed: ['wire', 'resistor'], hold: 1,
    setup: (add) => { sourceAndLed(add, 9, 'green'); add('button', P(-6, -6), P(-2, -6), {}, LOCK, 'PB1'); },
    goals: [
      { text: 'PB1 held down', test: (b) => !!b.byName('PB1')?.props.pressed },
      { text: 'LED1 lit through PB1 (above 5 mA)', test: (b) => Math.abs(b.byName('PB1')?.I || 0) > mA(5) && leds(b).some((e) => lit(e, mA(5))) },
      noOverload,
    ],
    solution: (add) => { wire(add, P(-10, -4), P(-6, -6)); R(add, P(-2, -6), P(8, -4), 470); home(add, P(8, 4)); },
    act: async (b, step) => { b.press(b.byName('PB1'), true); await step(0.2); },
  },
  {
    title: 'Dial it in',
    brief: 'Run the green LED at 12 to 18 mA from 9 V. Too little and it is dim, too much and it cooks.',
    hint: 'Current ≈ (supply − LED voltage) ÷ R. A green LED drops about 2.2 V.',
    allowed: ['wire', 'resistor'], hold: 3,
    setup: (add) => sourceAndLed(add, 9, 'green'),
    goals: [{ text: 'LED1 between 12 and 18 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(12), mA(18))) }],
    solution: (add) => { R(add, P(-10, -4), P(8, -4), 450); home(add, P(8, 4)); },
  },
  {
    title: 'Two in series',
    brief: 'Only 1 kΩ resistors on this level. Run the red LED at 3 to 4 mA from 9 V.',
    hint: 'One 1 kΩ gives about 7 mA. Resistors in a row add up: two of them make 2 kΩ.',
    allowed: ['wire', 'resistor'], hold: 2,
    setup: (add) => sourceAndLed(add, 9, 'red'),
    goals: [
      { text: 'LED1 between 3 and 4 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(3), mA(4))) },
      { text: 'Every resistor you add is 1 kΩ', test: onlyKilo },
    ],
    solution: (add) => { R(add, P(-10, -4), P(-2, -4), 1000); R(add, P(-2, -4), P(8, -4), 1000); home(add, P(8, 4)); },
  },
];

const RESISTORS = [
  {
    title: 'Side by side',
    brief: 'Still only 1 kΩ resistors. This time run the red LED at 12 to 16 mA from 9 V.',
    hint: 'Two resistors side by side give current two paths, so together they act like 500 Ω.',
    allowed: ['wire', 'resistor'], hold: 2,
    setup: (add) => sourceAndLed(add, 9, 'red'),
    goals: [
      { text: 'LED1 between 12 and 16 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(12), mA(16))) },
      { text: 'Every resistor you add is 1 kΩ', test: onlyKilo },
    ],
    solution: (add) => { R(add, P(-10, -4), P(8, -4), 1000); wire(add, P(-10, -4), P(-10, -8)); R(add, P(-10, -8), P(8, -8), 1000); wire(add, P(8, -8), P(8, -4)); home(add, P(8, 4)); },
  },
  {
    title: 'Halfway there',
    brief: 'Make OUT read between 4.2 and 4.8 V from the 9 V battery. That is about half.',
    hint: 'A voltage divider: two equal resistors in a row from + to −. The point between them sits halfway. Connect OUT there.',
    allowed: ['wire', 'resistor'], hold: 2,
    setup: (add) => sourceAndMeter(add, { V: 9 }, 100000),
    goals: [{ text: 'OUT between 4.2 and 4.8 V', test: (b) => { const v = across(b, 'OUT'); return v >= 4.2 && v <= 4.8; } }],
    solution: (add) => { R(add, P(-10, -4), P(2, -4), 1000); R(add, P(2, -4), P(2, 4), 1000); wire(add, P(2, -4), P(8, -4)); },
  },
  {
    title: 'Power for a chip',
    brief: 'Many sensors run on 3.3 V. Make OUT read 3.1 to 3.5 V from the 9 V battery.',
    hint: 'In a divider, the bottom resistor gets its share of the 9 V. For 3.3 V the top one must be about 1.7 times the bottom one.',
    allowed: ['wire', 'resistor'], hold: 2,
    setup: (add) => sourceAndMeter(add, { V: 9 }, 100000),
    goals: [{ text: 'OUT between 3.1 and 3.5 V', test: (b) => { const v = across(b, 'OUT'); return v >= 3.1 && v <= 3.5; } }],
    solution: (add) => { R(add, P(-10, -4), P(2, -4), 1700); R(add, P(2, -4), P(2, 4), 1000); wire(add, P(2, -4), P(8, -4)); },
  },
  {
    title: 'Bright and dim',
    brief: 'Light both LEDs from 9 V: one bright at 15 to 20 mA, the other dim at 1 to 3 mA.',
    hint: 'Each LED gets its own resistor. A bigger resistor means less current and a dimmer light.',
    allowed: ['wire', 'resistor'], hold: 2,
    setup: (add) => { sourceAndLed(add, 9, 'red'); add('led', P(12, -4), P(12, 4), { color: 'red', Imax: 0.03 }, LOCK); },
    goals: [
      { text: 'One LED between 15 and 20 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(15), mA(20))) },
      { text: 'One LED between 1 and 3 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(1), mA(3))) },
    ],
    solution: (add) => { R(add, P(-10, -4), P(8, -4), 400); wire(add, P(-10, -4), P(-10, -8)); R(add, P(-10, -8), P(12, -4), 3300); wire(add, P(12, 4), P(8, 4)); home(add, P(8, 4)); },
  },
  {
    title: 'Power budget',
    brief: 'A 24 V rail and a blue LED at 15 to 25 mA. You only have 0.25 W resistors, and one alone will overheat.',
    hint: 'Split the voltage across several resistors so each one burns less power.',
    allowed: ['wire', 'resistor'], hold: 4,
    setup: (add) => sourceAndLed(add, 24, 'blue'),
    goals: [
      { text: 'LED1 between 15 and 25 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(15), mA(25))) },
      { text: 'Every resistor rated 0.25 W or less', test: (b) => b.els.filter((e) => e.type === 'resistor').every((e) => e.props.P <= 0.25) },
      { text: 'No part above 90% of its rating', test: (b) => maxStress(b) <= 0.9 },
    ],
    solution: (add) => { R(add, P(-10, -4), P(-4, -4), 350); R(add, P(-4, -4), P(2, -4), 350); R(add, P(2, -4), P(8, -4), 350); home(add, P(8, 4)); },
  },
  {
    title: 'Odd value',
    brief: 'Only 1 kΩ resistors again. Run the red LED at 4.5 to 5 mA from 9 V. You need 1.5 kΩ.',
    hint: 'Mix both tricks: one 1 kΩ in a row with a pair of 1 kΩ side by side (500 Ω).',
    allowed: ['wire', 'resistor'], hold: 2,
    setup: (add) => sourceAndLed(add, 9, 'red'),
    goals: [
      { text: 'LED1 between 4.5 and 5 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(4.5), mA(5))) },
      { text: 'Every resistor you add is 1 kΩ', test: onlyKilo },
    ],
    solution: (add) => { R(add, P(-10, -4), P(0, -4), 1000); R(add, P(0, -4), P(8, -4), 1000); wire(add, P(0, -4), P(0, -8)); R(add, P(0, -8), P(8, -8), 1000); wire(add, P(8, -8), P(8, -4)); home(add, P(8, 4)); },
  },
];

// Three LEDs, each with its own resistor, side by side (used by two solutions).
function threeBranches(add, specs) {
  const xs = [0, 4, 8], tops = [-4, -6, -8];
  specs.forEach(([ohms, color], i) => { R(add, P(-10, -4), P(xs[i], tops[i]), ohms); led(add, P(xs[i], tops[i]), P(xs[i], 4), color); });
  wire(add, P(8, 4), P(4, 4)); wire(add, P(4, 4), P(0, 4)); home(add, P(0, 4));
}
// Two loose switches, a 5 V supply with rails, and output Y: the player wires the switches themselves.
function switchBench(add) {
  add('dc', P(-14, -6), P(-14, 6), { V: 5 }, LOCK);
  add('wire', P(-14, -6), P(16, -6), {}, LOCK);
  add('wire', P(-14, 6), P(16, 6), {}, LOCK);
  add('switch', P(-2, -2), P(2, -2), { closed: false }, LOCK, 'A');
  add('switch', P(-2, 2), P(2, 2), { closed: false }, LOCK, 'B');
  add('resistor', P(12, -2), P(12, 6), { R: 1000, P: 0.25 }, LOCK, 'Y');
}

const LEDS = [
  {
    title: 'Two in a row',
    brief: 'Light two LEDs in series from one resistor. The same current must pass through both.',
    hint: 'Series means one path: battery, resistor, LED, LED, back to the battery.',
    allowed: ['wire', 'resistor', 'led'], hold: 3,
    setup: (add) => sourceAndLed(add, 9, null),
    goals: [
      { text: 'Two LEDs lit above 5 mA', test: (b) => leds(b).filter((e) => lit(e, mA(5))).length >= 2 },
      { text: 'They share the same current', test: (b) => { const l = leds(b).filter((e) => lit(e, mA(5))).sort((a, c) => c.I - a.I); return l.length >= 2 && Math.abs(l[0].I - l[1].I) / l[0].I < 0.05; } },
      noOverload,
    ],
    solution: (add) => { R(add, P(-10, -4), P(0, -4), 300); led(add, P(0, -4), P(8, -4)); led(add, P(8, -4), P(8, 4)); home(add, P(8, 4)); },
  },
  {
    title: 'Three at once',
    brief: 'From a 5 V supply, light three LEDs at the same time, each between 8 and 20 mA.',
    hint: 'Give each LED its own resistor and put the branches side by side.',
    allowed: ['wire', 'resistor', 'led'], hold: 3,
    setup: (add) => sourceAndLed(add, 5, null),
    goals: [{ text: 'Three LEDs between 8 and 20 mA', test: (b) => leds(b).filter((e) => inWindow(e, mA(8), mA(20))).length >= 3 }, noOverload],
    solution: (add) => threeBranches(add, [[220, 'red'], [220, 'red'], [220, 'red']]),
  },
  {
    title: 'Rainbow rail',
    brief: 'From 12 V, light a red, a green and a blue LED, each between 5 and 20 mA, using 8 parts or fewer.',
    hint: 'Each colour drops a different voltage, so each needs its own resistor value.',
    allowed: ['wire', 'resistor', 'led'], hold: 3,
    setup: (add) => sourceAndLed(add, 12, null),
    goals: [
      ...['red', 'green', 'blue'].map((c) => ({ text: `${c[0].toUpperCase() + c.slice(1)} LED between 5 and 20 mA`, test: (b) => leds(b).some((e) => e.props.color === c && inWindow(e, mA(5), mA(20))) })),
      { text: '8 parts or fewer (wires free)', test: (b) => partCount(b) <= 8 },
    ],
    solution: (add) => threeBranches(add, [[840, 'red'], [820, 'green'], [740, 'blue']]),
  },
  {
    title: 'Both switches',
    brief: 'Wire switches A and B so output Y gets 5 V only when A and B are both closed. Then press Test.',
    hint: 'Put the two switches one after the other, in a row, between the top rail and Y. Current needs both gaps closed.',
    allowed: ['wire'], hold: 0, goals: [],
    logic: { inputs: ['A', 'B'], outputs: ['Y'], truth: ([a, b]) => [a && b], need: {}, direct: true },
    setup: switchBench,
    solution: (add) => { wire(add, P(-2, -6), P(-2, -2)); wire(add, P(2, -2), P(-2, 2)); wire(add, P(2, 2), P(12, -2)); },
  },
  {
    title: 'Either switch',
    brief: 'Now rewire them so Y gets 5 V when A or B is closed, or both. Then press Test.',
    hint: 'Put the switches side by side: each one joins the top rail to Y on its own.',
    allowed: ['wire'], hold: 0, goals: [],
    logic: { inputs: ['A', 'B'], outputs: ['Y'], truth: ([a, b]) => [a || b], need: {}, direct: true },
    setup: switchBench,
    solution: (add) => { wire(add, P(-2, -6), P(-2, -2)); wire(add, P(-2, -2), P(-4, 2)); wire(add, P(-4, 2), P(-2, 2)); wire(add, P(2, -2), P(12, -2)); wire(add, P(2, 2), P(6, 0)); wire(add, P(6, 0), P(12, -2)); },
  },
  {
    title: 'The gauntlet',
    brief: 'Four LEDs from 24 V, every part under 70% of its rating, 8 parts or fewer.',
    hint: 'A long series string drops most of the voltage in the LEDs and spares the resistors.',
    allowed: ['wire', 'resistor', 'led', 'diode'], hold: 4,
    setup: (add) => sourceAndLed(add, 24, null),
    goals: [
      { text: 'Four LEDs lit above 5 mA', test: (b) => leds(b).filter((e) => lit(e, mA(5))).length >= 4 },
      { text: 'Every part under 70% of its rating', test: (b) => maxStress(b) <= 0.7 },
      { text: '8 parts or fewer (wires free)', test: (b) => partCount(b) <= 8 },
    ],
    solution: (add) => { R(add, P(-10, -4), P(-4, -4), 820); R(add, P(-4, -4), P(0, -4), 820); led(add, P(0, -4), P(4, -4)); led(add, P(4, -4), P(8, -4)); led(add, P(8, -4), P(8, 0)); led(add, P(8, 0), P(8, 4)); home(add, P(8, 4)); },
  },
];

const DIODES = [
  {
    title: 'One way only',
    brief: 'A diode lets current through in one direction only. Put one in the loop so the LED still lights.',
    hint: 'The diode\'s bar end is where current comes out. Point it the same way current flows: from + towards the LED.',
    allowed: ['wire', 'resistor', 'diode'], hold: 2,
    setup: (add) => sourceAndLed(add, 9, 'yellow'),
    goals: [
      { text: 'A diode carries above 5 mA', test: (b) => alive(b, 'diode').some((e) => e.I > mA(5)) },
      { text: 'LED1 lit above 5 mA', test: (b) => leds(b).some((e) => lit(e, mA(5))) },
      noOverload,
    ],
    solution: (add) => { add('diode', P(-10, -4), P(-4, -4), {}); R(add, P(-4, -4), P(8, -4), 390); home(add, P(8, 4)); },
  },
  {
    title: 'Drop with diodes',
    brief: 'Each diode in a row eats about 0.7 V. Using only diodes, bring OUT down to 2.6 to 3.4 V from 5 V.',
    hint: 'Count it out: 5 V minus 0.7 V per diode. Three in a row lands near 3 V.',
    allowed: ['wire', 'diode'], hold: 2,
    setup: (add) => sourceAndMeter(add, { V: 5 }, 1000),
    goals: [{ text: 'OUT between 2.6 and 3.4 V', test: (b) => { const v = across(b, 'OUT'); return v >= 2.6 && v <= 3.4; } }],
    solution: (add) => { add('diode', P(-10, -4), P(-6, -4), {}); add('diode', P(-6, -4), P(-2, -4), {}); add('diode', P(-2, -4), P(8, -4), {}); },
  },
  {
    title: 'Charge up',
    brief: 'A capacitor stores charge like a tiny battery. Charge C1 above 8 V through a resistor.',
    hint: 'Join + to C1 through a resistor. Watch its voltage climb fast at first, then slower.',
    allowed: ['wire', 'resistor'], hold: 1,
    setup: (add) => { add('dc', P(-10, -4), P(-10, 4), { V: 9 }, LOCK); add('capacitor', P(8, -4), P(8, 4), { C: 1000, Vmax: 16, polar: true }, LOCK, 'C1'); add('wire', P(8, 4), P(-10, 4), {}, LOCK); },
    goals: [{ text: 'C1 charged above 8 V', test: (b) => (b.byName('C1')?.vc || 0) > 8 }, noOverload],
    solution: (add) => R(add, P(-10, -4), P(8, -4), 1000),
    act: async (b, step) => { await step(3); },
  },
  {
    title: 'Afterglow',
    brief: 'Keep an LED lit for 2 seconds after the switch is opened and the battery is cut off.',
    hint: 'A big capacitor can store charge while the switch is closed, then feed the LED.',
    allowed: ['wire', 'resistor', 'capacitor', 'led'], hold: 2,
    setup: (add) => { add('dc', P(-10, -4), P(-10, 4), { V: 9 }, LOCK); add('switch', P(-10, -4), P(-4, -4), { closed: true }, LOCK, 'S1'); },
    goals: [
      { text: 'Switch S1 is open', test: (b) => b.els.some((e) => e.type === 'switch' && !e.props.closed) },
      { text: 'An LED is still lit above 2 mA', test: (b) => leds(b).some((e) => lit(e, mA(2))) },
    ],
    solution: (add) => { add('capacitor', P(-4, -4), P(-4, 4), { C: 2200, Vmax: 16, polar: true }); R(add, P(-4, -4), P(8, -4), 1000); led(add, P(8, -4), P(8, 4)); wire(add, P(8, 4), P(-4, 4)); wire(add, P(-4, 4), P(-10, 4)); },
    act: async (b, step) => { await step(3); b.setInput('S1', false); await step(0.1); },
  },
  {
    title: 'Tame the AC',
    brief: 'The source swings ±10 V twice a second. Keep the LED lit without a single flicker for 3 seconds.',
    hint: 'A diode stops the reverse swing; a capacitor fills the gaps between peaks.',
    allowed: ['wire', 'resistor', 'diode', 'capacitor', 'led'], hold: 3,
    setup: (add) => { add('ac', P(-10, -4), P(-10, 4), { V: 10, f: 2 }, LOCK); add('led', P(8, -4), P(8, 4), { color: 'yellow', Imax: 0.03 }, LOCK); },
    goals: [{ text: 'LED1 never drops below 2 mA', test: (b) => leds(b).some((e) => lit(e, mA(2))) }, noOverload],
    solution: (add) => { add('diode', P(-10, -4), P(-4, -4), {}); add('capacitor', P(-4, -4), P(-4, 4), { C: 2200, Vmax: 16, polar: true }); R(add, P(-4, -4), P(8, -4), 470); home(add, P(8, 4)); },
    act: async (b, step) => { await step(1); },
  },
  {
    title: 'Make DC from AC',
    brief: 'Turn the ±12 V AC into steady DC: OUT must stay between 7 and 12 V for 3 seconds.',
    hint: 'Same trick as the last level, with no LED this time: a diode, then a big capacitor across OUT.',
    allowed: ['wire', 'resistor', 'diode', 'capacitor'], hold: 3,
    setup: (add) => sourceAndMeter(add, { ac: true, V: 12, f: 1 }, 1000),
    goals: [{ text: 'OUT stays between 7 and 12 V', test: (b) => { const v = across(b, 'OUT'); return v >= 7 && v <= 12; } }, noOverload],
    solution: (add) => { add('diode', P(-10, -4), P(-4, -4), {}); add('capacitor', P(-4, -4), P(-4, 4), { C: 4700, Vmax: 16, polar: true }); wire(add, P(-4, -4), P(8, -4)); },
    act: async (b, step) => { await step(2); },
  },
];

// The collector side for transistor levels: + → resistor → LED → collector at (2,−2); emitter (2,2) → minus.
function collectorLed(add, ohms, base) {
  R(add, P(-10, -4), P(2, -8), ohms); led(add, P(2, -8), P(2, -2)); npn(add, P(0, 0)); wire(add, P(2, 2), P(2, 4)); home(add, P(2, 4));
  if (base) R(add, P(-10, -4), P(0, 0), base);
}
const bjtOver = (b, i) => alive(b, 'bjt').some((e) => Math.abs(e.Ic || 0) > i);

const TRANSISTORS = [
  {
    title: 'Small current, big light',
    brief: 'Use a transistor so a tiny base current switches an LED on at more than 10 mA.',
    hint: 'LED and resistor on the collector, a large resistor (around 20 kΩ) into the base.',
    allowed: ['wire', 'resistor', 'led', 'bjt'], hold: 3,
    setup: (add) => sourceAndLed(add, 9, null),
    goals: [
      { text: 'An LED lit above 10 mA', test: (b) => leds(b).some((e) => lit(e, mA(10))) },
      { text: 'Transistor collector above 10 mA', test: (b) => bjtOver(b, mA(10)) },
      { text: 'Base current under 0.5 mA', test: (b) => alive(b, 'bjt').some((e) => Math.abs(e.Ic || 0) > mA(10) && Math.abs(e.Ib || 0) < mA(0.5)) },
    ],
    solution: (add) => collectorLed(add, 330, 22000),
  },
  {
    title: 'Gain',
    brief: 'No resistor on the collector this time. Let the base resistor alone set the LED to 10 to 15 mA.',
    hint: 'This transistor multiplies its base current by about 100. For 12 mA you need about 0.12 mA into the base: (9 − 0.7) ÷ 0.12 mA ≈ 68 kΩ.',
    allowed: ['wire', 'resistor', 'led', 'bjt'], hold: 3,
    setup: (add) => sourceAndLed(add, 9, null),
    goals: [
      { text: 'An LED between 10 and 15 mA', test: (b) => leds(b).some((e) => inWindow(e, mA(10), mA(15))) },
      { text: 'No resistor carries more than 1 mA', test: (b) => b.els.filter((e) => e.type === 'resistor').every((e) => Math.abs(e.I) <= mA(1)) },
      noOverload,
    ],
    solution: (add) => { wire(add, P(-10, -4), P(-10, -8)); wire(add, P(-10, -8), P(2, -8)); led(add, P(2, -8), P(2, -2)); npn(add, P(0, 0)); wire(add, P(2, 2), P(2, 4)); home(add, P(2, 4)); R(add, P(-10, -4), P(0, 0), 68000); },
  },
  {
    title: 'Two lights, one switch',
    brief: 'One transistor drives two LEDs, each above 8 mA, with under 0.5 mA into its base.',
    hint: 'Give each LED its own resistor and join both to the collector. The transistor carries the total.',
    allowed: ['wire', 'resistor', 'led', 'bjt'], hold: 3,
    setup: (add) => sourceAndLed(add, 9, null),
    goals: [
      { text: 'Two LEDs above 8 mA', test: (b) => leds(b).filter((e) => lit(e, mA(8))).length >= 2 },
      { text: 'Collector above 20 mA, base under 0.5 mA', test: (b) => alive(b, 'bjt').some((e) => Math.abs(e.Ic || 0) > mA(20) && Math.abs(e.Ib || 0) < mA(0.5)) },
      noOverload,
    ],
    solution: (add) => { collectorLed(add, 330, 18000); R(add, P(-10, -4), P(6, -8), 330); led(add, P(6, -8), P(2, -2)); },
  },
  {
    title: 'Super gain',
    brief: 'Light an LED above 15 mA while under 0.02 mA flows into the first base. One transistor cannot do it.',
    hint: 'Chain two: the first transistor\'s emitter feeds the second one\'s base, and their collectors join. Gains multiply.',
    allowed: ['wire', 'resistor', 'led', 'bjt'], hold: 3,
    setup: (add) => sourceAndLed(add, 9, null),
    goals: [
      { text: 'An LED lit above 15 mA', test: (b) => leds(b).some((e) => lit(e, mA(15))) },
      { text: 'Smallest base current under 0.02 mA', test: (b) => { const ib = alive(b, 'bjt').map((e) => Math.abs(e.Ib || 0)).filter((i) => i > 1e-7); return ib.length > 0 && Math.min(...ib) < mA(0.02); } },
      noOverload,
    ],
    solution: (add) => {
      npn(add, P(0, 0)); npn(add, P(2, 2)); wire(add, P(2, -2), P(4, -2)); wire(add, P(4, -2), P(4, 0));
      R(add, P(-10, -4), P(4, -8), 330); led(add, P(4, -8), P(4, -2)); wire(add, P(4, 4), P(-10, 4)); R(add, P(-10, -4), P(0, 0), 470000);
    },
  },
  {
    title: 'Delay off',
    brief: 'Press and release PB1. The LED must stay lit, through a transistor, for 1.5 s after you let go.',
    hint: 'While PB1 is held, charge a capacitor. When you let go, the capacitor keeps feeding the base through a resistor.',
    allowed: ['wire', 'resistor', 'led', 'bjt', 'capacitor'], hold: 1.5,
    setup: (add) => { sourceAndLed(add, 9, null); add('button', P(-10, -4), P(-6, -4), {}, LOCK, 'PB1'); },
    goals: [
      { text: 'PB1 released', test: (b) => !b.byName('PB1')?.props.pressed },
      { text: 'LED lit above 5 mA through a transistor', test: (b) => leds(b).some((e) => lit(e, mA(5))) && bjtOver(b, mA(5)) },
    ],
    solution: (add) => {
      R(add, P(-6, -4), P(-6, 0), 100); add('capacitor', P(-6, 0), P(-6, 4), { C: 1000, Vmax: 16, polar: true }); R(add, P(-6, 0), P(0, 0), 10000);
      R(add, P(-10, -4), P(2, -8), 330); led(add, P(2, -8), P(2, -2)); npn(add, P(0, 0)); wire(add, P(2, 2), P(2, 4)); home(add, P(2, 4));
    },
    act: async (b, step) => { const pb = b.byName('PB1'); b.press(pb, true); await step(0.6); b.press(pb, false); await step(0.1); },
  },
  {
    title: 'Heavy load',
    brief: 'From 24 V, light four LEDs in a row through a transistor: above 10 mA, under 0.5 mA into the base, every part under 80%.',
    hint: 'The LED string and its resistors sit on the collector. Split the resistor in two so neither overheats.',
    allowed: ['wire', 'resistor', 'led', 'bjt'], hold: 3,
    setup: (add) => sourceAndLed(add, 24, null),
    goals: [
      { text: 'Four LEDs lit above 10 mA', test: (b) => leds(b).filter((e) => lit(e, mA(10))).length >= 4 },
      { text: 'Collector above 10 mA, base under 0.5 mA', test: (b) => alive(b, 'bjt').some((e) => Math.abs(e.Ic || 0) > mA(10) && Math.abs(e.Ib || 0) < mA(0.5)) },
      { text: 'Every part under 80% of its rating', test: (b) => maxStress(b) <= 0.8 },
    ],
    solution: (add) => {
      wire(add, P(-10, -4), P(-10, -10)); R(add, P(-10, -10), P(-4, -10), 470); R(add, P(-4, -10), P(0, -10), 470);
      led(add, P(0, -10), P(4, -10)); led(add, P(4, -10), P(8, -10)); led(add, P(8, -10), P(8, -6)); led(add, P(8, -6), P(2, -2));
      npn(add, P(0, 0)); wire(add, P(2, 2), P(2, 4)); home(add, P(2, 4)); R(add, P(-10, -4), P(0, 0), 82000);
    },
  },
];

// ---------- Logic chapter ----------
// Every logic level gives the same fixed bench: a 5 V supply, a power rail along the top (y = −6) and a
// ground rail along the bottom (y = 6), input switches with 1 kΩ pull-downs (their input point is the lower
// end of each switch, at y = −2), and one 100 kΩ output meter per output (top end at y = −2).
// The student wires the gate in between. A level passes when the truth test gets every row right.
const LOGIC_TOOLS = ['wire', 'resistor', 'diode', 'bjt', 'led'];
const INPUT_X = { A: -10, B: -6, C: -2, S: -2 };
const HIGH = 3.0, LOW = 1.5; // volts: a gate output must be clearly one or the other

function logicBench(add, inputs, outputs, width) {
  add('dc', P(-14, -6), P(-14, 6), { V: 5 }, LOCK);
  add('wire', P(-14, -6), P(width, -6), {}, LOCK); // power rail
  add('wire', P(-14, 6), P(width, 6), {}, LOCK);   // ground rail
  for (const n of inputs) {
    const x = INPUT_X[n];
    add('switch', P(x, -6), P(x, -2), { closed: false }, LOCK, n);
    add('resistor', P(x, -2), P(x, 6), { R: 1000, P: 0.25 }, LOCK, `R${n}`);
  }
  for (const [n, x] of outputs) add('resistor', P(x, -2), P(x, 6), { R: 100000, P: 0.25 }, LOCK, n);
}

const A_IN = P(-10, -2), B_IN = P(-6, -2), C_IN = P(-2, -2);
/** NOT: input point → 10 k → base at (bx, by); collector pulled up by 1 k; emitter to ground. Returns the output point. */
function notGate(add, input, bx, by) {
  add('resistor', input, P(bx, by), k10); npn(add, P(bx, by));
  add('resistor', P(bx + 2, -6), P(bx + 2, by - 2), k1); wire(add, P(bx + 2, by + 2), P(bx + 2, 6));
  return P(bx + 2, by - 2);
}
/** NAND: two transistors in series under one pull-up. Returns the output point. */
function nandGate(add, a, b, bx) {
  add('resistor', a, P(bx, 0), k10); npn(add, P(bx, 0));
  add('resistor', b, P(bx, 4), k10); npn(add, P(bx, 4)); // its emitter lands on the ground rail
  add('resistor', P(bx + 2, -6), P(bx + 2, -2), k1);
  return P(bx + 2, -2);
}
/** NOR: transistors side by side, 6 apart, sharing one pull-up. Returns the output point. */
function norGate(add, ins, bx) {
  ins.forEach((inp, i) => { const x = bx + 6 * i; add('resistor', inp, P(x, 0), k10); npn(add, P(x, 0)); wire(add, P(x + 2, 2), P(x + 2, 6)); if (i) wire(add, P(x - 4, -2), P(x + 2, -2)); });
  add('resistor', P(bx + 2, -6), P(bx + 2, -2), k1);
  return P(bx + 2 + 6 * (ins.length - 1), -2);
}
/** Three-input NAND: three transistors chained emitter to collector, side by side. Returns the output point. */
function nand3(add, ins, bx) {
  ins.forEach((inp, i) => { const x = bx + 4 * i; add('resistor', inp, P(x, 0), k10); npn(add, P(x, 0)); });
  for (const i of [0, 1]) { const x = bx + 4 * i + 2; wire(add, P(x, 2), P(x + 1, 2)); wire(add, P(x + 1, 2), P(x + 1, -2)); wire(add, P(x + 1, -2), P(x + 4, -2)); }
  wire(add, P(bx + 10, 2), P(bx + 10, 6));
  add('resistor', P(bx + 2, -6), P(bx + 2, -4), k1); wire(add, P(bx + 2, -4), P(bx + 2, -2));
  return P(bx + 2, -4);
}
/** Diode AND: a 10 k pull-up to (x, 0) and a diode from there to each input. Returns (x, 0). */
function diodeAnd(add, ins, x) {
  add('resistor', P(x, -6), P(x, 0), k10);
  for (const i of ins) add('diode', P(x, 0), i, {});
  return P(x, 0);
}
/** XOR built from NOR + NOT (= OR), NAND and a diode AND. Uses bx … bx+20. Returns the output point. */
function xorGate(add, a, b, bx) {
  const or = notGate(add, norGate(add, [a, b], bx), bx + 12, 0);
  const n = nandGate(add, a, b, bx + 16);
  return diodeAnd(add, [or, n], bx + 22);
}

const gate = (title, brief, hint, inputs, outputs, truth, need, solution, width = 16) => ({
  title, brief, hint, allowed: LOGIC_TOOLS, hold: 0, goals: [],
  logic: { inputs, outputs: outputs.map(([n]) => n), truth, need },
  setup: (add) => logicBench(add, inputs, outputs, width),
  solution,
});
const AB = ['A', 'B'], ABC = ['A', 'B', 'C'];

const LOGIC = [
  gate('Transistor switch',
    'Make output Y follow switch A, but drive it through a transistor: A on, Y high. A off, Y low.',
    'Put a 10 kΩ resistor from A into the base. Collector to the power rail, emitter to Y.',
    ['A'], [['Y', 12]], ([a]) => [a], { bjt: [1, 9] },
    (add) => { add('resistor', A_IN, P(2, 0), k10); npn(add, P(2, 0)); wire(add, P(4, -2), P(4, -6)); wire(add, P(4, 2), P(12, -2)); }),
  gate('NOT gate',
    'Build an inverter. Y is high when A is off and low when A is on.',
    'A pull-up resistor holds the collector high. When the transistor turns on, it pulls the collector to ground. Take Y from the collector.',
    ['A'], [['Y', 12]], ([a]) => [!a], { bjt: [1, 9] },
    (add) => { const y = notGate(add, A_IN, 2, 0); wire(add, y, P(12, -2)); }),
  gate('Double NOT',
    'Feed one NOT gate into another. Two flips bring you back: Y follows A again.',
    'Build your NOT gate, then a second one whose input is the first one\'s output.',
    ['A'], [['Y', 14]], ([a]) => [a], { bjt: [2, 9] },
    (add) => { const n = notGate(add, A_IN, 2, 0); const y = notGate(add, n, 8, 0); wire(add, y, P(14, -2)); }),
  gate('OR gate from diodes',
    'Y is high when A or B is on. Use diodes, no transistors.',
    'A diode from each input to Y, pointing towards Y. Then a resistor from Y to ground so Y falls low when both are off.',
    AB, [['Y', 12]], ([a, b]) => [a || b], { diode: [2, 9], bjt: [0, 0] },
    (add) => { add('diode', A_IN, P(2, 0), {}); add('diode', B_IN, P(2, 0), {}); add('resistor', P(2, 0), P(2, 6), k10); wire(add, P(2, 0), P(12, -2)); }),
  gate('AND gate from diodes',
    'Y is high only when A and B are both on. Use diodes, no transistors.',
    'A 10 kΩ pull-up holds Y high. A diode from Y to each input lets any input that is off drag Y down. The input pull-downs are 1 kΩ, so they win.',
    AB, [['Y', 12]], ([a, b]) => [a && b], { diode: [2, 9], bjt: [0, 0] },
    (add) => { const y = diodeAnd(add, [A_IN, B_IN], 2); wire(add, y, P(12, -2)); }),
  gate('Three-way OR',
    'A third switch, C. Y is high when any of the three is on. Diodes only.',
    'Same as your diode OR, with one more diode.',
    ABC, [['Y', 12]], ([a, b, c]) => [a || b || c], { diode: [3, 9], bjt: [0, 0] },
    (add) => { for (const i of [A_IN, B_IN, C_IN]) add('diode', i, P(2, 0), {}); add('resistor', P(2, 0), P(2, 6), k10); wire(add, P(2, 0), P(12, -2)); }),
  gate('Three-way AND',
    'Y is high only when A, B and C are all on. Diodes only.',
    'Same as your diode AND, with one more diode.',
    ABC, [['Y', 12]], ([a, b, c]) => [a && b && c], { diode: [3, 9], bjt: [0, 0] },
    (add) => { const y = diodeAnd(add, [A_IN, B_IN, C_IN], 2); wire(add, y, P(12, -2)); }),
  gate('NOR gate',
    'Y is high only when both inputs are off. Use transistors.',
    'Two NOT gates that share one pull-up: put the transistors side by side, so either one can pull Y down.',
    AB, [['Y', 12]], ([a, b]) => [!(a || b)], { bjt: [2, 9] },
    (add) => { const y = norGate(add, [A_IN, B_IN], 2); wire(add, y, P(12, -2)); }),
  gate('NAND gate',
    'Y is low only when both inputs are on. Use transistors.',
    'Stack two transistors, one on top of the other, under one pull-up. Y only falls when both are switched on.',
    AB, [['Y', 12]], ([a, b]) => [!(a && b)], { bjt: [2, 9] },
    (add) => { const y = nandGate(add, A_IN, B_IN, 2); wire(add, y, P(12, -2)); }),
  gate('Three-way NOR',
    'Y is high only when A, B and C are all off.',
    'Three transistors side by side under one pull-up. Any one of them can pull Y down.',
    ABC, [['Y', 20]], ([a, b, c]) => [!(a || b || c)], { bjt: [3, 12] },
    (add) => { const y = norGate(add, [A_IN, B_IN, C_IN], 2); wire(add, y, P(20, -2)); }, 22),
  gate('Three-way NAND',
    'Y is low only when A, B and C are all on.',
    'Chain three transistors so current must pass through all of them: each emitter feeds the next collector.',
    ABC, [['Y', 16]], ([a, b, c]) => [!(a && b && c)], { bjt: [3, 12] },
    (add) => { const y = nand3(add, [A_IN, B_IN, C_IN], 2); wire(add, y, P(16, -4)); wire(add, P(16, -4), P(16, -2)); }, 18),
  gate('AND gate from transistors',
    'Y is high only when A and B are both on. This time use transistors only, no diodes.',
    'You already have a NAND. Feed its output into a NOT gate.',
    AB, [['Y', 14]], ([a, b]) => [a && b], { bjt: [3, 9], diode: [0, 0] },
    (add) => { const n = nandGate(add, A_IN, B_IN, 2); const y = notGate(add, n, 8, 0); wire(add, y, P(14, -2)); }, 18),
  gate('OR gate from transistors',
    'Y is high when A or B is on. Transistors only, no diodes.',
    'A NOR followed by a NOT gives OR.',
    AB, [['Y', 20]], ([a, b]) => [a || b], { bjt: [3, 9], diode: [0, 0] },
    (add) => { const o = norGate(add, [A_IN, B_IN], 2); const y = notGate(add, o, 14, 0); wire(add, y, P(20, -2)); }, 22),
  gate('A but not B',
    'Y is high only when A is on and B is off. Think of B as a cancel button.',
    'Flip B with a NOT gate, then AND the result with A using diodes.',
    AB, [['Y', 12]], ([a, b]) => [a && !b], { bjt: [1, 9] },
    (add) => { const nb = notGate(add, B_IN, 2, 0); const y = diodeAnd(add, [A_IN, nb], 8); wire(add, y, P(12, -2)); }),
  gate('XOR gate',
    'Y is high when exactly one input is on, and low when both are off or both are on.',
    'XOR is "A or B" and "not both". Build an OR and a NAND, then join their outputs with a diode AND gate.',
    AB, [['Y', 28]], ([a, b]) => [a !== b], { bjt: [2, 12] },
    (add) => { const y = xorGate(add, A_IN, B_IN, 2); wire(add, y, P(28, -2)); }, 30),
  gate('Same or different',
    'Y is high when A and B match: both off or both on. This is XNOR, the opposite of XOR.',
    'Build your XOR, then put a NOT gate after it.',
    AB, [['Y', 32]], ([a, b]) => [a === b], { bjt: [3, 14] },
    (add) => { const x = xorGate(add, A_IN, B_IN, 2); const y = notGate(add, x, 26, 0); wire(add, y, P(32, -2)); }, 34),
  gate('Majority vote',
    'Three voters, A, B and C. Y is high when at least two of them are on.',
    'Check every pair: A and B, B and C, A and C, each with a diode AND. Then OR the three results with diodes.',
    ABC, [['Y', 14]], ([a, b, c]) => [a + b + c >= 2], {},
    (add) => {
      const ands = [diodeAnd(add, [A_IN, B_IN], 2), diodeAnd(add, [B_IN, C_IN], 4), diodeAnd(add, [A_IN, C_IN], 6)];
      for (const o of ands) add('diode', o, P(10, 0), {});
      wire(add, P(10, 0), P(14, -2));
    }, 16),
  gate('Half adder',
    'Add two one-bit numbers. S is the sum bit (XOR), C is the carry bit (AND). 1 + 1 = binary 10: S low, C high.',
    'Reuse your XOR for S. The carry is the NAND you already built, inverted by one more NOT gate.',
    AB, [['S', 28], ['C', 34]], ([a, b]) => [a !== b, a && b], { bjt: [3, 14] },
    (add) => {
      const o = norGate(add, [A_IN, B_IN], 2); const or = notGate(add, o, 14, 0);
      const n = nandGate(add, A_IN, B_IN, 18);
      diodeAnd(add, [or, n], 24); wire(add, P(24, 0), P(28, -2));
      const c = notGate(add, n, 30, 2); wire(add, c, P(34, -2));
    }, 36),
  gate('Selector',
    'S picks which input reaches Y. S off: Y copies A. S on: Y copies B.',
    'Two diode ANDs: "A and not S", "B and S". Then OR them with diodes. You need one NOT gate for "not S".',
    ['A', 'B', 'S'], [['Y', 18]], ([a, b, s]) => [s ? b : a], {},
    (add) => {
      const ns = notGate(add, C_IN, 2, 0);
      const a1 = diodeAnd(add, [A_IN, ns], 8), a2 = diodeAnd(add, [B_IN, C_IN], 10);
      add('diode', a1, P(14, 0), {}); add('diode', a2, P(14, 0), {}); wire(add, P(14, 0), P(18, -2));
    }, 20),
  gate('Full adder',
    'The real thing: add A + B + carry-in C. S is the sum bit, K is the carry out. 1 + 1 + 1 = binary 11.',
    'S is XOR of all three: an XOR of A and B, then an XOR of that with C. K is your majority vote.',
    ABC, [['S', 62], ['K', 66]], ([a, b, c]) => [(a + b + c) % 2 === 1, a + b + c >= 2], {},
    (add) => {
      const x1 = xorGate(add, A_IN, B_IN, 2); const x2 = xorGate(add, x1, C_IN, 26);
      wire(add, x2, P(62, -2));
      const ands = [diodeAnd(add, [A_IN, B_IN], 50), diodeAnd(add, [B_IN, C_IN], 52), diodeAnd(add, [A_IN, C_IN], 54)];
      for (const o of ands) add('diode', o, P(58, 0), {});
      wire(add, P(58, 0), P(66, -2));
    }, 68),
];

// ---------- Logic chips and the 555 (levels 51–75) ----------
// Same 5 V bench as the logic chapter (switches A, B, C with pull-downs; output meters). Chips sit with pin 1 at
// (cx, 4): pins 1–7 along y = 4, pins 14–8 along y = 0. Their power is pre-wired unless the level is about power.
const CHIP_TOOLS = ['wire', 'resistor', 'led', 'diode', 'capacitor', 'bjt', 'buzzer'];
const CX = [4, 14, 24];
/** Grid point of a chip pin. */
const cp = (type, cx, name) => { const q = BLOCKS[type].pins.find(([n]) => n === name); return P(cx + q[1], 4 + q[2]); };
function placeChip(add, type, cx, name, powered = true) {
  add(type, P(cx, 4), 0, {}, LOCK, name);
  if (!powered) return;
  add('wire', cp(type, cx, 'VCC'), P(cp(type, cx, 'VCC').x, -6), {}, LOCK); add('wire', cp(type, cx, 'GND'), P(cp(type, cx, 'GND').x, 6), {}, LOCK);
  if (type === 'ic555' && powered !== 'noreset') { add('wire', cp(type, cx, 'RESET'), P(cx + 4, 4), {}, LOCK); add('wire', P(cx + 4, 4), P(cx + 4, -6), {}, LOCK); } // RESET tied high
}
const blinkGoal = (name, lo, hi, win = 6) => ({ text: `${name} blinks at ${lo} to ${hi} Hz`, test: (b) => { const s = b.blinkStats(name, win); return s.count >= 2 && s.freq >= lo && s.freq <= hi; } });
const dutyGoal = (name, lo, hi, win = 6) => ({ text: `${name} is on ${Math.round(lo * 100)}–${Math.round(hi * 100)}% of the time`, test: (b) => { const s = b.blinkStats(name, win); return s.count >= 2 && s.duty >= lo && s.duty <= hi; } });

/** A truth-tested chip level on the switch bench. chips: [[type, name, powered?]]; outputs: [[name, x]] meters, or LED fixtures. */
const chipLevel = (title, brief, hint, cfg, truth, solution) => ({
  title, brief, hint, allowed: cfg.allowed || ['wire', 'resistor', 'led'], hold: 0, goals: [],
  logic: { inputs: cfg.inputs, outputs: cfg.outputs.map(([n]) => n), truth, need: {}, direct: true },
  setup: (add) => {
    logicBench(add, cfg.inputs, cfg.outputs.filter(([, x, k]) => !k), cfg.width || 34);
    (cfg.chips || []).forEach(([type, name, powered], i) => placeChip(add, type, CX[i], name, powered === false ? false : powered || true));
    for (const [n, x, k] of cfg.outputs) if (k) placeFixture(add, { kind: k, name: n, x });
  },
  solution,
});
/** A timing level: a script of steps checked by the test button (on a plain 5 V bench). */
const timingLevel = (title, brief, hint, cfg, sequence, solution) => ({
  title, brief, hint, allowed: cfg.allowed || CHIP_TOOLS, hold: 0, goals: [],
  logic: { inputs: cfg.inputs.map((i) => i.name), outputs: [], sequence, need: cfg.need || {}, direct: true },
  setup: (add) => { sensorBench(add, { ...cfg, inputs: [] }); for (const i of cfg.inputs) placeTimingInput(add, i); (cfg.chips || []).forEach(([type, name, powered], i) => placeChip(add, type, CX[i], name, powered === false ? false : powered || true)); for (const f of cfg.fixtures || []) placeFixture(add, f); },
  solution,
});
/** A live-goal level on a plain 5 V bench (used for oscillators: blink rate, duty cycle). */
const oscLevel = (title, brief, hint, cfg, goals, solution) => ({
  title, brief, hint, allowed: cfg.allowed || CHIP_TOOLS, hold: cfg.hold || 4, goals: [...goals, noOverload],
  setup: (add) => { sensorBench(add, { ...cfg, inputs: [] }); (cfg.chips || []).forEach(([type, name, powered], i) => placeChip(add, type, CX[i], name, powered === false ? false : powered || true)); for (const f of cfg.fixtures || []) placeFixture(add, f); },
  solution, act: async (b, step) => { await step(cfg.warm || 6); },
});
function placeTimingInput(add, i) {
  if (i.type === 'button') add('button', P(i.x, -6), P(i.x, -2), {}, LOCK, i.name);
  else if (i.type === 'buttonLow') add('button', P(i.x, 2), P(i.x, 6), {}, LOCK, i.name); // pulls its free leg (x, 2) to ground
  else if (i.type === 'switch') add('switch', P(i.x, -6), P(i.x, -2), { closed: false }, LOCK, i.name);
  else if (i.type === 'pot') add('pot', P(i.x, -2), 0, { R: 10000 }, LOCK, i.name);
  else if (i.type === 'cap') add('capacitor', P(i.x, -2), P(i.x, 6), { C: i.C || 100, Vmax: 16 }, LOCK, i.name);
}

const IN_A = P(-10, -2), IN_B = P(-6, -2), IN_C = P(-2, -2);
/** Hidden-solution wire with a bend off the grid: it can never pass exactly over another part's pin. */
let bendN = 0;
const link = (add, a, b) => { const k = (bendN++ % 7) * 0.11 + 0.23, m = P((a.x + b.x) / 2 + k, (a.y + b.y) / 2 + 0.37 - k / 3); wire(add, a, m); wire(add, m, b); };
const toY = (add, from, x) => link(add, from, P(x, -2));
/** Wire two inputs into one gate of a chip at CX[k] and return that gate's output pin. */
const gateOf = (add, type, k, g, a, b) => { const c = CX[k]; link(add, a, cp(type, c, `${g}A`)); if (b) link(add, b, cp(type, c, `${g}B`)); return cp(type, c, `${g}Y`); };

const CHIPS = [
  { title: 'Power the chip', brief: 'U1 is a 74HC08 logic chip. Give it power: 5 V on VCC (pin 14) and ground on GND (pin 7).', hint: 'Pin 1 is next to the notch. Pins count up along the bottom row, then back along the top: pin 14 sits above pin 1, pin 7 is the bottom-right corner.',
    allowed: ['wire'], hold: 1.5, setup: (add) => { logicBench(add, [], [], 34); placeChip(add, 'ic7408', CX[0], 'U1', false); },
    goals: [{ text: 'U1 has power', test: (b) => !!b.byName('U1')?.powered }, noOverload],
    solution: (add) => { wire(add, cp('ic7408', 4, 'VCC'), P(4, -6)); wire(add, cp('ic7408', 4, 'GND'), P(10, 6)); } },
  chipLevel('An AND chip', 'Use one gate of the 74HC08 (four AND gates in one chip) so Y is A AND B.', 'Gate 1 uses pins 1 (1A), 2 (1B) and 3 (1Y). Wire A and B to the inputs and 1Y to Y.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7408', 'U1']] }, ([a, b]) => [a && b], (add) => toY(add, gateOf(add, 'ic7408', 0, 1, IN_A, IN_B), 30)),
  chipLevel('An OR chip', 'Same pins, different chip: the 74HC32 has four OR gates. Make Y = A OR B.', 'The 74HC32 uses exactly the same pin layout as the 74HC08.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7432', 'U1']] }, ([a, b]) => [a || b], (add) => toY(add, gateOf(add, 'ic7432', 0, 1, IN_A, IN_B), 30)),
  chipLevel('A NOT chip', 'The 74HC04 has six inverters. Make Y the opposite of A.', 'Each inverter has one input and one output: 1A is pin 1, 1Y is pin 2.',
    { inputs: ['A'], outputs: [['Y', 30]], chips: [['ic7404', 'U1']] }, ([a]) => [!a], (add) => toY(add, gateOf(add, 'ic7404', 0, 1, IN_A), 30)),
  chipLevel('A NAND chip', 'The 74HC00 has four NAND gates. Make Y = A NAND B.', 'Same layout as the AND chip: 1A, 1B in, 1Y out.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7400', 'U1']] }, ([a, b]) => [!(a && b)], (add) => toY(add, gateOf(add, 'ic7400', 0, 1, IN_A, IN_B), 30)),
  chipLevel('Read the datasheet', 'The 74HC02 NOR chip has a different pin layout. Make Y = A NOR B.', 'On the 74HC02 the output comes first: pin 1 is 1Y, pins 2 and 3 are 1A and 1B. Always check the pin layout.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7402', 'U1']] }, ([a, b]) => [!(a || b)], (add) => toY(add, gateOf(add, 'ic7402', 0, 1, IN_A, IN_B), 30)),
  chipLevel('An XOR chip', 'The 74HC86 has four XOR gates. Make Y = A XOR B: high when exactly one input is on.', 'Same layout as the AND chip. Compare how much simpler this is than the transistor XOR.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7486', 'U1']] }, ([a, b]) => [a !== b], (add) => toY(add, gateOf(add, 'ic7486', 0, 1, IN_A, IN_B), 30)),
  chipLevel('A chip lights an LED', 'Light L1 when A AND B are both on, straight from the chip\'s output.', 'A chip output can supply about 20 mA. Put a resistor in series with the LED, then the LED\'s other leg to ground.',
    { inputs: AB, outputs: [['L1', 30, 'led']], chips: [['ic7408', 'U1']] }, ([a, b]) => [a && b],
    (add) => { const y = gateOf(add, 'ic7408', 0, 1, IN_A, IN_B); R(add, y, P(30, 0), 330); wire(add, P(30, 4), P(30, 6)); }),
  chipLevel('Three-input AND', 'Make Y high only when A, B and C are all on, using two gates of one 74HC08.', 'AND the first two inputs, then AND that result with the third: (A AND B) AND C.',
    { inputs: ABC, outputs: [['Y', 30]], chips: [['ic7408', 'U1']] }, ([a, b, c]) => [a && b && c],
    (add) => { const ab = gateOf(add, 'ic7408', 0, 1, IN_A, IN_B); toY(add, gateOf(add, 'ic7408', 0, 2, ab, IN_C), 30); }),
  chipLevel('Three-input OR', 'Make Y high when any of A, B or C is on, using one 74HC32.', '(A OR B) OR C: two gates of the chip.',
    { inputs: ABC, outputs: [['Y', 30]], chips: [['ic7432', 'U1']] }, ([a, b, c]) => [a || b || c],
    (add) => { const ab = gateOf(add, 'ic7432', 0, 1, IN_A, IN_B); toY(add, gateOf(add, 'ic7432', 0, 2, ab, IN_C), 30); }),
  chipLevel('NAND as NOT', 'You only have a 74HC00. Make Y the opposite of A.', 'Tie both inputs of one NAND gate together. "A NAND A" is "NOT A".',
    { inputs: ['A'], outputs: [['Y', 30]], chips: [['ic7400', 'U1']], allowed: ['wire'] }, ([a]) => [!a],
    (add) => { const y = gateOf(add, 'ic7400', 0, 1, IN_A, IN_A); toY(add, y, 30); }),
  chipLevel('AND from NANDs', 'Make Y = A AND B with only the 74HC00.', 'A NAND, then a second NAND wired as NOT.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7400', 'U1']], allowed: ['wire'] }, ([a, b]) => [a && b],
    (add) => { const n = gateOf(add, 'ic7400', 0, 1, IN_A, IN_B); toY(add, gateOf(add, 'ic7400', 0, 2, n, n), 30); }),
  chipLevel('OR from NANDs', 'Make Y = A OR B with only the 74HC00.', 'Invert each input with a NAND-as-NOT, then NAND the two results. (NOT A) NAND (NOT B) is A OR B.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7400', 'U1']], allowed: ['wire'] }, ([a, b]) => [a || b],
    (add) => { const na = gateOf(add, 'ic7400', 0, 1, IN_A, IN_A), nb = gateOf(add, 'ic7400', 0, 2, IN_B, IN_B); toY(add, gateOf(add, 'ic7400', 0, 3, na, nb), 30); }),
  chipLevel('NOR from NANDs', 'Make Y = A NOR B with only the 74HC00.', 'Build OR from three NANDs, then use the fourth gate as NOT.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7400', 'U1']], allowed: ['wire'] }, ([a, b]) => [!(a || b)],
    (add) => { const na = gateOf(add, 'ic7400', 0, 1, IN_A, IN_A), nb = gateOf(add, 'ic7400', 0, 2, IN_B, IN_B), o = gateOf(add, 'ic7400', 0, 3, na, nb); toY(add, gateOf(add, 'ic7400', 0, 4, o, o), 30); }),
  chipLevel('XOR from NANDs', 'Make Y = A XOR B with only the four NAND gates of one 74HC00.', 'The classic: N1 = A NAND B. Then N2 = A NAND N1, N3 = B NAND N1, and Y = N2 NAND N3.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7400', 'U1']], allowed: ['wire'] }, ([a, b]) => [a !== b],
    (add) => { const n1 = gateOf(add, 'ic7400', 0, 1, IN_A, IN_B), n2 = gateOf(add, 'ic7400', 0, 2, IN_A, n1), n3 = gateOf(add, 'ic7400', 0, 3, IN_B, n1); toY(add, gateOf(add, 'ic7400', 0, 4, n2, n3), 30); }),
  chipLevel('Half adder on chips', 'S = A XOR B (74HC86), C = A AND B (74HC08). 1 + 1 = binary 10.', 'One gate from each chip, both fed from A and B.',
    { inputs: AB, outputs: [['S', 30], ['C', 33]], chips: [['ic7486', 'U1'], ['ic7408', 'U2']] }, ([a, b]) => [a !== b, a && b],
    (add) => { toY(add, gateOf(add, 'ic7486', 0, 1, IN_A, IN_B), 30); toY(add, gateOf(add, 'ic7408', 1, 1, IN_A, IN_B), 33); }),
  chipLevel('Full adder on chips', 'Add A + B + carry-in C. S = A XOR B XOR C; K (carry out) = (A AND B) OR (C AND (A XOR B)).', 'Two XORs make the sum. Two ANDs and one OR make the carry.',
    { inputs: ABC, outputs: [['S', 32], ['K', 34]], chips: [['ic7486', 'U1'], ['ic7408', 'U2'], ['ic7432', 'U3']], width: 36 }, ([a, b, c]) => [(a + b + c) % 2 === 1, a + b + c >= 2],
    (add) => {
      const x1 = gateOf(add, 'ic7486', 0, 1, IN_A, IN_B); toY(add, gateOf(add, 'ic7486', 0, 2, x1, IN_C), 32);
      const a1 = gateOf(add, 'ic7408', 1, 1, IN_A, IN_B), a2 = gateOf(add, 'ic7408', 1, 2, IN_C, x1);
      toY(add, gateOf(add, 'ic7432', 2, 1, a1, a2), 34);
    }),
  chipLevel('Majority on chips', 'Y is high when at least two of A, B and C are on.', '(A AND B) OR (B AND C) OR (A AND C): three ANDs, two ORs.',
    { inputs: ABC, outputs: [['Y', 30]], chips: [['ic7408', 'U1'], ['ic7432', 'U2']] }, ([a, b, c]) => [a + b + c >= 2],
    (add) => {
      const p1 = gateOf(add, 'ic7408', 0, 1, IN_A, IN_B), p2 = gateOf(add, 'ic7408', 0, 2, IN_B, IN_C), p3 = gateOf(add, 'ic7408', 0, 3, IN_A, IN_C);
      toY(add, gateOf(add, 'ic7432', 1, 2, gateOf(add, 'ic7432', 1, 1, p1, p2), p3), 30);
    }),
  chipLevel('Selector on chips', 'C picks the input: C off, Y copies A; C on, Y copies B.', '(A AND NOT C) OR (B AND C): one inverter, two ANDs, one OR.',
    { inputs: ABC, outputs: [['Y', 34]], chips: [['ic7404', 'U1'], ['ic7408', 'U2'], ['ic7432', 'U3']], width: 36 }, ([a, b, c]) => [c ? b : a],
    (add) => {
      const nc = gateOf(add, 'ic7404', 0, 1, IN_C);
      const p1 = gateOf(add, 'ic7408', 1, 1, IN_A, nc), p2 = gateOf(add, 'ic7408', 1, 2, IN_B, IN_C);
      toY(add, gateOf(add, 'ic7432', 2, 1, p1, p2), 34);
    }),
  chipLevel('Equal?', 'Y is high when A and B match (both off or both on).', 'That is XNOR: an XOR followed by a NOT.',
    { inputs: AB, outputs: [['Y', 30]], chips: [['ic7486', 'U1'], ['ic7404', 'U2']] }, ([a, b]) => [a === b],
    (add) => toY(add, gateOf(add, 'ic7404', 1, 1, gateOf(add, 'ic7486', 0, 1, IN_A, IN_B)), 30)),
  { title: 'Meet the 555', brief: 'U1 is a 555 timer chip. Power it (pin 8 VCC to 5 V, pin 1 GND to ground) and tie RESET (pin 4) to 5 V.', hint: 'On the 555, pin 8 is above pin 1. RESET LOW stops the chip, so it must be held HIGH.',
    allowed: ['wire'], hold: 1.5, setup: (add) => { logicBench(add, [], [], 34); placeChip(add, 'ic555', CX[0], 'U1', false); },
    goals: [{ text: 'U1 has power', test: (b) => !!b.byName('U1')?.powered }, { text: 'RESET is held HIGH', test: (b) => { const e = b.byName('U1'); return !!e?.n && b.voltageAt('U1', 3) - b.voltageAt('U1', 0) > 4; } }, noOverload],
    solution: (add) => { wire(add, cp('ic555', 4, 'VCC'), P(4, -6)); wire(add, cp('ic555', 4, 'GND'), P(4, 6)); wire(add, cp('ic555', 4, 'RESET'), P(8, 4)); wire(add, P(8, 4), P(8, -6)); } },
  chipLevel('The 555 as a switch', 'Use the 555 as an inverter: Y high when A is off, low when A is on.', 'Join TRIG (pin 2) and THR (pin 6) and feed them from A. Above 2/3 of the supply the output goes LOW; below 1/3 it goes HIGH. OUT is pin 3.',
    { inputs: ['A'], outputs: [['Y', 30]], chips: [['ic555', 'U1']] }, ([a]) => [!a],
    (add) => { wire(add, IN_A, cp('ic555', 4, 'TRIG')); wire(add, cp('ic555', 4, 'TRIG'), cp('ic555', 4, 'THR')); toY(add, cp('ic555', 4, 'OUT'), 30); }),
  timingLevel('One-shot timer', 'Press PB1 briefly: L1 must light for about 2 seconds, then go out on its own.',
    'This is a monostable. Pull TRIG up to 5 V with 10 kΩ and wire it to the free leg of PB1, so a press pulls it to ground. Join THR and DIS, with 22 kΩ to 5 V and 100 µF to ground (about 1.1 × R × C = 2.4 s). LED with a resistor on OUT.',
    { inputs: [{ type: 'buttonLow', name: 'PB1', x: -10 }], chips: [['ic555', 'U1']], fixtures: [{ kind: 'led', name: 'L1', x: 20 }] },
    [{ label: 'Before the press', wait: 1, expect: [{ name: 'L1', on: false }] }, { set: { PB1: true }, wait: 0.2 }, { set: { PB1: false }, wait: 0.8, label: '1 s after the press', expect: [{ name: 'L1', on: true }] }, { wait: 3, label: '4 s after the press', expect: [{ name: 'L1', on: false }] }],
    (add) => oneShot(add, 22000)),
  timingLevel('Longer pulse', 'Same one-shot, but L1 must stay lit at 3 s and be out by 7 s.',
    'The pulse lasts about 1.1 × R × C. Make R bigger (47 kΩ with 100 µF gives about 5 s).',
    { inputs: [{ type: 'buttonLow', name: 'PB1', x: -10 }], chips: [['ic555', 'U1']], fixtures: [{ kind: 'led', name: 'L1', x: 20 }] },
    [{ label: 'Before the press', wait: 1, expect: [{ name: 'L1', on: false }] }, { set: { PB1: true }, wait: 0.2 }, { set: { PB1: false }, wait: 3, label: '3 s after the press', expect: [{ name: 'L1', on: true }] }, { wait: 4, label: '7 s after the press', expect: [{ name: 'L1', on: false }] }],
    (add) => oneShot(add, 47000)),
  timingLevel('Stop it early', 'One-shot again, plus a stop button: PB2 must end the pulse straight away.',
    'Instead of tying RESET to 5 V, pull it up with 10 kΩ and let PB2 pull it to ground. RESET LOW forces the output LOW.',
    { inputs: [{ type: 'buttonLow', name: 'PB1', x: -10 }, { type: 'buttonLow', name: 'PB2', x: -6 }], chips: [['ic555', 'U1', false]], fixtures: [{ kind: 'led', name: 'L1', x: 20 }] },
    [{ set: { PB1: true }, wait: 0.2 }, { set: { PB1: false }, wait: 0.8, label: '1 s after start', expect: [{ name: 'L1', on: true }] }, { set: { PB2: true }, wait: 0.3 }, { set: { PB2: false }, wait: 0.5, label: 'After pressing stop', expect: [{ name: 'L1', on: false }] }],
    (add) => { wire(add, cp('ic555', 4, 'VCC'), P(4, -6)); wire(add, cp('ic555', 4, 'GND'), P(4, 6)); oneShot(add, 47000);
      R(add, cp('ic555', 4, 'RESET'), P(8, -6), 10000); wire(add, P(-6, 2), cp('ic555', 4, 'RESET')); }),
];
/**
 * Monostable 555 at CX[0]. TRIG is pulled up by 10 kΩ and pulled to ground by PB1 (its free leg at (−10, 2)).
 * DIS and THR are joined and timed by R from 5 V and 100 µF to ground; OUT lights L1 (at x = 20) through 330 Ω.
 */
function oneShot(add, ohms) {
  R(add, cp('ic555', 4, 'TRIG'), P(3, -6), 10000); wire(add, cp('ic555', 4, 'TRIG'), P(-10, 2));
  wire(add, cp('ic555', 4, 'DIS'), cp('ic555', 4, 'THR')); R(add, P(6, -6), cp('ic555', 4, 'THR'), ohms);
  add('capacitor', cp('ic555', 4, 'THR'), P(9, 6), { C: 100, Vmax: 16 });
  R(add, cp('ic555', 4, 'OUT'), P(20, 0), 330); wire(add, P(20, 4), P(20, 6));
}

// ---------- Astable multivibrators (levels 76–100) ----------
// First how a capacitor times things, then the classic two-transistor astable, then the 555 astable.
const SW1 = { type: 'switch', name: 'S1', x: -10 };
const capIn = (name, x, C) => ({ type: 'cap', name, x, C });
const fx = (name, x, kind = 'led', color) => ({ kind, name, x, color });

/** Two-transistor astable. Q1 base (0,0), Q2 base (8,0); timing caps cross from each collector to the other base. */
function astable(add, { ca = 10, cb = 10, rb = 47000, rc = 470, l2 = 'led' } = {}) {
  npn(add, P(0, 0)); npn(add, P(8, 0)); wire(add, P(2, 2), P(2, 6)); wire(add, P(10, 2), P(10, 6));
  R(add, P(0, -6), P(0, 0), rb); R(add, P(8, -6), P(8, 0), rb);
  add('capacitor', P(2, -2), P(8, 0), { C: ca, Vmax: 16 }); add('capacitor', P(10, -2), P(0, 0), { C: cb, Vmax: 16 });
  R(add, P(16, -6), P(16, 0), rc); wire(add, P(16, 4), P(2, -2)); // L1 on Q1's collector
  if (l2 === 'led') { R(add, P(20, -6), P(20, 0), rc); wire(add, P(20, 4), P(10, -2)); } // L2 on Q2's collector
  else if (l2 === 'buzzer') { wire(add, P(20, -6), P(20, 0)); wire(add, P(20, 4), P(10, -2)); }
  else R(add, P(10, -2), P(11, -6), rc * 2); // a plain load in place of L2
}
/** 555 astable at CX[0]: R1 from 5 V to DIS, R2 from DIS to THR (THR joined to TRIG), C from TRIG to ground. */
function a555(add, { r1 = 1000, r2 = 10000, c = 100, diode = false, out = 'L1', x = 16 } = {}) {
  R(add, P(5, -6), cp('ic555', 4, 'DIS'), r1); R(add, cp('ic555', 4, 'DIS'), cp('ic555', 4, 'THR'), r2);
  if (diode) add('diode', cp('ic555', 4, 'DIS'), cp('ic555', 4, 'THR'), {}); // charging skips R2: short on-time
  wire(add, cp('ic555', 4, 'THR'), cp('ic555', 4, 'TRIG')); add('capacitor', cp('ic555', 4, 'TRIG'), P(5, 6), { C: c, Vmax: 16 });
  if (out === 'L1') { R(add, cp('ic555', 4, 'OUT'), P(x, 0), 330); wire(add, P(x, 4), P(x, 6)); }
  else if (out === 'BZ') { wire(add, cp('ic555', 4, 'OUT'), P(x, 0)); wire(add, P(x, 4), P(x, 6)); }
}
const TWO_LEDS = [fx('L1', 16), fx('L2', 20, 'led', 'green')];
const CHIP555 = [['ic555', 'U1']];

const ASTABLE = [
  timingLevel('Charging up', 'Capacitors charge gradually. With S1 closed, C1 must reach about 63% of 5 V (2.8 to 3.5 V) after 1 second.',
    'Put a resistor between S1 and C1. After R × C seconds (one "time constant") a capacitor reaches 63%. C1 is 100 µF, so R × 100 µF = 1 s gives R.',
    { inputs: [SW1, capIn('C1', 6, 100)], allowed: ['wire', 'resistor'] },
    [{ label: 'Switch open', wait: 0.5, expect: [{ name: 'C1', min: 0, max: 0.3 }] }, { set: { S1: true }, wait: 1, label: '1 s after closing', expect: [{ name: 'C1', min: 2.8, max: 3.5 }] }],
    (add) => R(add, P(-10, -2), P(6, -2), 10000)),
  timingLevel('Twice as fast', 'Same idea: C1 must reach 2.8 to 3.5 V just 0.5 s after S1 closes.',
    'Halve the time constant: about half the resistance.',
    { inputs: [SW1, capIn('C1', 6, 100)], allowed: ['wire', 'resistor'] },
    [{ label: 'Switch open', wait: 0.5, expect: [{ name: 'C1', min: 0, max: 0.3 }] }, { set: { S1: true }, wait: 0.5, label: '0.5 s after closing', expect: [{ name: 'C1', min: 2.8, max: 3.5 }] }],
    (add) => R(add, P(-10, -2), P(6, -2), 4700)),
  timingLevel('It remembers', 'Charge C1, then open S1. C1 must still hold more than 4 V two seconds later.',
    'Charge it through a small resistor. With nothing else connected, the charge has nowhere to go.',
    { inputs: [SW1, capIn('C1', 6, 100)], allowed: ['wire', 'resistor'] },
    [{ set: { S1: true }, wait: 3, label: 'Charged for 3 s', expect: [{ name: 'C1', min: 4.5, max: 5.1 }] }, { set: { S1: false }, wait: 2, label: 'Open for 2 s', expect: [{ name: 'C1', min: 4, max: 5.1 }] }],
    (add) => R(add, P(-10, -2), P(6, -2), 1000)),
  timingLevel('Delay on', 'Close S1 and L1 must come on by itself a moment later: off straight away, on 4 s later.',
    'S1 charges a capacitor through a resistor; the capacitor feeds a transistor\'s base through another resistor. The transistor waits until the capacitor is charged enough.',
    { inputs: [SW1], fixtures: [fx('L1', 16)], need: { bjt: [1, 9], capacitor: [1, 9] } },
    [{ label: 'Before closing', wait: 0.5, expect: [{ name: 'L1', on: false }] }, { set: { S1: true }, wait: 0.05, label: 'Just closed', expect: [{ name: 'L1', on: false }] }, { wait: 4, label: '4 s after closing', expect: [{ name: 'L1', on: true }] }],
    (add) => { R(add, P(-10, -2), P(-2, -2), 10000); add('capacitor', P(-2, -2), P(-2, 6), { C: 220, Vmax: 16 }); R(add, P(-2, -2), P(2, 0), 10000); npn(add, P(2, 0)); wire(add, P(4, 2), P(4, 6)); R(add, P(16, -6), P(16, 0), 220); wire(add, P(16, 4), P(4, -2)); }),
  timingLevel('Delay off', 'Press and release PB1: L1 must still be on 1 s later, and off again within 15 s.',
    'Like level 29: the press charges a capacitor, which keeps the transistor on. Add 10 kΩ from base to ground so it switches off cleanly as the charge runs out.',
    { inputs: [{ type: 'button', name: 'PB1', x: -10 }], fixtures: [fx('L1', 16)], need: { bjt: [1, 9], capacitor: [1, 9] } },
    [{ set: { PB1: true }, wait: 0.5 }, { set: { PB1: false }, wait: 1, label: '1 s after release', expect: [{ name: 'L1', on: true }] }, { wait: 14, label: '15 s after release', expect: [{ name: 'L1', on: false }] }],
    (add) => { R(add, P(-10, -2), P(-6, 0), 100); add('capacitor', P(-6, 0), P(-6, 6), { C: 470, Vmax: 16 }); R(add, P(-6, 0), P(2, 0), 10000); R(add, P(2, 0), P(1, 6), 10000); npn(add, P(2, 0)); wire(add, P(4, 2), P(4, 6)); R(add, P(16, -6), P(16, 0), 220); wire(add, P(16, 4), P(4, -2)); }),
  oscLevel('The flasher', 'Build an astable multivibrator: two transistors that switch each other on and off forever. L1 and L2 must both blink.',
    'Each transistor\'s collector feeds the OTHER transistor\'s base through a capacitor (+ toward the collector). Each base gets 47 kΩ from 5 V, each collector an LED and 470 Ω from 5 V. Use 10 µF capacitors.',
    { fixtures: TWO_LEDS, width: 24 }, [blinkGoal('L1', 0.5, 5), blinkGoal('L2', 0.5, 5)], (add) => astable(add)),
  oscLevel('Taking turns', 'In an astable the two sides take turns. Make L1 and L2 each spend 30 to 70% of the time on.',
    'With equal capacitors and resistors, each side is on about half the time.',
    { fixtures: TWO_LEDS, width: 24 }, [dutyGoal('L1', 0.3, 0.7), dutyGoal('L2', 0.3, 0.7)], (add) => astable(add)),
  oscLevel('Slow it down', 'Make the flasher blink slowly: 0.3 to 1 times a second.',
    'The timing comes from the base resistors and the capacitors (about 0.7 × R × C per half). Bigger capacitors mean slower: try 33 µF.',
    { fixtures: TWO_LEDS, width: 24, warm: 8 }, [blinkGoal('L1', 0.3, 1, 8), blinkGoal('L2', 0.3, 1, 8)], (add) => astable(add, { ca: 33, cb: 33 })),
  oscLevel('Speed it up', 'Now fast: 3 to 8 blinks a second.',
    'Smaller capacitors mean a faster flash.',
    { fixtures: TWO_LEDS, width: 24 }, [blinkGoal('L1', 3, 8), blinkGoal('L2', 3, 8)], (add) => astable(add, { ca: 4.7, cb: 4.7 })),
  oscLevel('Long and short', 'Make L1 stay on much longer than L2: L1 on 65 to 90% of the time.',
    'Each half of the cycle is set by one capacitor. Make them different. The capacitor on Q1\'s collector sets how long Q2 stays off, which is how long L1… think it through, or try both ways.',
    { fixtures: TWO_LEDS, width: 24 }, [blinkGoal('L1', 0.3, 5), dutyGoal('L1', 0.65, 0.9)], (add) => astable(add, { ca: 22, cb: 4.7 })),
  oscLevel('Astable beeper', 'Swap L2 for a buzzer: BZ must beep 0.5 to 5 times a second.',
    'The buzzer goes where L2 was, + leg toward 5 V, − leg to Q2\'s collector. No resistor needed: the buzzer limits its own current.',
    { fixtures: [fx('L1', 16), fx('BZ', 20, 'buzzer')], width: 24 }, [blinkGoal('BZ', 0.5, 5)], (add) => astable(add, { l2: 'buzzer' })),
  oscLevel('One light only', 'A flasher with just one LED: L1 blinks 0.5 to 5 times a second.',
    'The other collector still needs a load so its transistor can switch: a plain resistor (about 1 kΩ) will do.',
    { fixtures: [fx('L1', 16)], width: 24 }, [blinkGoal('L1', 0.5, 5)], (add) => astable(add, { l2: 'none' })),
  oscLevel('Flasher on 9 V', 'Run the two-LED flasher from 9 V. Both blink, and nothing runs above its rating.',
    'More voltage means more LED current: raise the collector resistors (try 1 kΩ). Keep the capacitors\' + legs toward the collectors.',
    { V: 9, fixtures: TWO_LEDS, width: 24 }, [blinkGoal('L1', 0.3, 5), blinkGoal('L2', 0.3, 5)], (add) => astable(add, { rc: 1000 })),
  oscLevel('The 555 flasher', 'Now the easy way: a 555 astable. L1 must blink 0.5 to 2 times a second.',
    'R1 from 5 V to DIS (pin 7), R2 from DIS to THR (pin 6), THR joined to TRIG (pin 2), a capacitor from TRIG to ground. OUT (pin 3) drives the LED. Try 1 kΩ, 10 kΩ and 100 µF.',
    { chips: CHIP555, fixtures: [fx('L1', 16)], width: 24 }, [blinkGoal('L1', 0.5, 2)], (add) => a555(add)),
  oscLevel('Exactly once a second', 'Tune the 555 to blink at 0.8 to 1.2 Hz.',
    'f ≈ 1.44 ÷ ((R1 + 2 × R2) × C). With R1 = 1 kΩ and C = 100 µF, solve for R2.',
    { chips: CHIP555, fixtures: [fx('L1', 16)], width: 24 }, [blinkGoal('L1', 0.8, 1.2)], (add) => a555(add, { r2: 6800 })),
  oscLevel('Twice a second', 'Tune it to 1.6 to 2.4 Hz.',
    'Same formula, smaller R2 (or a smaller capacitor).',
    { chips: CHIP555, fixtures: [fx('L1', 16)], width: 24 }, [blinkGoal('L1', 1.6, 2.4)], (add) => a555(add, { r2: 3300 })),
  oscLevel('Very slow', 'A slow beacon: 0.1 to 0.3 blinks a second.',
    'Raise both resistors (try 10 kΩ and 33 kΩ with 100 µF).',
    { chips: CHIP555, fixtures: [fx('L1', 16)], width: 24, hold: 6, warm: 16 }, [blinkGoal('L1', 0.1, 0.3, 14)], (add) => a555(add, { r1: 10000, r2: 33000 })),
  oscLevel('Even blink', 'Make the 555 output spend 45 to 60% of the time on (its duty cycle).',
    'Duty ≈ (R1 + R2) ÷ (R1 + 2 × R2). Keep R1 small compared with R2.',
    { chips: CHIP555, fixtures: [fx('L1', 16)], width: 24 }, [blinkGoal('L1', 0.3, 3), dutyGoal('L1', 0.45, 0.6)], (add) => a555(add)),
  oscLevel('Long flash', 'Make L1 on 75 to 95% of the time.',
    'Make R1 much bigger than R2: the capacitor charges slowly (on) and discharges fast (off).',
    { chips: CHIP555, fixtures: [fx('L1', 16)], width: 24, warm: 10 }, [blinkGoal('L1', 0.1, 3, 10), dutyGoal('L1', 0.75, 0.95, 10)], (add) => a555(add, { r1: 33000, r2: 4700 })),
  oscLevel('Short flash', 'Now the opposite: L1 on only 10 to 40% of the time. A plain 555 astable can\'t go below 50%.',
    'Add a diode across R2 (anode at DIS, pin 7). Charging then skips R2, so the on-time depends on R1 alone.',
    { chips: CHIP555, fixtures: [fx('L1', 16)], width: 24 }, [blinkGoal('L1', 0.3, 3), dutyGoal('L1', 0.1, 0.4)], (add) => a555(add, { r1: 2200, diode: true })),
  oscLevel('Two lights, one output', 'Make L1 and L2 blink in turn from the 555\'s single OUT pin.',
    'OUT drives L1 to ground when HIGH, and sinks current from 5 V through L2 when LOW. One LED is fed from OUT, the other feeds into it.',
    { chips: CHIP555, fixtures: TWO_LEDS, width: 24 }, [blinkGoal('L1', 0.3, 3), blinkGoal('L2', 0.3, 3)],
    (add) => { a555(add); R(add, P(20, -6), P(20, 0), 330); link(add, P(20, 4), cp('ic555', 4, 'OUT')); }),
  oscLevel('555 beeper', 'A 555 makes BZ beep 0.5 to 3 times a second.',
    'Wire the buzzer\'s + leg to OUT and its − leg to ground.',
    { chips: CHIP555, fixtures: [fx('BZ', 16, 'buzzer')], width: 24 }, [blinkGoal('BZ', 0.5, 3)], (add) => a555(add, { out: 'BZ' })),
  timingLevel('On/off switch', 'Use S1 to start and stop the 555 flasher through its RESET pin.',
    'RESET (pin 4) LOW stops the chip. Wire it to S1, and add 10 kΩ from RESET to ground so it is LOW while S1 is open.',
    { inputs: [SW1], chips: [['ic555', 'U1', 'noreset']], fixtures: [fx('L1', 16)] },
    [{ label: 'S1 open', wait: 3, expect: [{ name: 'L1', freqMin: 0, freqMax: 0, win: 3 }] }, { set: { S1: true }, wait: 5, label: 'S1 closed', expect: [{ name: 'L1', freqMin: 0.3, freqMax: 3, win: 4 }] }],
    (add) => { a555(add); wire(add, P(-10, -2), P(-10, 0)); wire(add, P(-10, 0), cp('ic555', 4, 'RESET')); R(add, cp('ic555', 4, 'RESET'), P(8, 6), 10000); }),
  timingLevel('Speed knob', 'Put the knob in charge of the flash rate: fast (3 to 7 Hz) with S1\'s knob up, slow (0.4 to 1 Hz) down.',
    'Use the potentiometer as a variable resistor in place of R2, with a 1 kΩ in series so it never reaches zero.',
    { inputs: [{ type: 'pot', name: 'RV1', x: -12 }], chips: CHIP555, fixtures: [fx('L1', 16)] },
    [{ set: { RV1: true }, wait: 4, label: 'Knob up', expect: [{ name: 'L1', freqMin: 3, freqMax: 7, win: 3 }] }, { set: { RV1: false }, wait: 8, label: 'Knob down', expect: [{ name: 'L1', freqMin: 0.4, freqMax: 1, win: 6 }] }],
    (add) => { R(add, P(5, -6), cp('ic555', 4, 'DIS'), 1000); wire(add, cp('ic555', 4, 'DIS'), P(-12, -2)); R(add, P(-10, -2), cp('ic555', 4, 'THR'), 1000);
      wire(add, cp('ic555', 4, 'THR'), cp('ic555', 4, 'TRIG')); add('capacitor', cp('ic555', 4, 'TRIG'), P(5, 6), { C: 100, Vmax: 16 }); R(add, cp('ic555', 4, 'OUT'), P(16, 0), 330); wire(add, P(16, 4), P(16, 6)); }),
  oscLevel('Police lights', 'A fast two-colour flasher: L1 and L2 alternate 3 to 8 times a second.',
    'Two lights from one OUT pin, as before, with a faster timing (try 1 kΩ, 2.2 kΩ and 47 µF).',
    { chips: CHIP555, fixtures: [fx('L1', 16, 'led', 'red'), fx('L2', 20, 'led', 'blue')], width: 24 }, [blinkGoal('L1', 3, 8), blinkGoal('L2', 3, 8)],
    (add) => { a555(add, { r2: 2200, c: 47 }); R(add, P(20, -6), P(20, 0), 220); link(add, P(20, 4), cp('ic555', 4, 'OUT')); }),
];

// ---------- Sensor chapters (levels 101–150) ----------
// Every sensor level gets a 5 V bench like the logic chapter: supply on the left, + rail along the top (y = −6),
// − rail along the bottom (y = 6). Sensor modules sit with their pins at y = −2; usually their power is already
// wired and each signal pin has a short stub down to y = 1, which is where the player connects. Output parts
// (LEDs, buzzers, an RGB LED, a meter) are mission parts with free legs, so the player decides how to drive them.
const SENSOR_TOOLS = ['wire', 'resistor', 'diode', 'bjt', 'led', 'buzzer', 'capacitor'];
const SIGNAL_PINS = ['OUT', 'SIG', 'DO', 'AO', 'AOUT', 'ECHO'];
const SX = [-12, -7, -2]; // where the first, second and third sensors sit

/** Point where the player picks up a sensor's signal: the end of its stub (or the middle point of a bare sensor). */
function sig(type, x, pinName) {
  if (type === 'photo' || type === 'ntc' || type === 'switch') return P(x, -2);
  const pins = BLOCKS[type].pins, pn = pinName || pins.find(([n]) => SIGNAL_PINS.includes(n))[0];
  return P(x + pins.find(([n]) => n === pn)[1], 1);
}
function placeInput(add, i) {
  const { type, name, x } = i;
  if (type === 'photo' || type === 'ntc') { // bare sensor locked on one side of the middle point (x, −2)
    if (i.at === 'top') add(type, P(x, -6), P(x, -2), {}, LOCK, name); else add(type, P(x, -2), P(x, 6), {}, LOCK, name);
    return;
  }
  if (type === 'switch') { add('switch', P(x, -6), P(x, -2), { closed: false }, LOCK, name); return; }
  add(type, P(x, -2), 0, {}, LOCK, name);
  const pins = BLOCKS[type].pins;
  if (i.powered !== false && BLOCKS[type].module) {
    const at = (n) => x + pins.find(([q]) => q === n)[1];
    add('wire', P(at('VCC'), -2), P(at('VCC'), -6), {}, LOCK); add('wire', P(at('GND'), -2), P(at('GND'), 6), {}, LOCK);
  }
  if (i.stubs !== false) for (const [n, dx] of pins) if (SIGNAL_PINS.includes(n)) add('wire', P(x + dx, -2), P(x + dx, 1), {}, LOCK);
  if (type === 'sonar' && i.trig) add('wire', P(x + 1, -2), P(x + 1, -6), {}, LOCK); // TRIG held high: ranging all the time
}
function placeFixture(add, f) {
  if (f.kind === 'led') add('led', P(f.x, 0), P(f.x, 4), { color: f.color || 'red', Imax: 0.03 }, LOCK, f.name);
  else if (f.kind === 'buzzer') add('buzzer', P(f.x, 0), P(f.x, 4), {}, LOCK, f.name);
  else if (f.kind === 'meter') add('resistor', P(f.x, -2), P(f.x, 6), { R: 100000, P: 0.25 }, LOCK, f.name);
  else if (f.kind === 'rgb') add('rgb', P(f.x, 2), 0, {}, LOCK, f.name);
}
function sensorBench(add, cfg) {
  const w = cfg.width || 24;
  add('dc', P(-14, -6), P(-14, 6), { V: cfg.V || 5 }, LOCK);
  add('wire', P(-14, -6), P(w, -6), {}, LOCK); add('wire', P(-14, 6), P(w, 6), {}, LOCK);
  for (const i of cfg.inputs || []) placeInput(add, i);
  for (const f of cfg.fixtures || []) placeFixture(add, f);
}
const IN = (type, k, extra = {}) => ({ type, name: `S${k + 1}`, x: SX[k], ...extra });
const LED = (name, x, color) => ({ kind: 'led', name, x, color });

/** A truth-tested sensor level: each sensor is set both ways and every output must follow the truth table. */
const sensorLevel = (title, brief, hint, cfg, truth, solution) => ({
  title, brief, hint, allowed: cfg.allowed || SENSOR_TOOLS, hold: 0, goals: [],
  logic: { inputs: cfg.inputs.map((i) => i.name), outputs: cfg.outputs, truth, need: cfg.need || {}, direct: true, words: cfg.inputs.map((i) => INPUT_WORDS[i.type]) },
  setup: (add) => sensorBench(add, cfg),
  solution,
});
/** A goal level on the sensor bench (goals checked live, like the early chapters). */
const sensorGoal = (title, brief, hint, cfg, goals, hold, solution) => ({ title, brief, hint, allowed: cfg.allowed || SENSOR_TOOLS, hold, goals, setup: (add) => sensorBench(add, cfg), solution });

// Solution pieces. An LED fixture at x has its anode at (x, 0) and cathode at (x, 4).
const ledFrom = (add, from, x, ohms = 220) => { R(add, from, P(x, 0), ohms); wire(add, P(x, 4), P(x, 6)); };            // sourced from a signal
const ledSink = (add, x, to, ohms = 220) => { R(add, P(x, -6), P(x, 0), ohms); wire(add, P(x, 4), to); };              // + rail → LED → a sinking point
/** NPN switch: base resistor from `input` to (bx, 0); emitter (bx+2, 2) to the − rail. Returns the collector point (bx+2, −2). */
const npnSwitch = (add, input, bx, ohms = 10000) => { R(add, input, P(bx, 0), ohms); npn(add, P(bx, 0)); wire(add, P(bx + 2, 2), P(bx + 2, 6)); return P(bx + 2, -2); };
/** NOT stage with a 1 kΩ pull-up: its collector is high (and can light an LED) when the input is low. */
const notPull = (add, input, bx, pull = 1000) => { R(add, P(bx + 2, -6), P(bx + 2, -2), pull); return npnSwitch(add, input, bx); };
const bzFrom = (add, from, x) => { wire(add, from, P(x, 0)); wire(add, P(x, 4), P(x, 6)); };

const SENSOR_BASICS = [
  sensorGoal('Wake the sensor',
    'A sensor module needs power before it can sense anything. Connect the PIR motion sensor to the 5 V supply.',
    'VCC goes to the + rail along the top, GND to the − rail along the bottom. The red light on the module shows it has power.',
    { inputs: [IN('pir', 0, { powered: false })], allowed: ['wire'] },
    [{ text: 'S1 has power', test: (b) => !!b.byName('S1')?.powered }, noOverload], 1.5,
    (add) => { wire(add, P(-12, -2), P(-12, -6)); wire(add, P(-10, -2), P(-10, 6)); }),
  sensorLevel('Motion light',
    'Light LED L1 whenever the PIR sees motion. The sensor already has power.',
    'The PIR\'s OUT pin goes to 5 V when it sees motion. Run it through a resistor into the LED, and the LED\'s other leg to the − rail.',
    { inputs: [IN('pir', 0)], fixtures: [LED('L1', 12, 'yellow')], outputs: ['L1'] }, ([a]) => [a],
    (add) => { ledFrom(add, sig('pir', -12), 12); }),
  sensorLevel('Touch lamp',
    'Light L1 while someone touches the touch pad.',
    'Same idea as the PIR: the touch sensor\'s SIG pin goes HIGH while it is touched.',
    { inputs: [IN('touch', 0)], fixtures: [LED('L1', 12, 'blue')], outputs: ['L1'] }, ([a]) => [a],
    (add) => { ledFrom(add, sig('touch', -12), 12, 100); }),
  sensorLevel('Upside down',
    'The IR obstacle sensor is "active LOW": its OUT pin drops to 0 V when something is in front. Light L1 when it sees an object.',
    'Flip the LED around: feed it from the + rail through a resistor, and let the sensor\'s OUT pin be the path to ground. When OUT drops LOW, current flows.',
    { inputs: [IN('ir', 0)], fixtures: [LED('L1', 12, 'red')], outputs: ['L1'] }, ([a]) => [a],
    (add) => { ledSink(add, 12, sig('ir', -12)); }),
  sensorGoal('Five volts only',
    'This bench runs on 9 V, but the PIR module is rated for 5 V. Power it with 4.5 to 5.5 V without burning it out.',
    'The module draws about 5 mA, like a 1 kΩ resistor. A resistor in series with VCC can drop the extra 4 V: Ohm\'s law gives the value.',
    { V: 9, inputs: [IN('pir', 0, { powered: false })], allowed: ['wire', 'resistor', 'diode'] },
    [{ text: 'S1 has power', test: (b) => !!b.byName('S1')?.powered }, { text: 'S1 supply between 4.5 and 5.5 V', test: (b) => { const v = b.byName('S1')?.Vd; return v >= 4.5 && v <= 5.5; } }, noOverload], 2,
    (add) => { R(add, P(-12, -6), P(-12, -2), 800); wire(add, P(-10, -2), P(-10, 6)); }),
  sensorLevel('Two sensors, two lights',
    'Motion lights L1, touch lights L2, each on its own.',
    'Two separate circuits, one per sensor, both fed from the same rails.',
    { inputs: [IN('pir', 0), IN('touch', 1)], fixtures: [LED('L1', 12, 'yellow'), LED('L2', 16, 'blue')], outputs: ['L1', 'L2'] }, ([a, b]) => [a, b],
    (add) => { ledFrom(add, sig('pir', -12), 12); ledFrom(add, sig('touch', -7), 16, 100); }),
  sensorLevel('Motion buzzer',
    'Sound buzzer BZ when the PIR sees motion.',
    'An active buzzer beeps when current flows through it the right way: + leg (top) toward the signal, − leg to ground.',
    { inputs: [IN('pir', 0)], fixtures: [{ kind: 'buzzer', name: 'BZ', x: 12 }], outputs: ['BZ'] }, ([a]) => [a],
    (add) => { bzFrom(add, sig('pir', -12), 12); }),
  sensorLevel('Gas alarm',
    'The MQ-2 gas sensor\'s DO pin is active LOW: it drops to 0 V when it smells gas. Sound BZ when there is gas.',
    'Like the IR sensor: buzzer + leg to the + rail, − leg to DO. When DO drops LOW, the buzzer has a path to ground.',
    { inputs: [IN('gas', 0)], fixtures: [{ kind: 'buzzer', name: 'BZ', x: 12 }], outputs: ['BZ'] }, ([a]) => [a],
    (add) => { wire(add, P(12, -6), P(12, 0)); wire(add, P(12, 4), sig('gas', -12, 'DO')); }),
];

const Y = (x = 12) => ({ kind: 'meter', name: 'Y', x });
const ANALOG = [
  sensorLevel('Read the knob',
    'Wire potentiometer S1 so meter Y reads 5 V with the knob turned up and 0 V turned down.',
    'A potentiometer is a voltage divider you can turn: pin 1 to +, pin 3 to −, and the middle pin (W) gives anything in between.',
    { inputs: [IN('pot', 0, { stubs: false })], fixtures: [Y()], outputs: ['Y'], allowed: ['wire'] }, ([a]) => [a],
    (add) => { wire(add, P(-12, -2), P(-12, -6)); wire(add, P(-8, -2), P(-8, 6)); wire(add, P(-10, -2), P(-10, 0)); wire(add, P(-10, 0), P(12, -2)); }),
  sensorLevel('Light meter',
    'The light sensor module\'s AOUT pin gives a voltage that rises with the light. Show it on meter Y.',
    'Analog sensors give a voltage, not just on or off. Wire AOUT to the top of the meter.',
    { inputs: [IN('ldr', 0)], fixtures: [Y()], outputs: ['Y'], allowed: ['wire'] }, ([a]) => [a],
    (add) => { wire(add, sig('ldr', -12), P(12, -2)); }),
  sensorLevel('Photoresistor divider',
    'S1 is a bare photoresistor: its resistance falls in bright light. Make Y read HIGH in bright light and LOW in the dark.',
    'Put a 10 kΩ resistor from the middle point to the − rail. In bright light the photoresistor wins and the middle point rises.',
    { inputs: [{ type: 'photo', name: 'S1', x: -10, at: 'top' }], fixtures: [Y()], outputs: ['Y'], allowed: ['wire', 'resistor'] }, ([a]) => [a],
    (add) => { R(add, P(-10, -2), P(-10, 6), 10000); wire(add, P(-10, -2), P(12, -2)); }),
  sensorLevel('Dark detector',
    'This time the photoresistor is on the bottom. Make Y read HIGH in the dark and LOW in bright light.',
    'Swap the roles: a fixed resistor from the + rail to the middle point. In the dark the photoresistor\'s resistance is huge, so the middle point rises.',
    { inputs: [{ type: 'photo', name: 'S1', x: -10, at: 'bottom' }], fixtures: [Y()], outputs: ['Y'], allowed: ['wire', 'resistor'] }, ([a]) => [!a],
    (add) => { R(add, P(-10, -6), P(-10, -2), 10000); wire(add, P(-10, -2), P(12, -2)); }),
  sensorLevel('Thirsty plant',
    'The soil sensor\'s AOUT voltage falls as the soil gets wetter. Show it on Y: HIGH when the soil is dry.',
    'Just read it: AOUT to the meter. Notice which way it goes: dry soil gives the higher voltage.',
    { inputs: [IN('soil', 0)], fixtures: [Y()], outputs: ['Y'], allowed: ['wire'] }, ([a]) => [!a],
    (add) => { wire(add, sig('soil', -12), P(12, -2)); }),
  sensorLevel('Gas level',
    'Read the gas sensor\'s analog output AO on meter Y: HIGH with gas in the air, LOW in clean air.',
    'The MQ-2 has two outputs. DO is on or off; AO is a voltage that grows with the gas.',
    { inputs: [IN('gas', 0)], fixtures: [Y()], outputs: ['Y'], allowed: ['wire'] }, ([a]) => [a],
    (add) => { wire(add, sig('gas', -12, 'AO'), P(12, -2)); }),
  sensorLevel('Dimmer',
    'Use potentiometer S1 to dim L1: lit with the knob up, dark with the knob down.',
    'Use the pot as a variable resistor: pin 1 to the + rail, the wiper (W) through a 220 Ω resistor into the LED.',
    { inputs: [IN('pot', 0, { stubs: false })], fixtures: [LED('L1', 12, 'green')], outputs: ['L1'] }, ([a]) => [a],
    (add) => { wire(add, P(-12, -2), P(-12, -6)); ledFrom(add, P(-10, -2), 12); }),
  sensorLevel('How far?',
    'Make meter Y read HIGH when an object is far from the ultrasonic sensor and LOW when it is near.',
    'Hold TRIG HIGH (wire it to the + rail) and the sensor pulses ECHO over and over. The pulses get longer with distance, so ECHO\'s average voltage grows.',
    { inputs: [IN('sonar', 0)], fixtures: [Y()], outputs: ['Y'], allowed: ['wire'] }, ([a]) => [a],
    (add) => { wire(add, P(-11, -2), P(-11, -6)); wire(add, sig('sonar', -12), P(12, -2)); }),
  sensorLevel('Hot or cold',
    'S1 is a thermistor: its resistance falls as it warms up. Make Y read HIGH when hot and LOW when cold.',
    'Same divider trick as the photoresistor: a 10 kΩ resistor from the middle point to the − rail.',
    { inputs: [{ type: 'ntc', name: 'S1', x: -10, at: 'top' }], fixtures: [Y()], outputs: ['Y'], allowed: ['wire', 'resistor'] }, ([a]) => [a],
    (add) => { R(add, P(-10, -2), P(-10, 6), 10000); wire(add, P(-10, -2), P(12, -2)); }),
  sensorLevel('Reading active LOW',
    'Show the IR sensor\'s OUT pin on meter Y. Predict it first: what does Y read when something is in front?',
    'Active LOW means the pin is HIGH when nothing is there and LOW when something is.',
    { inputs: [IN('ir', 0)], fixtures: [Y()], outputs: ['Y'], allowed: ['wire'] }, ([a]) => [!a],
    (add) => { wire(add, sig('ir', -12), P(12, -2)); }),
];

const TRANSISTOR_SENSE = [
  sensorLevel('Night light',
    'Light L1 in the dark using the photoresistor and a transistor. It must stay dark in bright light.',
    'Make the dark detector (a resistor above the photoresistor, try 47 kΩ), then feed its middle point through 10 kΩ into a transistor\'s base. The LED and a 220 Ω resistor go on the collector.',
    { inputs: [{ type: 'photo', name: 'S1', x: -10, at: 'bottom' }], fixtures: [LED('L1', 12, 'white')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a]) => [!a],
    (add) => { R(add, P(-10, -6), P(-10, -2), 47000); const c = npnSwitch(add, P(-10, -2), 2); ledSink(add, 12, c); }),
  sensorLevel('Daylight alarm',
    'Light L1 in bright light, through a transistor.',
    'Photoresistor on top, 10 kΩ underneath: the middle point rises in bright light. Feed it to the transistor.',
    { inputs: [{ type: 'photo', name: 'S1', x: -10, at: 'top' }], fixtures: [LED('L1', 12, 'yellow')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a]) => [a],
    (add) => { R(add, P(-10, -2), P(-10, 6), 10000); const c = npnSwitch(add, P(-10, -2), 2); ledSink(add, 12, c); }),
  sensorLevel('Water me',
    'Light L1 when the soil is dry. Careful: even wet soil gives about 1.5 V, which can creep a transistor on.',
    'Raise the switch-on point: put a diode in series with the base resistor, and a 10 kΩ resistor from the base to ground. Now a weak signal cannot creep the transistor on.',
    { inputs: [IN('soil', 0)], fixtures: [LED('L1', 12, 'red')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a]) => [!a],
    (add) => { add('diode', sig('soil', -12), P(-4, 2), {}); const c = npnSwitch(add, P(-4, 2), 2); R(add, P(2, 0), P(2, 6), 10000); ledSink(add, 12, c); }),
  sensorLevel('Smoke fan',
    'Turn on L1 (the fan light) through a transistor when the gas sensor\'s AO voltage is high.',
    'AO is low in clean air and high with gas. Base resistor from AO to the transistor, LED on the collector.',
    { inputs: [IN('gas', 0)], fixtures: [LED('L1', 12, 'green')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a]) => [a],
    (add) => { const c = npnSwitch(add, sig('gas', -12, 'AO'), 2); ledSink(add, 12, c); }),
  sensorLevel('Heat warning',
    'Light L1 when the thermistor is hot, through a transistor.',
    'Thermistor on top, a resistor below, middle point to the base. If it lights when cold too, make the bottom resistor smaller (try 4.7 kΩ).',
    { inputs: [{ type: 'ntc', name: 'S1', x: -10, at: 'top' }], fixtures: [LED('L1', 12, 'red')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a]) => [a],
    (add) => { R(add, P(-10, -2), P(-10, 6), 4700); const c = npnSwitch(add, P(-10, -2), 2); ledSink(add, 12, c); }),
  sensorLevel('Frost warning',
    'Light L1 when the thermistor is cold. This time it sits at the bottom of the divider.',
    'A resistor from the + rail to the middle point. If it still glows when hot, make that resistor bigger (try 22 kΩ).',
    { inputs: [{ type: 'ntc', name: 'S1', x: -10, at: 'bottom' }], fixtures: [LED('L1', 12, 'blue')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a]) => [!a],
    (add) => { R(add, P(-10, -6), P(-10, -2), 22000); const c = npnSwitch(add, P(-10, -2), 2); ledSink(add, 12, c, 100); }),
  sensorLevel('Big load, small sensor',
    'Touch must light all three LEDs at once. Together they need more current than the sensor can give, so use a transistor.',
    'Each LED gets its own resistor from the + rail; all three cathodes join at the collector. Use a stronger base drive (4.7 kΩ).',
    { inputs: [IN('touch', 0)], fixtures: [LED('L1', 12), LED('L2', 15, 'green'), LED('L3', 18, 'yellow')], outputs: ['L1', 'L2', 'L3'], need: { bjt: [1, 9] } }, ([a]) => [a, a, a],
    (add) => { const c = npnSwitch(add, sig('touch', -12), 2, 4700); for (const x of [12, 15, 18]) ledSink(add, x, c); }),
  sensorLevel('Light and sound',
    'When the PIR sees motion, light L1 and sound BZ together, both switched by one transistor.',
    'Put the LED (with its resistor) and the buzzer side by side between the + rail and the collector.',
    { inputs: [IN('pir', 0)], fixtures: [LED('L1', 12), { kind: 'buzzer', name: 'BZ', x: 16 }], outputs: ['L1', 'BZ'], need: { bjt: [1, 9] } }, ([a]) => [a, a],
    (add) => { const c = npnSwitch(add, sig('pir', -12), 2, 4700); ledSink(add, 12, c); wire(add, P(16, -6), P(16, 0)); wire(add, P(16, 4), c); }),
  sensorLevel('All quiet',
    'Light L1 when the PIR sees NO motion, and turn it off when it does.',
    'A NOT stage: a 1 kΩ pull-up on the collector keeps it HIGH until motion turns the transistor on. Take the LED from the collector to ground.',
    { inputs: [IN('pir', 0)], fixtures: [LED('L1', 12, 'green')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a]) => [!a],
    (add) => { const c = notPull(add, sig('pir', -12), 2); wire(add, c, P(12, 0)); wire(add, P(12, 4), P(12, 6)); }),
  sensorLevel('Path is clear',
    'Light L1 when the IR sensor sees an object, using a transistor to flip its active-LOW signal.',
    'OUT is HIGH when clear, so it keeps a transistor on. A NOT stage with the LED on its pulled-up collector lights when OUT drops.',
    { inputs: [IN('ir', 0)], fixtures: [LED('L1', 12, 'red')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a]) => [a],
    (add) => { const c = notPull(add, sig('ir', -12), 2); wire(add, c, P(12, 0)); wire(add, P(12, 4), P(12, 6)); }),
];

const SENSOR_LOGIC = [
  sensorLevel('Either sensor',
    'Y goes HIGH when the PIR sees motion OR the touch pad is touched.',
    'Diode OR: a diode from each sensor\'s signal to Y. The meter itself pulls Y down when both are off.',
    { inputs: [IN('pir', 0), IN('touch', 1)], fixtures: [Y()], outputs: ['Y'], allowed: ['wire', 'diode', 'resistor'] }, ([a, b]) => [a || b],
    (add) => { add('diode', sig('pir', -12), P(2, 0), {}); add('diode', sig('touch', -7), P(2, 0), {}); wire(add, P(2, 0), P(12, -2)); }),
  sensorLevel('Both sensors',
    'Y goes HIGH only with motion AND touch together.',
    'Diode AND: a 10 kΩ pull-up holds Y high, and a diode from Y back to each sensor lets either one drag it down.',
    { inputs: [IN('pir', 0), IN('touch', 1)], fixtures: [Y()], outputs: ['Y'], allowed: ['wire', 'diode', 'resistor'] }, ([a, b]) => [a && b],
    (add) => { const y = diodeAnd(add, [sig('pir', -12), sig('touch', -7)], 2); wire(add, y, P(12, -2)); }),
  sensorLevel('Night watch',
    'Y goes HIGH only when it is dark AND there is motion: a security light that ignores daytime.',
    'Build the dark detector (a 47 kΩ resistor above the photoresistor), then a diode AND of its middle point and the PIR.',
    { inputs: [{ type: 'photo', name: 'S1', x: -10, at: 'bottom' }, IN('pir', 1)], fixtures: [Y()], outputs: ['Y'] }, ([a, b]) => [!a && b],
    (add) => { R(add, P(-10, -6), P(-10, -2), 47000); const y = diodeAnd(add, [P(-10, -2), sig('pir', -7)], 2); wire(add, y, P(12, -2)); }),
  sensorLevel('Gas or heat',
    'Y goes HIGH if there is gas in the air OR the thermistor gets hot.',
    'Gas AO and the thermistor divider both give a rising voltage. Join them into Y with a diode each.',
    { inputs: [IN('gas', 0), { type: 'ntc', name: 'S2', x: -6, at: 'top' }], fixtures: [Y()], outputs: ['Y'] }, ([a, b]) => [a || b],
    (add) => { R(add, P(-6, -2), P(-6, 6), 10000); add('diode', sig('gas', -12, 'AO'), P(2, 0), {}); add('diode', P(-6, -2), P(2, 0), {}); wire(add, P(2, 0), P(12, -2)); }),
  sensorLevel('Disarm switch',
    'An alarm with a disarm pad: Y is HIGH for motion, unless someone is touching the pad.',
    '"Motion AND NOT touch". Flip the touch signal with a NOT stage, then a diode AND with the PIR.',
    { inputs: [IN('pir', 0), IN('touch', 1)], fixtures: [Y(14)], outputs: ['Y'], need: { bjt: [1, 9] } }, ([a, b]) => [a && !b],
    (add) => { const nt = notPull(add, sig('touch', -7), 2); const y = diodeAnd(add, [sig('pir', -12), nt], 8); wire(add, y, P(14, -2)); }),
  sensorLevel('Three zones',
    'Y is HIGH if the PIR sees motion, OR the touch pad is touched, OR the IR sensor sees an object.',
    'The IR sensor is active LOW, so flip it first with a NOT stage. Then a three-way diode OR.',
    { inputs: [IN('pir', 0), IN('touch', 1), IN('ir', 2)], fixtures: [Y(14)], outputs: ['Y'], need: { bjt: [1, 9] } }, ([a, b, c]) => [a || b || c],
    (add) => { const ni = notPull(add, sig('ir', -2), 2); for (const i of [sig('pir', -12), sig('touch', -7), ni]) add('diode', i, P(8, 0), {}); wire(add, P(8, 0), P(14, -2)); }),
  sensorLevel('Doorbell',
    'Sound BZ when the IR sensor sees someone at the door.',
    'IR OUT drops LOW for an object. Flip it with a NOT stage, then switch the buzzer with a second transistor.',
    { inputs: [IN('ir', 0)], fixtures: [{ kind: 'buzzer', name: 'BZ', x: 14 }], outputs: ['BZ'], need: { bjt: [2, 9] } }, ([a]) => [a],
    (add) => { const n = notPull(add, sig('ir', -12), 2); const c = npnSwitch(add, n, 7, 4700); wire(add, P(14, -6), P(14, 0)); wire(add, P(14, 4), c); }),
  sensorLevel('Two out of three',
    'Three sensors vote: Y goes HIGH when at least two of them are triggered.',
    'Check every pair with a diode AND (1+2, 2+3, 1+3), then OR the three results into Y with diodes.',
    { inputs: [IN('pir', 0), IN('touch', 1), IN('pir', 2)], fixtures: [Y(14)], outputs: ['Y'] }, ([a, b, c]) => [a + b + c >= 2],
    (add) => {
      const s1 = sig('pir', -12), s2 = sig('touch', -7), s3 = sig('pir', -2);
      for (const o of [diodeAnd(add, [s1, s2], 2), diodeAnd(add, [s2, s3], 4), diodeAnd(add, [s1, s3], 6)]) add('diode', o, P(10, 0), {});
      wire(add, P(10, 0), P(14, -2));
    }),
  sensorLevel('Hallway switch',
    'Two touch pads, one at each end of a hallway. Y is HIGH when exactly one pad is touched.',
    'That is XOR: build an OR and a NAND from the two signals and join them with a diode AND.',
    { inputs: [IN('touch', 0), IN('touch', 1)], fixtures: [Y(30)], outputs: ['Y'], need: { bjt: [2, 12] }, width: 32 }, ([a, b]) => [a !== b],
    (add) => { const y = xorGate(add, sig('touch', -12), sig('touch', -7), 2); wire(add, y, P(30, -2)); }),
  sensorLevel('All clear',
    'Light L1 only when nothing is happening: no motion AND no touch.',
    'A NOR: two transistors side by side under one pull-up. The LED goes from the shared collector to ground.',
    { inputs: [IN('pir', 0), IN('touch', 1)], fixtures: [LED('L1', 14, 'green')], outputs: ['L1'], need: { bjt: [2, 9] } }, ([a, b]) => [!(a || b)],
    (add) => { const y = norGate(add, [sig('pir', -12), sig('touch', -7)], 2); wire(add, y, P(14, 0)); wire(add, P(14, 4), P(14, 6)); }),
];

const RGBX = 8; // the RGB LED's first leg (R); then − at +1, G at +2, B at +3
const rgbLeg = (c) => P(RGBX + { R: 0, '−': 1, G: 2, B: 3 }[c], 2);
const RGB_CHAN = (b, c) => { const e = b.byName('RGB1'); return e?.Ich ? e.Ich['RGB'.indexOf(c)] : 0; };
const RGB_LEVELS = [
  sensorGoal('First colour',
    'RGB1 is a 4-leg RGB LED: one leg for each colour and a shared minus leg. Light only its red part, between 8 and 20 mA.',
    'The second leg (−) is the common cathode: wire it to the − rail. Then the R leg through a 220 Ω resistor to the + rail.',
    { inputs: [], fixtures: [{ kind: 'rgb', name: 'RGB1', x: RGBX }], allowed: ['wire', 'resistor'] },
    [{ text: 'Red between 8 and 20 mA', test: (b) => RGB_CHAN(b, 'R') >= 0.008 && RGB_CHAN(b, 'R') <= 0.02 }, { text: 'Green and blue off', test: (b) => RGB_CHAN(b, 'G') < 0.0005 && RGB_CHAN(b, 'B') < 0.0005 }, noOverload], 2,
    (add) => { wire(add, rgbLeg('−'), P(RGBX + 1, 6)); R(add, P(RGBX, -6), rgbLeg('R'), 220); }),
  sensorGoal('White light',
    'Light all three colours of RGB1 at 5 mA or more each. Red, green and blue together look white.',
    'Each colour needs its own resistor: never share one, because the colours drop different voltages.',
    { inputs: [], fixtures: [{ kind: 'rgb', name: 'RGB1', x: RGBX }], allowed: ['wire', 'resistor'] },
    ['R', 'G', 'B'].map((c) => ({ text: `${{ R: 'Red', G: 'Green', B: 'Blue' }[c]} at 5 mA or more`, test: (b) => RGB_CHAN(b, c) >= 0.005 })).concat([noOverload]), 2,
    (add) => { wire(add, rgbLeg('−'), P(RGBX + 1, 6)); for (const c of ['R', 'G', 'B']) R(add, P(rgbLeg(c).x, -6), rgbLeg(c), 220); }),
  sensorLevel('Colour switches',
    'Three switches, three colours: S1 turns red on, S2 green, S3 blue.',
    'One resistor per colour, each fed from its own switch. Mix them: red + green makes yellow.',
    { inputs: [{ type: 'switch', name: 'S1', x: -12 }, { type: 'switch', name: 'S2', x: -8 }, { type: 'switch', name: 'S3', x: -4 }], fixtures: [{ kind: 'rgb', name: 'RGB1', x: RGBX }], outputs: ['RGB1.R', 'RGB1.G', 'RGB1.B'], allowed: ['wire', 'resistor'] }, ([a, b, c]) => [a, b, c],
    (add) => { wire(add, rgbLeg('−'), P(RGBX + 1, 6)); R(add, P(-12, -2), rgbLeg('R'), 220); R(add, P(-8, -2), rgbLeg('G'), 220); R(add, P(-4, -2), rgbLeg('B'), 220); }),
  sensorGoal('Mix yellow',
    'Make RGB1 glow yellow: red and green at 8 mA or more, blue off.',
    'Yellow is red plus green light. Leave the blue leg unconnected.',
    { inputs: [], fixtures: [{ kind: 'rgb', name: 'RGB1', x: RGBX }], allowed: ['wire', 'resistor'] },
    [{ text: 'Red at 8 mA or more', test: (b) => RGB_CHAN(b, 'R') >= 0.008 }, { text: 'Green at 8 mA or more', test: (b) => RGB_CHAN(b, 'G') >= 0.008 }, { text: 'Blue off', test: (b) => RGB_CHAN(b, 'B') < 0.0005 }, noOverload], 2,
    (add) => { wire(add, rgbLeg('−'), P(RGBX + 1, 6)); R(add, P(RGBX, -6), rgbLeg('R'), 220); R(add, P(RGBX + 2, -6), rgbLeg('G'), 220); }),
  sensorLevel('Fade the blue',
    'Use potentiometer S1 to fade RGB1\'s blue: bright with the knob up, off with the knob down.',
    'The pot as a variable resistor in series with the blue leg: pin 1 to the + rail, the wiper through a small resistor to B.',
    { inputs: [IN('pot', 0, { stubs: false })], fixtures: [{ kind: 'rgb', name: 'RGB1', x: RGBX }], outputs: ['RGB1.B'], allowed: ['wire', 'resistor'] }, ([a]) => [a],
    (add) => { wire(add, rgbLeg('−'), P(RGBX + 1, 6)); wire(add, P(-12, -2), P(-12, -6)); R(add, P(-10, -2), rgbLeg('B'), 100); }),
  sensorLevel('Sensor colours',
    'Motion shows red on RGB1, touch shows blue. Both at once makes purple.',
    'Each sensor drives its own colour leg through its own resistor.',
    { inputs: [IN('pir', 0), IN('touch', 1)], fixtures: [{ kind: 'rgb', name: 'RGB1', x: RGBX }], outputs: ['RGB1.R', 'RGB1.B'], allowed: ['wire', 'resistor'] }, ([a, b]) => [a, b],
    (add) => { wire(add, rgbLeg('−'), P(RGBX + 1, 6)); R(add, sig('pir', -12), rgbLeg('R'), 220); R(add, sig('touch', -7), rgbLeg('B'), 100); }),
];

const PROJECTS = [
  sensorLevel('Smart night lamp',
    'Light L1 only when it is dark AND someone moves. Daylight motion and an empty dark room both stay dark.',
    'Dark detector plus PIR into a diode AND, then a transistor drives the LED. A diode in the base line stops the AND\'s 0.7 V low from creeping the transistor on.',
    { inputs: [{ type: 'photo', name: 'S1', x: -10, at: 'bottom' }, IN('pir', 1)], fixtures: [LED('L1', 16, 'white')], outputs: ['L1'], need: { bjt: [1, 9] } }, ([a, b]) => [!a && b],
    (add) => { R(add, P(-10, -6), P(-10, -2), 47000); const y = diodeAnd(add, [P(-10, -2), sig('pir', -7)], 2); add('diode', y, P(4, 2), {}); const c = npnSwitch(add, P(4, 2), 6); ledSink(add, 16, c); }),
  sensorLevel('Plant guard',
    'When the soil is dry, light L1 AND sound BZ. Wet soil keeps both quiet.',
    'Like "Water me": a diode in the base line and a 10 kΩ from base to ground. The LED and buzzer together need more current, so use a smaller base resistor (2.2 kΩ).',
    { inputs: [IN('soil', 0)], fixtures: [LED('L1', 12), { kind: 'buzzer', name: 'BZ', x: 16 }], outputs: ['L1', 'BZ'], need: { bjt: [1, 9] } }, ([a]) => [!a, !a],
    (add) => { add('diode', sig('soil', -12), P(-4, 2), {}); const c = npnSwitch(add, P(-4, 2), 2, 2200); R(add, P(2, 0), P(2, 6), 10000); ledSink(add, 12, c); wire(add, P(16, -6), P(16, 0)); wire(add, P(16, 4), c); }),
  sensorLevel('Kitchen safety',
    'Gas in the air sounds BZ; clean air lights the green L1. Use the gas sensor\'s DO pin for both.',
    'DO is LOW with gas: it can sink the buzzer from the + rail. In clean air DO is HIGH, but lighting an LED straight from it would pull it down and make the buzzer hum, so switch the green LED with a transistor, with a diode in its base line so the buzzer current on DO cannot turn it on.',
    { inputs: [IN('gas', 0)], fixtures: [{ kind: 'buzzer', name: 'BZ', x: 12 }, LED('L1', 16, 'green')], outputs: ['BZ', 'L1'], need: { bjt: [1, 9] } }, ([a]) => [a, !a],
    (add) => { const d = sig('gas', -12, 'DO'); wire(add, P(12, -6), P(12, 0)); wire(add, P(12, 4), d); add('diode', d, P(-4, 2), {}); const c = npnSwitch(add, P(-4, 2), 2); ledSink(add, 16, c); }),
  sensorLevel('Parking sensor',
    'An object near the ultrasonic sensor lights the red L1; far away lights the green L2.',
    'Hold TRIG high. ECHO is high when far: it can light the green LED directly. A NOT stage on ECHO lights the red one when near.',
    { inputs: [IN('sonar', 0, { trig: true })], fixtures: [LED('L1', 12, 'red'), LED('L2', 16, 'green')], outputs: ['L1', 'L2'], need: { bjt: [1, 9] } }, ([a]) => [!a, a],
    (add) => { const e = sig('sonar', -12); const c = notPull(add, e, 2); wire(add, c, P(12, 0)); wire(add, P(12, 4), P(12, 6)); ledFrom(add, e, 16); }),
  sensorLevel('Home security',
    'Sound BZ when it is dark AND (the PIR sees motion OR the IR sensor sees an object).',
    'Flip IR with a NOT stage and OR it with the PIR using diodes. Give the OR a strong pull-down (1 kΩ), or the AND stage after it will leak current in and fake a HIGH. Then AND with the dark detector and drive the buzzer through a transistor.',
    { inputs: [{ type: 'photo', name: 'S1', x: -10, at: 'bottom' }, IN('pir', 1), IN('ir', 2)], fixtures: [{ kind: 'buzzer', name: 'BZ', x: 24 }], outputs: ['BZ'], need: { bjt: [2, 9] }, width: 28 },
    ([a, b, c]) => [!a && (b || c)],
    (add) => {
      R(add, P(-10, -6), P(-10, -2), 47000);
      const ni = notPull(add, sig('ir', -2), 2);
      add('diode', sig('pir', -7), P(8, 2), {}); add('diode', ni, P(8, 2), {}); R(add, P(8, 2), P(8, 6), 1000);
      const y = diodeAnd(add, [P(-10, -2), P(8, 2)], 10);
      add('diode', y, P(12, 2), {}); const col = npnSwitch(add, P(12, 2), 14, 4700);
      wire(add, P(24, -6), P(24, 0)); wire(add, P(24, 4), col);
    }),
  sensorLevel('Weather light',
    'RGB1 shows the temperature: red when the thermistor is hot, blue when it is cold.',
    'Divider: thermistor on top, 4.7 kΩ below. An emitter follower (collector to +, emitter through 100 Ω to the red leg) lights red when hot; a NOT stage with a 330 Ω pull-up drives blue when cold.',
    { inputs: [{ type: 'ntc', name: 'S1', x: -10, at: 'top' }], fixtures: [{ kind: 'rgb', name: 'RGB1', x: 16 }], outputs: ['RGB1.R', 'RGB1.B'], need: { bjt: [2, 9] }, width: 24 }, ([a]) => [a, !a],
    (add) => {
      R(add, P(-10, -2), P(-10, 6), 4700);
      R(add, P(-10, -2), P(2, 0), 1000); npn(add, P(2, 0)); wire(add, P(4, -2), P(4, -6)); R(add, P(4, 2), P(16, 2), 100);
      R(add, P(-10, -2), P(8, 0), 10000); npn(add, P(8, 0)); wire(add, P(10, 2), P(10, 6)); R(add, P(10, -6), P(10, -2), 330); wire(add, P(10, -2), P(19, 2));
      wire(add, P(17, 2), P(17, 6));
    }),
];

// Chapters, in order. The Missions panel shows where a level sits inside its chapter.
const CHAPTERS = [['Basics', BASICS], ['Resistors', RESISTORS], ['LEDs', LEDS], ['Diodes & caps', DIODES], ['Transistors', TRANSISTORS], ['Logic', LOGIC],
  ['Logic chips', CHIPS], ['Astable', ASTABLE], ['Sensor basics', SENSOR_BASICS], ['Analog sensors', ANALOG], ['Sensors + transistors', TRANSISTOR_SENSE], ['Sensor logic', SENSOR_LOGIC], ['RGB LED', RGB_LEVELS], ['Projects', PROJECTS]];
const HAND = [];
for (const [name, list] of CHAPTERS) list.forEach((m, i) => HAND.push({ ...m, chapter: { name, index: i + 1, count: list.length } }));

/** Every input combination, A first: [[0,0],[0,1],[1,0],[1,1]] for two inputs. */
export const combos = (n) => Array.from({ length: 2 ** n }, (_, i) => Array.from({ length: n }, (_, j) => !!((i >> (n - 1 - j)) & 1)));

/** Part-count rules and wiring rules for a truth-tested level. Returns a list of problems (empty when fine). */
export function logicRules(bench, m) {
  const problems = [], count = (t) => bench.els.filter((e) => e.type === t && !e.locked).length;
  for (const [type, [min, max]] of Object.entries(m.logic.need || {})) {
    const n = count(type), label = type === 'bjt' ? 'transistor' : type;
    if (n < min) problems.push(`Use at least ${min} ${label}${min > 1 ? 's' : ''}.`);
    if (n > max) problems.push(max === 0 ? `No ${label}s on this level.` : `Use at most ${max} ${label}s.`);
  }
  if (!m.logic.direct) for (const out of m.logic.outputs) for (const inp of m.logic.inputs) {
    if (bench.wiredTogether(out, 0, inp, 1)) problems.push(`${out} is wired straight to ${inp}. Build a gate between them.`);
  }
  return problems;
}

/**
 * Run the truth table: set each input combination, let the circuit settle, read every output.
 * settle() waits for the simulation to move on; it is a real-time wait in the app and a frame-stepper in tests.
 */
export async function truthTest(bench, m, settle, onRow) {
  if (m.logic.sequence) return sequenceTest(bench, m, settle, onRow);
  const rows = [];
  for (const combo of combos(m.logic.inputs.length)) {
    m.logic.inputs.forEach((n, i) => bench.setInput(n, combo[i]));
    await settle();
    const want = m.logic.truth(combo);
    // Outputs: a meter reads HIGH at 3.0 V or more and LOW at 1.5 V or less; an LED, buzzer or RGB colour is
    // HIGH when it is on (lit above 2 mA, a buzzer above 5 mA) and LOW when it is clearly off (below 0.5 mA).
    const read = m.logic.outputs.map((n) => bench.readOutput(n));
    const got = read.map((r) => r.text);
    const ok = read.every((r, i) => (want[i] ? r.high : r.low));
    const row = { combo, want, got, ok };
    rows.push(row); onRow?.(row, rows);
  }
  m.logic.inputs.forEach((n) => bench.setInput(n, false));
  return rows;
}

/**
 * Timing levels: run a script of steps (flip an input, wait, check outputs). settle(seconds) waits that much
 * simulated time. An expectation is { name, on } for an LED or buzzer, { name, min, max } for a voltage, or
 * { name, freqMin, freqMax, win } for a blink rate measured over the last `win` seconds.
 */
async function sequenceTest(bench, m, settle, onRow) {
  const rows = [];
  for (const st of m.logic.sequence) {
    for (const [n, v] of Object.entries(st.set || {})) bench.setInput(n, v);
    await settle(st.wait ?? 0.5);
    if (!st.expect) continue;
    const want = [], got = []; let ok = true;
    for (const x of st.expect) {
      if (x.freqMin != null) {
        const b = bench.blinkStats(x.name, x.win || 4);
        want.push(x.freqMax === 0 ? 'steady' : `${x.freqMin}–${x.freqMax} Hz`);
        got.push(b.count < 2 ? 'steady' : `${b.freq.toFixed(2)} Hz`);
        ok = ok && (x.freqMax === 0 ? b.count < 2 : b.count >= 2 && b.freq >= x.freqMin && b.freq <= x.freqMax);
      } else if (x.min != null) {
        const r = bench.readOutput(x.name); want.push(`${x.min}–${x.max} V`); got.push(r.text);
        ok = ok && r.v >= x.min && r.v <= x.max;
      } else {
        const r = bench.readOutput(x.name); want.push(x.on ? 'on' : 'off'); got.push(r.text);
        ok = ok && (x.on ? r.high : r.low);
      }
    }
    const row = { label: st.label, want, got, ok, combo: [] };
    rows.push(row); onRow?.(row, rows);
  }
  for (const n of m.logic.inputs) bench.setInput(n, false);
  return rows;
}

const COLORS = ['red', 'yellow', 'green', 'blue', 'white'];

// Endless levels: odd supplies, tighter current windows and lower stress ceilings as the level climbs.
function generated(level) {
  const k = level - HAND.length, V = 6 + ((k * 7) % 19), color = COLORS[k % COLORS.length];
  const width = Math.max(1, 8 - k * 0.6), mid = 10 + ((k * 5) % 9), lo = mid - width / 2, hi = mid + width / 2;
  const ceiling = Math.max(0.5, 0.9 - k * 0.03), count = 1 + Math.floor(k / 4);
  const plural = count > 1;
  return {
    title: `Calibration ${String(k).padStart(2, '0')}`,
    brief: `${V} V supply. ${plural ? `${count} ${color} LEDs` : `One ${color} LED`} between ${lo.toFixed(1)} and ${hi.toFixed(1)} mA, every part under ${Math.round(ceiling * 100)}% of its rating.`,
    hint: 'Work out the resistor on paper, then fine-tune in the inspector. Combine resistors for odd values.',
    allowed: ['wire', 'resistor', 'led'], hold: 3 + Math.min(3, k * 0.25),
    setup: (add) => sourceAndLed(add, V, null),
    goals: [
      { text: `${count} ${color} LED${plural ? 's' : ''} in ${lo.toFixed(1)}–${hi.toFixed(1)} mA`, test: (b) => leds(b).filter((e) => e.props.color === color && inWindow(e, mA(lo), mA(hi))).length >= count },
      { text: `Every part under ${Math.round(ceiling * 100)}% of its rating`, test: (b) => maxStress(b) <= ceiling },
    ],
  };
}

export function mission(level) {
  const m = level <= HAND.length ? HAND[level - 1] : generated(level);
  return { level, ...m };
}
export const HAND_LEVELS = HAND.length;
export const describeCurrent = fA;
