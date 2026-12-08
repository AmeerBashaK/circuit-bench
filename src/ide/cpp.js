// Arduino C++ to async JavaScript, line for line.
//
// The sketch runs in the browser, so it is translated into JavaScript that the runtime (runtime.js) executes against the
// simulated board. This is not a full C++ compiler, but it covers what Arduino and ESP32 sketches actually use:
// the preprocessor (#define, macros, #ifdef), every integer type with C integer maths (7 / 2 is 3, a byte wraps at 256,
// an Uno int at 32767), char as a number, float printing, enum, struct, class, typedef, arrays of any shape,
// char strings, String, static locals, casts, PROGMEM, and loops that never freeze the page.
//
// Every pass keeps the number of lines, so an error in the JavaScript points at the student's own line.
// Anything it cannot translate is reported as a compile error with that line, never silently dropped.

export class CppError extends Error {
  constructor(line, msg) { super(msg); this.line = line; }
}

/* ---------- libraries ---------- */
// Libraries the simulator provides (header name, lower case, without .h).
const SUPPORTED_LIBS = new Set(['arduino', 'wire', 'spi', 'adafruit_gfx', 'adafruit_ssd1306', 'adafruit_sh110x', 'adafruit_sh1106', 'u8g2lib', 'u8x8lib',
  'servo', 'esp32servo', 'dht', 'dht_u', 'adafruit_sensor', 'newping', 'eeprom', 'preferences', 'math', 'stdio', 'stdlib', 'string', 'stdint', 'stdbool',
  'ctype', 'avr/pgmspace', 'pgmspace', 'avr/io', 'avr/interrupt', 'esp32-hal', 'hardwareserial', 'wstring', 'limits', 'float', 'cmath', 'cstdlib', 'cstring',
  'freertos/freertos', 'freertos/task', 'esp_system', 'esp_timer', 'fonts/freesans9pt7b', 'fonts/freesansbold9pt7b', 'fonts/freemono9pt7b', 'fonts/freeserif9pt7b',
  'pitches', 'fonts/freesans12pt7b', 'fonts/freesansbold12pt7b', 'fonts/org_01', 'fonts/picopixel', 'fonts/tomthumb']);
// Libraries for hardware the bench does not have yet: a clear message instead of a mystery failure.
const NO_PART = {
  liquidcrystal: 'a 16×2 LCD', liquidcrystal_i2c: 'a 16×2 I2C LCD', adafruit_neopixel: 'NeoPixel LEDs', fastled: 'addressable LEDs', keypad: 'a keypad',
  tm1637display: 'a 4-digit display', irremote: 'an IR receiver', irremoteesp8266: 'an IR receiver', mfrc522: 'an RFID reader', 'stepper': 'a stepper motor',
  accelstepper: 'a stepper motor', rtclib: 'a real-time clock', onewire: 'a OneWire sensor', dallastemperature: 'a DS18B20 sensor', 'mpu6050': 'an MPU6050',
  adafruit_mpu6050: 'an MPU6050', 'sd': 'an SD card', softwareserial: 'a second serial device', ledcontrol: 'a MAX7219 display', max72xxpanel: 'a MAX7219 display',
  hx711: 'a load cell', 'adafruit_bmp280': 'a BMP280 sensor', 'adafruit_bme280': 'a BME280 sensor', tinygps: 'a GPS module', 'tinygpsplus': 'a GPS module',
  'tinygps++': 'a GPS module', 'adafruit_ili9341': 'a TFT screen', tft_espi: 'a TFT screen', 'adafruit_st7735': 'a TFT screen',
};
const NETWORK = { wifi: 'Wi-Fi', wificlient: 'Wi-Fi', wifimulti: 'Wi-Fi', webserver: 'a web server', esp8266wifi: 'Wi-Fi', httpclient: 'HTTP', espasyncwebserver: 'a web server',
  asynctcp: 'networking', pubsubclient: 'MQTT', bluetoothserial: 'Bluetooth', bledevice: 'Bluetooth LE', bleserver: 'Bluetooth LE', bleutils: 'Bluetooth LE',
  esp_now: 'ESP-NOW', arduinojson: 'JSON over a network', wifiudp: 'Wi-Fi', ntpclient: 'internet time', arduinoota: 'over-the-air updates', espmdns: 'Wi-Fi' };

// Library classes and what the runtime builds for them.
const LIB_CLASSES = {
  Adafruit_SSD1306: (a) => `__oled(${a})`, Adafruit_SH1106G: (a) => `__oled(${a})`, Adafruit_SH1106: (a) => `__oled(${a})`, Adafruit_SH1107: (a) => `__oled(${a})`,
  Servo: () => '__servo()', DHT: (a) => `__dht(${a})`, NewPing: (a) => `__newping(${a})`, Preferences: () => '__prefs()',
};
const isU8g2 = (t) => /^U8G2_\w+$/.test(t) || /^U8X8_\w+$/.test(t);

/* ---------- types ---------- */
const BASE_TYPES = ['unsigned', 'signed', 'short', 'long', 'int', 'char', 'float', 'double', 'bool', 'boolean', 'byte', 'word', 'String', 'auto', 'void',
  'size_t', 'uint8_t', 'uint16_t', 'uint32_t', 'uint64_t', 'int8_t', 'int16_t', 'int32_t', 'int64_t', 'uint', 'ulong', 'ushort', 'uchar', 'float_t', 'double_t'];
const QUALIFIERS = ['const', 'static', 'volatile', 'constexpr', 'register', 'extern', 'inline', 'unsigned', 'signed'];

/** The kind of value a C type holds: an integer kind for C maths, or float, bool, char, string, object. */
function kindOf(words) {
  const w = words.filter((x) => !['const', 'static', 'volatile', 'constexpr', 'register', 'extern', 'inline'].includes(x));
  const t = w.join(' ');
  const map = {
    int: 'int', 'signed int': 'int', signed: 'int', short: 'int16', 'short int': 'int16', 'signed short': 'int16', 'unsigned short': 'uint16', ushort: 'uint16', 'unsigned short int': 'uint16',
    long: 'int32', 'long int': 'int32', 'signed long': 'int32', 'long long': 'int64', 'long long int': 'int64', unsigned: 'uint', 'unsigned int': 'uint', uint: 'uint',
    'unsigned long': 'uint32', ulong: 'uint32', 'unsigned long int': 'uint32', 'unsigned long long': 'uint64', 'unsigned char': 'uint8', uchar: 'uint8', 'signed char': 'int8',
    byte: 'uint8', word: 'uint16', uint8_t: 'uint8', uint16_t: 'uint16', uint32_t: 'uint32', uint64_t: 'uint64', int8_t: 'int8', int16_t: 'int16', int32_t: 'int32',
    int64_t: 'int64', size_t: 'uint32', bool: 'bool', boolean: 'bool', char: 'char', float: 'float', double: 'float', 'long double': 'float', float_t: 'float', double_t: 'float',
    String: 'String', auto: 'auto', void: 'void',
  };
  return map[t] || null;
}
const INT_KINDS = new Set(['int', 'int16', 'uint16', 'int32', 'int64', 'uint', 'uint32', 'uint64', 'uint8', 'int8', 'char']);

/* ---------- small helpers ---------- */
const lineAt = (s, i) => s.slice(0, i).split('\n').length;
const nl = (t) => (t.match(/\n/g) || []).length;
/** Replacement text padded with the newlines of the text it replaces, so line numbers stay put. */
const keep = (orig, repl) => repl + '\n'.repeat(Math.max(0, nl(orig) - nl(repl)));
/** Index of the bracket that closes the one at i ((, [ or {). */
function close(s, i) {
  const open = s[i], shut = { '(': ')', '[': ']', '{': '}' }[open];
  let d = 0;
  for (let j = i; j < s.length; j++) {
    const c = s[j];
    if (c === '(' || c === '[' || c === '{') d++;
    else if (c === ')' || c === ']' || c === '}') { d--; if (d === 0) return c === shut ? j : -1; }
  }
  return -1;
}
/** Split at commas that are not inside brackets. */
function splitTop(s, sep = ',') {
  const out = []; let d = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) d--;
    else if (c === sep && d === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  out.push(s.slice(start));
  return out;
}
/** End of the statement that starts at i (the index just past it): a block, an if/else chain, a loop or a plain statement. */
function stmtEnd(s, i) {
  while (/\s/.test(s[i])) i++;
  if (s[i] === '{') return close(s, i) + 1;
  const kw = /^(if|for|while|switch|do|else)\b/.exec(s.slice(i, i + 8));
  if (kw) {
    if (kw[1] === 'do') { let j = stmtEnd(s, i + 2); const m = /^\s*while\s*\(/.exec(s.slice(j)); if (m) { j = close(s, j + m[0].length - 1) + 1; while (/\s/.test(s[j])) j++; if (s[j] === ';') j++; } return j; }
    if (kw[1] === 'else') return stmtEnd(s, i + 4);
    const p = s.indexOf('(', i); let j = stmtEnd(s, close(s, p) + 1);
    if (kw[1] === 'if') { const m = /^\s*else\b/.exec(s.slice(j)); if (m) j = stmtEnd(s, j + m[0].length); }
    return j;
  }
  let d = 0;
  for (let j = i; j < s.length; j++) { const c = s[j]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (d === 0) return j; d--; } else if (c === ';' && d === 0) return j + 1; }
  return s.length;
}

/* ---------- 1. mask strings, chars and comments ---------- */
function mask(src) {
  const strs = [], chars = [];
  let out = '';
  for (let i = 0; i < src.length; i++) {
    const c = src[i], n = src[i + 1];
    if (c === '/' && n === '/') { while (i < src.length && src[i] !== '\n') { out += ' '; i++; } out += src[i] === '\n' ? '\n' : ''; continue; }
    if (c === '/' && n === '*') { i += 2; out += '  '; while (i < src.length && !(src[i] === '*' && src[i + 1] === '/')) { out += src[i] === '\n' ? '\n' : ' '; i++; } i++; out += '  '; continue; }
    if (c === '"' || c === "'") {
      let j = i + 1; while (j < src.length && src[j] !== c && src[j] !== '\n') j += src[j] === '\\' ? 2 : 1;
      const body = src.slice(i + 1, j);
      if (c === '"') { strs.push(body); out += `__S${strs.length - 1}__`; } else { chars.push(body); out += `__C${chars.length - 1}__`; }
      i = j; continue;
    }
    out += c;
  }
  return { s: out, strs, chars };
}
/** A C char literal's value. */
function charCode(body) {
  if (body[0] !== '\\') return body.codePointAt(0) ?? 0;
  const e = body.slice(1), simple = { n: 10, t: 9, r: 13, 0: 0, '\\': 92, "'": 39, '"': 34, a: 7, b: 8, f: 12, v: 11, e: 27 };
  if (e[0] === 'x') return parseInt(e.slice(1), 16) || 0;
  if (/^[0-7]{1,3}$/.test(e)) return parseInt(e, 8);
  return simple[e[0]] ?? e.codePointAt(0);
}

/* ---------- 2. preprocessor ---------- */
function preprocess(s, predefined) {
  const lines = s.split('\n'), out = [], defined = new Map(Object.entries(predefined)), libs = [], stack = [];
  const active = () => stack.every((f) => f.on);
  const evalIf = (expr, line) => {
    let e = expr.replace(/\bdefined\s*\(\s*(\w+)\s*\)|\bdefined\s+(\w+)/g, (m, a, b) => (defined.has(a || b) ? '1' : '0'));
    e = e.replace(/\b[A-Za-z_]\w*\b/g, (w) => { const v = defined.get(w); return v === undefined || v === '' ? '0' : /^[\d\s+\-*/()<>=!&|.]+$/.test(v) ? `(${v})` : '1'; });
    e = e.replace(/(\d+)[uUlL]+\b/g, '$1');
    try { return !!Function(`return (${e});`)(); } catch { throw new CppError(line, `this #if condition is too complex for the simulator: ${expr.trim()}`); }
  };
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i], m = /^\s*#\s*(\w+)\s*(.*)$/.exec(raw), ln = i + 1;
    if (!m) { out.push(active() ? raw : ''); continue; }
    const [, dir, rest] = m;
    if (dir === 'ifdef' || dir === 'ifndef') { const on = defined.has(rest.trim().split(/\s/)[0]) === (dir === 'ifdef'); stack.push({ on, done: on }); out.push(''); continue; }
    if (dir === 'if') { const on = active() && evalIf(rest, ln); stack.push({ on, done: on }); out.push(''); continue; }
    if (dir === 'elif') { const f = stack[stack.length - 1]; if (!f) throw new CppError(ln, '#elif without #if.'); const outer = stack.slice(0, -1).every((x) => x.on); f.on = !f.done && outer && evalIf(rest, ln); f.done ||= f.on; out.push(''); continue; }
    if (dir === 'else') { const f = stack[stack.length - 1]; if (!f) throw new CppError(ln, '#else without #if.'); f.on = !f.done; f.done = true; out.push(''); continue; }
    if (dir === 'endif') { if (!stack.pop()) throw new CppError(ln, '#endif without #if.'); out.push(''); continue; }
    if (!active()) { out.push(''); continue; }
    if (dir === 'include') {
      const h = /[<"]([^>"]+)[>"]|__S(\d+)__/.exec(rest);
      libs.push({ name: h ? (h[1] ?? `#S${h[2]}`) : rest.trim(), line: ln }); out.push(''); continue;
    }
    if (dir === 'define') {
      const fm = /^(\w+)\(([^)]*)\)\s*(.*)$/.exec(rest);
      if (fm) { defined.set(fm[1], fm[3]); out.push(`const ${fm[1]} = (${fm[2]}) => /*MACRO*/(${fm[3].trim() || '0'})/*ENDMACRO*/;`); continue; }
      const dm = /^(\w+)\s*(.*)$/.exec(rest);
      if (!dm) throw new CppError(ln, '#define needs a name.');
      defined.set(dm[1], dm[2].trim());
      out.push(dm[2].trim() ? `const ${dm[1]} = ${dm[2].trim()};` : `const ${dm[1]} = 1;`); continue;
    }
    if (dir === 'undef') { defined.delete(rest.trim()); out.push(''); continue; }
    if (dir === 'error') throw new CppError(ln, `#error ${rest.trim()}`);
    out.push(''); // #pragma, #warning, #line …
  }
  if (stack.length) throw new CppError(lines.length, 'an #if, #ifdef or #ifndef is missing its #endif.');
  return { s: out.join('\n'), libs };
}

/* ---------- the translator ---------- */
/**
 * Translate a sketch. opts.board: { family: 'esp32' | 'uno' | 'mega' | 'pico', id }.
 * Returns { code, libs, names }, or throws CppError(line, message).
 */
export function translate(src, opts = {}) {
  const fam = opts.board?.family || 'esp32';
  const predefined = { ARDUINO: '10819', ...(fam === 'esp32' ? { ESP32: '1', ARDUINO_ARCH_ESP32: '1', ESP_PLATFORM: '1' } : fam === 'pico' ? { ARDUINO_ARCH_RP2040: '1', PICO_BOARD: '1' }
    : { __AVR__: '1', ARDUINO_ARCH_AVR: '1', ...(opts.board?.id === 'mega' ? { __AVR_ATmega2560__: '1', ARDUINO_AVR_MEGA2560: '1' } : { __AVR_ATmega328P__: '1', ARDUINO_AVR_UNO: '1' }) }) };

  // Lines ending in \ carry on: join them, then pad the lost line breaks back after the joined line.
  let text = src.replace(/\r/g, '').replace(/\t/g, '  ');
  text = text.replace(/\\\n((?:[^\n]*\\\n)*[^\n]*)/g, (m, rest) => rest.replace(/\\\n/g, ' ') + '\n'.repeat(nl(m)));

  const pendingThis = [], renames = [], pending = [];
  const masked = mask(text);
  let { s } = masked; const { strs, chars } = masked;
  const pre = preprocess(s, predefined); s = pre.s;

  // Libraries: supported, missing a part, network, or unknown.
  for (const lib of pre.libs) {
    if (lib.name.startsWith('#S')) { const n = strs[+lib.name.slice(2)]; lib.name = n; }
    const key = lib.name.replace(/\.h(pp)?$/, '').toLowerCase();
    if (SUPPORTED_LIBS.has(key) || key.startsWith('fonts/')) continue;
    if (NO_PART[key]) throw new CppError(lib.line, `${lib.name} needs ${NO_PART[key]}, which the bench does not have yet.`);
    if (NETWORK[key]) throw new CppError(lib.line, `${lib.name} uses ${NETWORK[key]}, which the simulator cannot connect to. Test networking on a real board.`);
    throw new CppError(lib.line, `the simulator does not know the ${lib.name} library.`);
  }

  // Constructs this translator cannot run: say so with the line.
  const refuse = (re, msg) => { const m = re.exec(s); if (m) throw new CppError(lineAt(s, m.index), msg); };
  refuse(/\bgoto\b/, 'goto is not supported in the simulator. Use a loop or a function instead.');
  refuse(/\btemplate\s*</, 'templates are not supported in the simulator.');
  refuse(/\bunion\b/, 'unions are not supported in the simulator.');
  refuse(/\bxTaskCreate(?:PinnedToCore)?\s*\(/, 'FreeRTOS tasks are not supported in the simulator: put the work in loop() instead.');
  refuse(/\[[^\]\n]*\]\s*\([^)\n]*\)\s*(?:mutable\s*)?(?:->\s*\w+\s*)?\{/, 'lambda functions ([](){ … }) are not supported in the simulator. Write a named function instead.');
  refuse(/\b(?:void|int|bool|float)\s*\(\s*\*\s*\w+\s*\)\s*\(/, 'function pointers are not supported in the simulator.');

  // Literals: drop C suffixes, Arduino's B01010101 binary, C octal.
  s = s.replace(/\b(0[xX][0-9a-fA-F]+|\d+)(?:[uU][lL]{0,2}|[lL]{1,2}[uU]?)\b/g, '$1');
  s = s.replace(/\b(\d+\.\d*|\.\d+|\d+(?:\.\d*)?[eE][-+]?\d+|\d+)[fF]\b/g, (m, n) => (/[.eE]/.test(n) ? n : `${n}.0`));
  s = s.replace(/(?<![\w.])B([01]{1,8})\b/g, '0b$1');
  s = s.replace(/(?<![\w.])0([0-7]+)\b(?!\.)/g, '0o$1');
  s = s.replace(/\b(PROGMEM|IRAM_ATTR|ICACHE_RAM_ATTR|DRAM_ATTR|RTC_DATA_ATTR|__attribute__\s*\(\([^)]*\)\))/g, (m) => ' '.repeat(m.length));
  s = s.replace(/\bNULL\b|\bnullptr\b/g, 'null');
  s = s.replace(/->/g, '.');
  // Adjacent string literals join, as in C.
  s = s.replace(/__S(\d+)__(\s+)__S(\d+)__/g, (m, a, ws, b) => { strs[+a] += strs[+b]; strs[+b] = ''; return `__S${a}__` + ws.replace(/[^\n]/g, '') + ' '; });

  /* ----- user types ----- */
  const userTypes = new Map(); // name -> { kind: 'enum' | 'struct' | 'class', fields: [], methods: Set }
  const aliases = new Map(); // typedef name -> type words
  for (const m of s.matchAll(/\b(?:enum(?:\s+(?:class|struct))?|struct|class)\s+(\w+)\s*(?::\s*[\w\s]+)?\{/g)) userTypes.set(m[1], { kind: /^enum/.test(m[0]) ? 'enum' : /^struct/.test(m[0]) ? 'struct' : 'class', fields: [], methods: new Set() });
  for (const m of s.matchAll(/\btypedef\s+(?:struct|enum)\s*\w*\s*\{/g)) {
    const end = close(s, s.indexOf('{', m.index)); const nm = /^\s*(\w+)/.exec(s.slice(end + 1));
    if (nm) userTypes.set(nm[1], { kind: /enum/.test(m[0]) ? 'enum' : 'struct', fields: [], methods: new Set() });
  }
  for (const m of s.matchAll(/\btypedef\s+([\w\s]+?)\s+(\w+)\s*;/g)) aliases.set(m[2], m[1].trim().split(/\s+/));
  for (const m of s.matchAll(/\busing\s+(\w+)\s*=\s*([\w\s]+?)\s*;/g)) aliases.set(m[1], m[2].trim().split(/\s+/));
  // typedef and using lines are only for the C compiler.
  s = s.replace(/\btypedef\s+(?!struct\b|enum\b|class\b)[\w\s]+?\s+\w+\s*;|\busing\s+\w+\s*=\s*[\w\s]+?\s*;|\busing\s+namespace\s+\w+\s*;/g, (m) => keep(m, ''));

  const typeNames = () => [...BASE_TYPES, ...userTypes.keys(), ...aliases.keys(), ...Object.keys(LIB_CLASSES)].sort((a, b) => b.length - a.length);
  const typeWord = () => `(?:${typeNames().map((t) => t.replace(/\W/g, '\\$&')).join('|')}|U8G2_\\w+|U8X8_\\w+)`;
  const TSPEC = () => `(?:(?:${QUALIFIERS.join('|')})\\s+)*${typeWord()}(?:\\s+${typeWord()})*`;
  const wordsOf = (spec) => spec.trim().split(/\s+/).flatMap((w) => aliases.get(w) || [w]);
  const infoOf = (spec) => {
    const words = wordsOf(spec.replace(/[*&]/g, ' '));
    const base = words.filter((w) => !['const', 'static', 'volatile', 'constexpr', 'register', 'extern', 'inline'].includes(w));
    const user = base.find((w) => userTypes.has(w));
    const lib = base.find((w) => LIB_CLASSES[w] || isU8g2(w));
    return { words, kind: user ? userTypes.get(user).kind : lib ? 'lib' : kindOf(words), user, lib, isConst: words.includes('const') || words.includes('constexpr'), isStatic: words.includes('static'), ptr: /\*/.test(spec), ref: /&/.test(spec) };
  };

  // What the maths passes need to know about each name.
  const vars = new Map(); // name -> Set of kinds
  const note = (name, kind) => { if (!vars.has(name)) vars.set(name, new Set()); vars.get(name).add(kind); };
  const kindIs = (name, test) => { const k = vars.get(name); return !!k && [...k].every(test); };
  const funcs = new Map(); // name -> return kind
  const methods = new Set();

  /* ----- enums ----- */
  s = s.replace(/\b(typedef\s+)?enum(\s+(?:class|struct))?\s*(\w*)\s*(?::\s*[\w\s]+?)?\s*\{([^{}]*)\}\s*(\w*)\s*;/g, (m, td, cls, name, body, after) => {
    const tname = td ? after : name;
    let v = -1; const items = [];
    for (const part of splitTop(body)) {
      const t = part.trim(); if (!t) continue;
      const [k, val] = t.split('=').map((x) => x.trim());
      v = val !== undefined ? val : typeof v === 'number' ? v + 1 : `(${v}) + 1`;
      items.push([k, v]);
    }
    const obj = items.map(([k, val]) => `${k}: ${val}`).join(', ');
    let out = tname ? `const ${tname} = Object.freeze({ ${obj} });` : '';
    if (!cls && items.length) out += ` const ${items.map(([k, val]) => `${k} = ${val}`).join(', ')};`;
    if (!td && after) out += ` let ${after} = 0;`;
    if (tname) { userTypes.set(tname, { kind: 'enum', fields: [], methods: new Set() }); }
    for (const [k] of items) note(k, 'int');
    return keep(m, out);
  });

  /* ----- structs and classes ----- */
  const classRe = /\b(typedef\s+)?(struct|class)\s*(\w*)\s*(?::\s*(?:public|private|protected)?\s*(\w+))?\s*\{/g;
  for (let m; (m = classRe.exec(s));) {
    const open = m.index + m[0].length - 1, end = close(s, open);
    if (end < 0) throw new CppError(lineAt(s, m.index), `this ${m[2]} is never closed.`);
    let after = /^\s*(\w*)\s*;/.exec(s.slice(end + 1));
    const name = m[1] ? after?.[1] : m[3];
    if (!name) throw new CppError(lineAt(s, m.index), `give this ${m[2]} a name.`);
    const T = userTypes.get(name) || { kind: m[2], fields: [], methods: new Set() }; userTypes.set(name, T); T.kind = m[2];
    const body = s.slice(open + 1, end);
    const js = classBody(name, m[4], body, T, lineAt(s, open));
    const tailLen = after ? after[0].length : 0;
    const orig = s.slice(m.index, end + 1 + tailLen);
    const extraVar = !m[1] && after?.[1] ? ` let ${after[1]} = new ${name}();` : '';
    s = s.slice(0, m.index) + keep(orig, js + extraVar) + s.slice(end + 1 + tailLen);
    classRe.lastIndex = m.index + 1;
  }

  /** A struct or class body as a JavaScript class. */
  function classBody(name, base, body, T, line0) {
    const items = []; let i = 0, d = 0, start = 0;
    for (; i < body.length; i++) {
      const c = body[i];
      if (c === '{') { if (d === 0) { const e = close(body, i); items.push(body.slice(start, e + 1)); i = e; start = e + 1; while (/[\s;]/.test(body[start] || '')) start++; i = start - 1; continue; } d++; }
      else if (c === '(') d++; else if (c === ')') d--;
      else if (c === ';' && d === 0) { items.push(body.slice(start, i + 1)); start = i + 1; }
    }
    if (body.slice(start).trim()) items.push(body.slice(start));
    const fields = [], members = [], ctors = [];
    const re = new RegExp(`^\\s*(?:(?:public|private|protected)\\s*:\\s*)*`);
    for (let raw of items) {
      const lead = re.exec(raw)[0]; let it = raw.slice(lead.length);
      const fn = new RegExp(`^((?:(?:static|virtual|inline|explicit)\\s+)*(?:${TSPEC()})?\\s*[*&]*\\s*)(~?\\w+)\\s*\\(([^]*?)\\)\\s*(?:const\\s*)?(?:override\\s*)?(:[^{]*)?\\{`).exec(it);
      if (fn) {
        const bodyStart = fn[0].length - 1, bodyEnd = close(it, bodyStart);
        const fnBody = it.slice(bodyStart + 1, bodyEnd);
        const params = paramList(fn[3], lineAt(s, 0));
        if (fn[2] === name || fn[2] === `~${name}`) { if (fn[2] === name) ctors.push({ params, init: fn[4] || '', body: fnBody, raw: lead + it }); else members.push({ raw: lead + it, js: '' }); continue; }
        T.methods.add(fn[2]); methods.add(fn[2]);
        const rk = infoOf(fn[1] || 'void').kind; funcs.set(fn[2], rk);
        members.push({ raw: lead + it, head: `async ${fn[2]}(${params}) {`, body: fnBody, method: true, isStatic: /\bstatic\b/.test(fn[1] || '') });
        continue;
      }
      const decl = new RegExp(`^(${TSPEC()})\\s*([*&]*)\\s*([^;]*);`).exec(it);
      if (decl) {
        const info = infoOf(decl[1] + decl[2]);
        for (const dcl of splitTop(decl[3])) {
          const dm = /^\s*([*&]*)\s*(\w+)\s*((?:\[[^\]]*\]\s*)*)\s*(?:=\s*([^]*)|\{([^]*)\})?\s*$/.exec(dcl);
          if (!dm) continue;
          fields.push({ name: dm[2], info: { ...info, ptr: info.ptr || !!dm[1] }, dims: [...dm[3].matchAll(/\[([^\]]*)\]/g)].map((x) => x[1].trim()), init: dm[4] ?? (dm[5] !== undefined ? `{${dm[5]}}` : undefined) });
          note(dm[2], info.ptr ? 'ptr' : info.kind);
        }
        members.push({ raw: lead + it, js: '' });
        continue;
      }
      members.push({ raw: lead + it, js: '' }); // prototypes of methods defined outside, friend declarations …
      const proto = /(\w+)\s*\([^)]*\)\s*(?:const\s*)?;\s*$/.exec(it); if (proto && proto[1] !== name) { T.methods.add(proto[1]); methods.add(proto[1]); }
    }
    T.fields = fields.map((f) => f.name);
    const memberNames = new Set([...T.fields, ...T.methods]);
    const thisify = (code) => code.replace(/(?<![\w.$])([A-Za-z_]\w*)\b(?!\s*:(?!:))/g, (w, id, off, all) => (memberNames.has(id) && !/\b(?:let|const|var)\s+$/.test(all.slice(Math.max(0, off - 10), off)) ? `this.${id}` : id));
    const defaults = fields.map((f) => `this.${f.name} = ${initValue(f.info, f.dims, f.init, true)};`).join(' ');
    let ctor = '';
    if (ctors.length) {
      const c = ctors[ctors.length - 1];
      const inits = c.init ? splitTop(c.init.replace(/^:/, '')).map((x) => { const im = /^\s*(\w+)\s*[({]([^]*)[)}]\s*$/.exec(x); return !im ? '' : im[1] === base ? `/*SUPER*/` : `this.${im[1]} = ${im[2]};`; }).join(' ') : '';
      const superCall = base ? (/\bbase\b/.test(c.init) || c.init.includes(base) ? `super(${(new RegExp(`${base}\\s*[({]([^]*?)[)}]`).exec(c.init) || [])[1] || ''});` : 'super();') : '';
      ctor = `constructor(${c.params}) { ${superCall} ${defaults} ${inits.replace('/*SUPER*/', '')} /*CTOR*/${thisify(c.body)}/*ENDCTOR*/ }`;
    } else ctor = `constructor(...__a) { ${base ? 'super(...__a);' : ''} ${defaults} if (this.__ctor) this.__ctor(...__a); }`;
    const agg = `static $(...v) { const o = new ${name}(); ${JSON.stringify(T.fields)}.forEach((k, i) => { if (i < v.length) o[k] = v[i]; }); return o; }`;
    const methodsJs = members.filter((x) => x.method).map((x) => `${x.isStatic ? 'static ' : ''}${x.head}${thisify(x.body)}}`).join(' ');
    return `class ${name}${base ? ` extends ${base}` : ''} { ${ctor} ${agg} ${methodsJs} }`;
  }

  /** C parameter list to JavaScript, noting each parameter's kind. Scalar references cannot work, so they are refused. */
  function paramList(p, line) {
    const t = p.trim(); if (!t || t === 'void') return '';
    return splitTop(t).map((x) => {
      const pm = new RegExp(`^\\s*(${TSPEC()})?\\s*([*&]*)\\s*(\\w+)?\\s*((?:\\[[^\\]]*\\]\\s*)*)(?:=\\s*([^]*))?$`).exec(x.trim());
      if (!pm || !pm[3]) return x.trim().split(/\s+/).pop().replace(/[*&[\]]/g, '');
      const info = infoOf((pm[1] || 'int') + pm[2]);
      if (pm[2].includes('&') && !info.user && !info.lib && !pm[4] && info.kind !== 'String') {
        throw new CppError(line, `"${x.trim()}": reference parameters to numbers are not supported in the simulator. Return the new value instead.`);
      }
      note(pm[3], pm[4] || info.ptr ? 'array' : info.kind);
      return pm[3] + (pm[5] !== undefined ? ` = ${pm[5].trim()}` : '');
    }).join(', ');
  }

  /* ----- functions ----- */
  // Methods defined outside their class: void Led::on() { … }
  s = s.replace(new RegExp(`(?<=^|[;{}]\\s*|\\n\\s*)((?:${TSPEC()})\\s*[*&]*\\s*)?(\\w+)::(~?\\w+)\\s*\\(([^()]*(?:\\([^()]*\\)[^()]*)*)\\)\\s*(?:const\\s*)?(:[^{;]*)?\\{`, 'g'), (m, ret, cls, meth, params, init, off) => {
    const T = userTypes.get(cls); if (!T) return m;
    const ps = paramList(params, lineAt(s, off));
    const memberNames = new Set([...T.fields, ...T.methods]);
    const bodyStart = off + m.length - 1, bodyEnd = close(s, bodyStart);
    pendingThis.push({ from: bodyStart, to: bodyEnd, names: memberNames });
    if (meth === cls) { const inits = init ? splitTop(init.replace(/^:/, '')).map((x) => { const im = /^\s*(\w+)\s*[({]([^]*)[)}]\s*$/.exec(x); return im ? `this.${im[1]} = ${im[2]};` : ''; }).join(' ') : ''; return keep(m, `${cls}.prototype.__ctor = function (${ps}) { ${inits} /*CTOR*/`); }
    T.methods.add(meth); methods.add(meth); funcs.set(meth, infoOf(ret || 'void').kind);
    return keep(m, `${cls}.prototype.${meth} = async function (${ps}) {`);
  });
  // this. for members inside out-of-class method bodies (done after, on the final text positions).

  const fnNames = [];
  // Function definitions: int add(int a, int b) { → async function add(a, b) {
  s = s.replace(new RegExp(`(?<=^|[;{}]\\s*|\\n\\s*)((?:(?:static|inline)\\s+)*(?:${TSPEC()})\\s*[*&]*\\s*)(\\w+)\\s*\\(([^()]*(?:\\([^()]*\\)[^()]*)*)\\)\\s*\\{`, 'g'), (m, ret, name, params, off) => {
    if (/^(if|for|while|switch|return|else|do)$/.test(name)) return m;
    fnNames.push(name); funcs.set(name, infoOf(ret).ptr ? 'ptr' : infoOf(ret).kind);
    return keep(m, `async function ${name}(${paramList(params, lineAt(s, off))}) {`);
  });
  // Prototypes (declarations without a body) go: they are only for the C compiler.
  s = s.replace(new RegExp(`(?<=^|[;}]\\s*|\\n\\s*)(?:(?:static|inline|extern)\\s+)*(?:${TSPEC()})\\s*[*&]*\\s*(\\w+)\\s*\\(([^()]*)\\)\\s*;`, 'g'), (m, name, params) => {
    // Every parameter must start with a type; otherwise it is an object with constructor arguments: DHT dht(4, DHT11).
    if (params.trim() && params.trim() !== 'void') {
      const startsWithType = new RegExp(`^\\s*(?:(?:const|volatile|unsigned|signed|struct)\\s+)*(?:${typeNames().map((t) => t.replace(/\W/g, '\\$&')).join('|')})(?![\\w])`);
      if (!splitTop(params).every((x) => startsWithType.test(x))) return m;
    }
    funcs.set(name, funcs.get(name) || 'unknown');
    return keep(m, '');
  });

  // Static locals keep their value between calls: move each to a global with its own name.
  s = hoistStatics(s);
  function hoistStatics(t) {
    const re = /async function (\w+)\([^)]*\)\s*\{/g; let out = t, shift = 0;
    for (const m of t.matchAll(re)) {
      const open = m.index + m[0].length - 1 + shift, end = close(out, open);
      let body = out.slice(open + 1, end); const hoisted = [];
      body = body.replace(new RegExp(`\\bstatic\\s+((?:(?:const|volatile)\\s+)*${typeWord()}(?:\\s+${typeWord()})*)\\s*([*&]*)\\s*(\\w+)([^;]*);`, 'g'), (sm, type, ptr, nm, rest) => {
        const g = `__st_${m[1]}_${nm}`; hoisted.push(`static ${type} ${ptr}${g}${rest};`); body = body; renames.push([nm, g]); return keep(sm, '');
      });
      if (!hoisted.length) continue;
      const renamesNow = renames.splice(0);
      for (const [a, b] of renamesNow) body = body.replace(new RegExp(`(?<![\\w.])${a}\\b`, 'g'), b);
      const before = out.slice(0, m.index + shift), header = out.slice(m.index + shift, open + 1);
      const ins = hoisted.join(' ') + ' ';
      out = before + ins + header + body + out.slice(end);
      shift += ins.length + (body.length - (end - open - 1));
    }
    return out;
  }

  /* ----- declarations ----- */
  // Range-based for: for (int x : arr)
  s = s.replace(new RegExp(`\\bfor\\s*\\(\\s*(?:${TSPEC()})\\s*[*&]*\\s*(\\w+)\\s*:(?!:)`, 'g'), (m, nm) => `for (let ${nm} of `);
  s = declarations(s);

  function declarations(t) {
    const re = new RegExp(`(?<=^|[;{}]|\\bfor\\s*\\(|\\n|:(?!:))(\\s*)(${TSPEC()})(\\s*[*&]+\\s*|\\s+)(?=[A-Za-z_]\\w*\\s*(?:=|;|,|\\[|\\(|\\{))`, 'g');
    let out = '', last = 0;
    for (let m; (m = re.exec(t));) {
      const specStart = m.index + m[1].length;
      if (/^(?:return|else|case|goto|delete|new|throw)$/.test(m[2])) continue;
      if (/async function\s*$|\.\s*$/.test(t.slice(Math.max(0, m.index - 20), m.index))) continue;
      // The statement runs to its ; (in a for header, to the first ;).
      let j = specStart + m[2].length + m[3].length, d = 0;
      for (; j < t.length; j++) { const c = t[j]; if ('([{'.includes(c)) d++; else if (')]}'.includes(c)) { if (d === 0) break; d--; } else if (c === ';' && d === 0) break; }
      const declText = t.slice(j0(m), j);
      function j0(mm) { return mm.index + mm[1].length + mm[2].length + mm[3].length; }
      const info = infoOf(m[2] + m[3]);
      if (info.kind === 'void' && !info.ptr) continue;
      const repl = declare(info, declText, lineAt(t, m.index));
      if (repl === null) continue;
      out += t.slice(last, specStart) + keep(t.slice(specStart, j), repl);
      last = j; re.lastIndex = j;
    }
    return out + t.slice(last);
  }

  /** One declaration statement (after its type) as JavaScript. */
  function declare(info, list, line) {
    const parts = splitTop(list), decls = [];
    for (const p of parts) {
      const dm = /^\s*([*&]*)\s*(\w+)\s*((?:\[[^\]]*\]\s*)*)\s*(?:(=)\s*([^]*)|\(([^]*)\)|\{([^]*)\})?\s*$/.exec(p);
      if (!dm) return null;
      const [, stars, name, dimText, eq, init, ctorArgs, brace] = dm;
      const dims = [...dimText.matchAll(/\[([^\]]*)\]/g)].map((x) => x[1].trim());
      const inf = { ...info, ptr: info.ptr || stars.includes('*') };
      note(name, dims.length ? (inf.kind === 'char' || (inf.kind === 'char' && inf.ptr) ? 'cstr' : 'array') : inf.ptr && inf.kind === 'char' ? 'cstr' : inf.ptr ? 'ptr' : inf.kind);
      if (dims.length) note(`${name}[]`, inf.kind);
      const initText = eq ? init : brace !== undefined ? `{${brace}}` : undefined;
      decls.push(`${name} = ${ctorArgs !== undefined ? ctorValue(inf, ctorArgs, line) : initValue(inf, dims, initText, false, line)}`);
    }
    const kw = info.isConst && !info.ptr ? 'const' : 'let';
    return `${kw} ${decls.join(', ')}`;
  }

  function ctorValue(info, args, line) {
    if (info.lib) return isU8g2(info.lib) ? `__u8g2(${JSON.stringify(info.lib)})` : LIB_CLASSES[info.lib](args);
    if (info.user) return `new ${info.user}(${args})`;
    if (info.kind === 'String') return `String(${args})`;
    if (INT_KINDS.has(info.kind) || info.kind === 'float' || info.kind === 'bool') return conv(info, args);
    throw new CppError(line, 'this declaration is not supported in the simulator.');
  }
  function conv(info, v) {
    if (info.kind === 'float' || info.kind === 'auto') return v;
    if (info.kind === 'String') return `String(${v})`;
    if (info.kind === 'bool') return /^\s*(true|false)\s*$/.test(v) ? v.trim() : `__c("bool", ${v})`;
    if (INT_KINDS.has(info.kind)) {
      const lit = /^\s*(-?)\s*(0[xX][\da-fA-F]+|0[bB][01]+|0[oO][0-7]+|\d+)\s*$/.exec(v);
      if (lit) { const n = Number(lit[2]) * (lit[1] ? -1 : 1), R = { uint8: [0, 255], int8: [-128, 127], char: [-128, 127], int16: [-32768, 32767], uint16: [0, 65535] }[info.kind] || (info.kind.startsWith('u') ? [0, 4294967295] : [-2147483648, 2147483647]); if (n >= R[0] && n <= R[1]) return v.trim(); }
      return `__c(${JSON.stringify(info.kind)}, ${v})`;
    }
    return v;
  }
  /** The starting value for a declaration: C defaults to 0, arrays get filled, char strings become buffers. */
  function initValue(info, dims, init, inClass, line) {
    const zero = info.user ? (userTypes.get(info.user).kind === 'enum' ? '0' : `new ${info.user}()`) : info.kind === 'String' ? '""' : info.kind === 'bool' ? 'false' : info.lib ? (isU8g2(info.lib) ? `__u8g2(${JSON.stringify(info.lib)})` : LIB_CLASSES[info.lib]('')) : info.ptr ? 'null' : '0';
    if (info.kind === 'char' && (dims.length || info.ptr)) {
      // char text[20]; char msg[] = "hi"; const char* name = "Bob"; const char* names[] = { … };
      if (info.ptr && dims.length) return init !== undefined ? arrayLit(init, (e) => `__cbuf(0, ${e.trim()})`) : `__arr([${dims.join(', ')}], () => null)`;
      if (dims.length > 1) return init !== undefined ? arrayLit(init, (e) => `__cbuf(${dims[dims.length - 1] || 0}, ${e.trim()})`) : `__arr([${dims.slice(0, -1).join(', ')}], () => __cbuf(${dims[dims.length - 1]}))`;
      if (init === undefined) return info.ptr ? 'null' : `__cbuf(${dims[0] || 0})`;
      const it = init.trim();
      if (it.startsWith('{')) return `__cbuf(${dims[0] || 0}, [${it.slice(1, -1)}])`;
      return info.ptr && !/^__S\d+__$/.test(it) ? it : `__cbuf(${dims[0] || 0}, ${it})`;
    }
    if (dims.length) {
      const fill = info.user && userTypes.get(info.user).kind !== 'enum' ? `() => new ${info.user}()` : `() => ${zero}`;
      if (init === undefined) return `__arr([${dims.map((x) => x || 0).join(', ')}], ${fill})`;
      const each = info.user && userTypes.get(info.user).kind !== 'enum' ? (e) => (e.trim().startsWith('{') ? `${info.user}.$(${e.trim().slice(1, -1)})` : e.trim()) : (e) => conv(info, e.trim());
      return `__pad(${arrayLit(init, each, !!(info.user && userTypes.get(info.user).kind !== 'enum'))}, [${dims.map((x) => x || 0).join(', ')}], ${fill})`;
    }
    if (init === undefined) return zero;
    const it = init.trim();
    if (info.user && userTypes.get(info.user).kind !== 'enum') {
      if (it.startsWith('{')) return `${info.user}.$(${it.slice(1, -1)})`;
      const cm = new RegExp(`^${info.user}\\s*\\(([^]*)\\)$`).exec(it); if (cm) return `new ${info.user}(${cm[1]})`;
      return `__copy(${it})`;
    }
    if (it.startsWith('{') && !info.user) return conv(info, it.slice(1, -1) || '0');
    return conv(info, it);
  }
  /** {1, {2, 3}} as nested JavaScript arrays, converting each leaf. */
  function arrayLit(init, leaf, leafIsBrace = false) {
    const t = init.trim();
    if (!t.startsWith('{')) return t;
    const inner = t.slice(1, close(t, 0)).trim();
    const items = splitTop(inner).filter((x) => x.trim());
    if (leafIsBrace && items.length && items.every((x) => x.trim().startsWith('{')) && !items.some((x) => x.trim().slice(1).trim().startsWith('{'))) return `[${items.map(leaf).join(', ')}]`;
    return `[${items.map((x) => (x.trim().startsWith('{') && !leafIsBrace ? arrayLit(x, leaf) : leaf(x))).join(', ')}]`;
  }

  /* ----- out-param calls and pointers ----- */
  s = s.replace(/([\w.]+)\.getTextBounds\s*\(([^;]*?),\s*&\s*(\w+)\s*,\s*&\s*(\w+)\s*,\s*&\s*(\w+)\s*,\s*&\s*(\w+)\s*\)\s*;/g, (m, o, a, x1, y1, w, h) => keep(m, `[${x1}, ${y1}, ${w}, ${h}] = ${o}.getTextBounds(${a});`));
  s = s.replace(/\bEEPROM\s*\.\s*get\s*\(([^,;]+),\s*(\w+(?:\.\w+|\[[^\]]+\])*)\s*\)\s*;/g, (m, a, v) => keep(m, `${v} = EEPROM.get(${a}, ${v});`));
  s = s.replace(/(?<=[(,=]\s*|\breturn\s+)&\s*(?=[A-Za-z_])/g, '');
  s = s.replace(/\bpgm_read_(?:byte|word|dword|float|ptr)(?:_near|_far)?\s*\(\s*(\w+)\s*\+\s*([^)]+)\)/g, '$1[$2]');
  s = s.replace(/\bpgm_read_(?:byte|word|dword|float|ptr)(?:_near|_far)?\s*\(/g, '(');
  s = s.replace(/\b(?:PSTR|F)\s*\(\s*(__S\d+__)\s*\)/g, '$1');
  s = s.replace(/\bsizeof\s*\(\s*(\w+)\s*\)\s*\/\s*sizeof\s*\(\s*(?:\1\s*\[\s*0\s*\]|\*\s*\1|[\w\s]+)\s*\)/g, '$1.length');
  s = s.replace(/\bsizeof\s*\(\s*([A-Za-z_][\w\s]*?)\s*\)/g, (m, x) => (kindOf(wordsOf(x)) || userTypes.has(x) ? `__sizeof(${JSON.stringify(x)})` : `__sizeof(${x})`));
  s = s.replace(/(\w+)::(\w+)/g, '$1.$2');
  s = s.replace(/\b(u8g2_font_\w+|u8x8_font_\w+)\b/g, '"$1"');
  s = s.replace(/(?<=^|[;{}]|\n)(\s*)(bitSet|bitClear|bitWrite)\s*\(\s*([\w.]+(?:\[[^\]]+\])?)\s*,([^;]*)\)\s*;/g, '$1$3 = __$2($3,$4);');

  /* ----- casts ----- */
  const castKinds = (spec) => { const k = kindOf(wordsOf(spec)); return k; };
  // (int)x, (float)(a + b), (unsigned long)millis()
  s = s.replace(new RegExp(`\\(\\s*(${TSPEC()})\\s*\\)\\s*`, 'g'), (m, spec, off, all) => {
    const k = castKinds(spec);
    // A cast to an enum is an int; a cast to a struct or class changes nothing.
    if (!k) { const u = userTypes.get(spec.trim()); if (u) return u.kind === 'enum' ? '__c$int(' : ''; return m; }
    if (k === 'void') return m;
    return k === 'float' ? '__f$(' : k === 'String' ? '__S$(' : `__c$${k}(`;
  });
  s = closeCasts(s);
  // int(x), byte(x), float(x), char(x)
  s = s.replace(/(?<![\w.$])(int|long|byte|word|char|float|double|bool|boolean|uint8_t|uint16_t|uint32_t|int8_t|int16_t|int32_t|unsigned)\s*\(/g, (m, t) => {
    const k = kindOf([t]); return k === 'float' ? '__f(' : `__c(${JSON.stringify(k)}, `;
  });

  /** A C-style cast applies to the operand that follows it: wrap that operand. */
  function closeCasts(t) {
    let i;
    while ((i = t.search(/__(?:c\$\w+|f\$|S\$)\(/)) >= 0) {
      const head = /__(c\$(\w+)|f\$|S\$)\(/.exec(t.slice(i));
      let j = i + head[0].length, k = j;
      while (t[k] === ' ') k++;
      let e = operandEnd(t, k);
      const operand = t.slice(j, e);
      const fn = head[1].startsWith('c$') ? `__c(${JSON.stringify(head[2])}, ` : head[1] === 'f$' ? '__f(' : 'String(';
      t = t.slice(0, i) + fn + operand + ')' + t.slice(e);
    }
    return t;
  }
  /** End of a primary expression: a name with its .members, [index] and (call), a number, or a ( group ). Unary - and ! are included. */
  function operandEnd(t, k) {
    while (t[k] === '-' || t[k] === '!' || t[k] === '~' || t[k] === '+') k++;
    if (t[k] === '(') { k = close(t, k) + 1; }
    else { const m = /^(?:__[CS]\d+__|[\w$]+(?:\.\d+)?)/.exec(t.slice(k)); k += m ? m[0].length : 0; }
    for (;;) {
      if (t[k] === '[') { k = close(t, k) + 1; continue; }
      if (t[k] === '(') { k = close(t, k) + 1; continue; }
      const mm = /^\.\s*[A-Za-z_]\w*/.exec(t.slice(k)); if (mm) { k += mm[0].length; continue; }
      break;
    }
    return k;
  }
  /** Start of the primary expression that ends just before index e. */
  function operandStart(t, e) {
    let k = e;
    while (k > 0 && t[k - 1] === ' ') k--;
    for (;;) {
      const c = t[k - 1];
      if (c === ')' || c === ']') { let d = 0, j = k - 1; for (; j >= 0; j--) { if (t[j] === ')' || t[j] === ']') d++; else if (t[j] === '(' || t[j] === '[') { d--; if (d === 0) break; } } k = j; const w = /[\w$.]+$/.exec(t.slice(0, k)); if (w && !/^\d/.test(w[0])) k -= w[0].length; else if (w && /^\d/.test(w[0])) break; continue; }
      const w = /[\w$]+(?:\.[\w$]+)*$/.exec(t.slice(0, k)); if (w) { k -= w[0].length; if (t[k - 1] === '.') { k--; continue; } }
      break;
    }
    return k;
  }

  /* ----- integer maths ----- */
  const INT_FUNCS = new Set(['millis', 'micros', 'analogRead', 'digitalRead', 'map', 'random', 'strlen', 'atoi', 'atol', 'pulseIn', 'pulseInLong', '__idiv', 'bitRead', 'bit', 'highByte',
    'lowByte', 'parseInt', 'read', 'available', 'peek', 'indexOf', 'lastIndexOf', 'toInt', 'compareTo', 'strcmp', 'strncmp', 'analogReadMilliVolts', 'touchRead', 'ping_cm', 'ping_in', 'ping',
    'getCursorX', 'getCursorY', 'width', 'height', 'getStrWidth', 'readBytes', 'readBytesUntil', 'esp_random', 'digitalPinToInterrupt', 'charAt', '__cc', 'getInt', 'getUInt', 'getLong', 'getUChar', 'getShort', '__sizeof', 'abs']);
  const NEUTRAL = new Set(['min', 'max', 'constrain', 'abs', 'sq']);
  const FLOAT_FUNCS = new Set(['sqrt', 'pow', 'sin', 'cos', 'tan', 'asin', 'acos', 'atan', 'atan2', 'exp', 'log', 'log10', 'fabs', 'fmod', 'floor', 'ceil', 'round', 'toFloat', 'atof',
    'readTemperature', 'readHumidity', 'computeHeatIndex', 'radians', 'degrees', 'parseFloat', 'temperatureRead', 'getFloat', 'getDouble', '__f', 'hypot', 'cbrt', 'trunc', 'fmax', 'fmin']);
  const isIntName = (n) => kindIs(n, (k) => INT_KINDS.has(k) || k === 'bool');
  const isFloatName = (n) => kindIs(n, (k) => k === 'float');
  /** Is this expression an integer in C? Unknown names count as not. */
  function isInt(e) {
    e = e.trim();
    if (!e) return false;
    if (/__S\d+__/.test(e)) return false;
    if (/^\(([^]*)\)$/.test(e) && close(e, 0) === e.length - 1) return isInt(e.slice(1, -1));
    const tok = e.match(/__c\("(\w+)",|__C\d+__|[A-Za-z_$][\w$]*(?:\s*\.\s*[A-Za-z_]\w*)*\s*\(?|\d+\.\d*|\.\d+|\d+[eE][-+]?\d+|0[xXbBoO][\da-fA-F]+|\d+|\S/g) || [];
    for (let i = 0; i < tok.length; i++) {
      const t = tok[i];
      if (/^__c\("/.test(t)) { const k = /"(\w+)"/.exec(t)[1]; if (!INT_KINDS.has(k) && k !== 'bool') return false; let d = 1; while (++i < tok.length && d) { if (tok[i] === '(' || tok[i].endsWith('(')) d++; else if (tok[i] === ')') d--; } i--; continue; }
      if (/^__C\d+__$/.test(t)) continue;
      if (/^(\d+\.\d*|\.\d+|\d+[eE])/.test(t)) return false;
      if (/^\d|^0[xXbBoO]/.test(t)) continue;
      if (/^[A-Za-z_$]/.test(t)) {
        const call = t.endsWith('('), name = t.replace(/\s*\($/, '').split(/\s*\.\s*/).pop();
        if (call) {
          if (FLOAT_FUNCS.has(name)) return false;
          if (INT_FUNCS.has(name) || ['int', 'int16', 'uint16', 'int32', 'uint', 'uint32', 'uint8', 'int8', 'char', 'bool'].includes(funcs.get(name))) { let d = 1; while (++i < tok.length && d) { if (tok[i] === '(' || tok[i].endsWith('(')) d++; else if (tok[i] === ')') d--; } i--; continue; }
          if (NEUTRAL.has(name)) continue; // its arguments decide
          return false;
        }
        if (name === 'length' || name === 'true' || name === 'false' || name === 'HIGH' || name === 'LOW') continue;
        const base = t.split(/\s*\.\s*/)[0];
        if (t.includes('.')) { const owner = vars.get(base); if (owner && [...owner].every((k) => userTypes.has(k) || k === 'struct' || k === 'class')) return false; }
        if (isIntName(name) || (tok[i + 1] === '[' && kindIs(`${name}[]`, (k) => INT_KINDS.has(k)))) { if (tok[i + 1] === '[') { let d = 0; do { if (tok[i + 1] === '[') d++; else if (tok[i + 1] === ']') d--; i++; } while (d > 0 && i < tok.length - 1); } continue; }
        if (/^[A-Z][A-Z0-9_]*$/.test(name) && constants.has(name)) continue;
        return false;
      }
      if ('+-*%&|^~<>!=()?:,'.includes(t)) continue;
      if (t === '/') return false;
      return false;
    }
    return true;
  }
  // #define and const values that are whole numbers count as integers.
  const constants = new Set();
  for (const m of s.matchAll(/\bconst\s+(\w+)\s*=\s*(-?(?:0[xXbBoO][\da-fA-F]+|\d+))\s*;/g)) constants.add(m[1]);
  for (const m of s.matchAll(/\bconst\s+(\w+)\s*=\s*([^;=]+);/g)) if (!constants.has(m[1]) && isInt(m[2]) && !/__S\d/.test(m[2])) constants.add(m[1]);

  // a / b with two integers is integer division: 7 / 2 is 3.
  s = s.replace(/\/(?!=)/g, '∕');
  for (let guard = 0; guard < 5000; guard++) {
    const i = s.indexOf('∕'); if (i < 0) break;
    const a = operandStart(s, i), L = s.slice(a, i);
    let k = i + 1; while (s[k] === ' ') k++;
    const e = operandEnd(s, k), R = s.slice(k, e);
    if (L.trim() && R.trim() && isInt(L) && isInt(R)) s = s.slice(0, a) + `__idiv(${L.trim()}, ${R})` + s.slice(e);
    else s = s.slice(0, i) + '⁄' + s.slice(i + 1);
  }
  s = s.replace(/⁄/g, '/');

  // Assignments to narrow or integer variables wrap like C: byte b = 255; b++ is 0, x = 7.9 stores 7.
  const NARROW = (k) => ['uint8', 'int8', 'char', 'int16', 'uint16'].includes(k) || (k === 'int' && fam !== 'esp32' && fam !== 'pico') || (k === 'uint' && fam !== 'esp32' && fam !== 'pico');
  const kindOfName = (n) => { const k = vars.get(n); return k && k.size === 1 ? [...k][0] : null; };
  s = s.replace(/(?<=^|[;{}(]|\n|\bfor\s*\([^;]*;[^;]*;)(\s*)(\+\+|--)?([A-Za-z_]\w*)(\[[^\]]+\])?\s*(\+\+|--)?\s*(?=[;)])/g, (m, ws, pre, name, idx, post) => {
    const op = pre || post; if (!op) return m;
    const k = idx ? (kindIs(`${name}[]`, () => true) ? [...vars.get(`${name}[]`)][0] : null) : kindOfName(name);
    if (!k || !NARROW(k) || /\bfor\s*\($/.test(m)) return m;
    const target = name + (idx || '');
    return `${ws}${target} = __c(${JSON.stringify(k)}, ${target} ${op[0]} 1)`;
  });
  s = s.replace(/(?<=^|[;{}]|\n|\)\s*)(\s*)([A-Za-z_]\w*)((?:\[[^\]]+\])*)\s*([+\-*%&|^]|<<|>>|∕|\/)?=(?!=)([^;{}]*);/g, (m, ws, name, idx, op, rhs) => {
    let bal = 0; for (const ch of rhs) { if (ch === '(' || ch === '[') bal++; else if (ch === ')' || ch === ']') { bal--; if (bal < 0) return m; } } if (bal) return m;
    const k = idx ? (vars.get(`${name}[]`)?.size === 1 ? [...vars.get(`${name}[]`)][0] : null) : kindOfName(name);
    if (!k || !INT_KINDS.has(k)) return m;
    const target = name + idx;
    if (!op && isInt(rhs) && !NARROW(k) && k !== 'uint32' && k !== 'uint') return m;
    if (op === '/' || op === '∕') return `${ws}${target} = __c(${JSON.stringify(k)}, __idiv(${target}, (${rhs.trim()})));`;
    return `${ws}${target} = __c(${JSON.stringify(k)}, ${op ? `${target} ${op} (${rhs.trim()})` : rhs.trim()});`;
  });

  /* ----- text and chars ----- */
  const stringish = (e) => /__S\d+__/.test(e) || [...e.matchAll(/(?<![\w.])([A-Za-z_]\w*)(?![\w(])/g)].some((m) => kindIs(m[1], (k) => k === 'String' || k === 'cstr')) || /\bString\s*\(/.test(e);
  const charVar = (e) => { const t = e.trim(); return (/^[A-Za-z_]\w*$/.test(t) && kindIs(t, (k) => k === 'char')) || /^__c\("char",/.test(t) || (/^(\w+)\[[^\]]+\]$/.test(t) && kindIs(`${/^(\w+)/.exec(t)[1]}[]`, (k) => k === 'char')); };
  const floatExpr = (e) => {
    if (/__S\d+__/.test(e) || /^\s*[\w.]+\s*$/.test(e) && !/\./.test(e) && !isFloatName(e.trim())) return /^\s*(\d+\.\d*|\.\d+)\s*$/.test(e);
    if (/(?<![\w.])(\d+\.\d*|\.\d+)/.test(e)) return true;
    if (/__f\(/.test(e)) return true;
    for (const m of e.matchAll(/(?<![\w.])([A-Za-z_]\w*)\s*(\()?/g)) { if (m[2] && FLOAT_FUNCS.has(m[1])) return true; if (!m[2] && isFloatName(m[1])) return true; }
    for (const m of e.matchAll(/\.\s*([A-Za-z_]\w*)\s*\(/g)) if (FLOAT_FUNCS.has(m[1])) return true;
    return false;
  };
  // Arguments to print, println, write and String(): chars print as letters, floats with their decimals.
  s = s.replace(/\.(print|println|write)\s*\(/g, (m, f, off) => m + '\u0001');
  s = s.replace(/\u0001/g, () => '');
  for (const m of [...s.matchAll(/\.(print|println|write)\s*\(|(?<![\w.$])String\s*\(/g)].reverse()) {
    const open = m.index + m[0].length - 1, end = close(s, open); if (end < 0) continue;
    const args = splitTop(s.slice(open + 1, end));
    if (!args[0].trim()) continue;
    let a0 = args[0];
    const t = a0.trim();
    if (/^__C\d+__$/.test(t)) a0 = a0.replace(/__C(\d+)__/, '__CS$1__');
    else if (charVar(t)) a0 = a0.replace(t, `__chr(${t})`);
    else if (/^__cc\(/.test(t)) a0 = a0.replace(t, `__chr(${t})`);
    else if (args.length === 1 && floatExpr(t) && !isInt(t)) a0 = a0.replace(t, `__F(${t})`);
    else if (args.length === 2 && floatExpr(t) && m[1] !== 'write') a0 = a0.replace(t, `__F(${t})`);
    args[0] = a0;
    s = s.slice(0, open + 1) + args.join(',') + s.slice(end);
  }
  // Text joined with +: a char joins as a letter. Method arguments of String functions take chars as text.
  s = s.replace(/(?<=^|[;{}]|\n)([^;{}\n]*);/g, (stmt) => {
    if (!/\+/.test(stmt) || !stringish(stmt)) return stmt;
    // A float joined into text keeps two decimals, as Arduino's String does.
    return stmt.replace(/__C(\d+)__/g, '__CS$1__').replace(/(?<![\w.])([A-Za-z_]\w*)(?=\s*(?:[+;),]|$))/g, (w, _a, off, all) => {
      if (kindIs(w, (k) => k === 'char')) return `__chr(${w})`;
      if (isFloatName(w) && /\+=?\s*$/.test(all.slice(Math.max(0, off - 4), off))) return `__F(${w})`;
      return w;
    });
  });
  for (const m of [...s.matchAll(/\.(indexOf|lastIndexOf|startsWith|endsWith|replace|setCharAt|concat|equals|equalsIgnoreCase|remove|split|includes)\s*\(/g)].reverse()) {
    const open = m.index + m[0].length - 1, end = close(s, open); if (end < 0) continue;
    s = s.slice(0, open) + s.slice(open, end).replace(/__C(\d+)__/g, '__CS$1__').replace(/(?<![\w.])([A-Za-z_]\w*)(?=\s*[,)]|\s*$)/g, (w) => (kindIs(w, (k) => k === 'char') ? `__chr(${w})` : w)) + s.slice(end);
  }
  // A String's characters compare as numbers, like a C char: s[0] == 'A', s.charAt(i) - '0'.
  s = s.replace(/(?<![\w.])([A-Za-z_]\w*)\s*\[([^\]]+)\](?!\s*=(?!=))/g, (m, n, i) => (kindIs(n, (k) => k === 'String') ? `__cc(${n}[${i}])` : m));
  s = s.replace(/(?<![\w.])([A-Za-z_]\w*)\.charAt\s*\(/g, (m, n) => (kindIs(n, (k) => k === 'String') ? `__ccat(${n}, ` : m));
  // Arduino String methods that change the string in place.
  s = s.replace(/(?<=^|[;{}]|\n)(\s*)([\w.]+(?:\[[^\]]+\])?)\.(toUpperCase|toLowerCase|trim)\s*\(\s*\)\s*;/g, '$1$2 = $2.$3();');
  s = s.replace(/(?<=^|[;{}]|\n)(\s*)([\w.]+(?:\[[^\]]+\])?)\.(replace|remove|setCharAt|concat)\s*\(([^;]*)\)\s*;/g, '$1$2 = __s_$3($2, $4);');
  s = s.replace(/\.length\s*\(\s*\)/g, '.length');
  s = s.replace(/\bswitch\s*\(/g, 'switch (+');

  /* ----- calls that wait: delay, user functions and methods ----- */
  const asyncNames = ['delay', 'delayMicroseconds', 'pulseIn', 'pulseInLong', 'yield', 'vTaskDelay', ...fnNames];
  // Library calls that take real time on the board (sending a display frame) wait too.
  for (const m of ['display', 'sendBuffer', 'nextPage']) methods.add(m);
  s = s.replace(new RegExp(`(?<![\\w.$])(?<!function\\s+)(${asyncNames.join('|')})\\s*\\(`, 'g'), 'await $1(');
  if (methods.size) {
    for (const m of [...s.matchAll(new RegExp(`\\.(${[...methods].join('|')})\\s*\\(`, 'g'))].reverse()) {
      const a = operandStart(s, m.index);
      if (/prototype\s*$/.test(s.slice(0, m.index)) || /async\s+$/.test(s.slice(0, a))) continue;
      s = s.slice(0, a) + 'await ' + s.slice(a);
    }
  }
  // Constructors and macros cannot wait: they run straight through.
  s = s.replace(/\/\*CTOR\*\/([^]*?)\/\*ENDCTOR\*\//g, (m, b) => b.replace(/\bawait\s+/g, ''));
  s = s.replace(/\/\*MACRO\*\/([^]*?)\/\*ENDMACRO\*\//g, (m, b) => b.replace(/\bawait\s+/g, ''));
  s = s.replace(/\/\*CTOR\*\//g, '');

  /* ----- loops never freeze the page ----- */
  s = loops(s);
  function loops(t) {
    const re = /\b(while|for)\s*\(|\bdo\b(?=\s*\{|\s+\w)/g; let out = t;
    const marks = [];
    for (const m of t.matchAll(re)) marks.push(m);
    for (const m of marks.reverse()) {
      let bodyStart;
      if (m[1]) { const p = m.index + m[0].length - 1, q = close(out, p); if (q < 0) continue; bodyStart = q + 1; }
      else bodyStart = m.index + 2;
      // A do … while's closing while has no body of its own.
      if (m[1] === 'while' && /\}\s*$/.test(out.slice(0, m.index)) && isDoTail(out, m.index)) continue;
      let k = bodyStart; while (/\s/.test(out[k])) k++;
      if (out[k] === '{') out = out.slice(0, k + 1) + ' await __tick();' + out.slice(k + 1);
      else if (out[k] === ';') out = out.slice(0, k) + '{ await __tick(); }' + out.slice(k + 1);
      else { const e = stmtEnd(out, k); out = out.slice(0, k) + '{ await __tick(); ' + out.slice(k, e) + ' }' + out.slice(e); }
    }
    return out;
  }
  function isDoTail(t, i) {
    let j = t.lastIndexOf('}', i); let d = 0, k = j;
    for (; k >= 0; k--) { if (t[k] === '}') d++; else if (t[k] === '{') { d--; if (d === 0) break; } }
    return /\bdo\s*$/.test(t.slice(0, k));
  }

  // this. inside methods written outside their class.
  if (pendingThis.length) {
    for (const p of pendingThis) {
      const re = new RegExp(`\\b(${[...p.names].join('|')})\\b`, 'g');
      s = s.replace(/__ctor = function \(([^)]*)\) \{|\.prototype\.(\w+) = async function \(([^)]*)\) \{/g, (m) => m);
      const idx = s.indexOf(`prototype`); if (idx < 0) break;
      s = s.replace(/(\w+)\.prototype\.(\w+) = (async )?function \(([^)]*)\) \{/g, (m, cls, meth, as, ps, off) => {
        const T = userTypes.get(cls); if (!T) return m;
        const open = off + m.length - 1, end = close(s, open);
        const names = new Set([...T.fields, ...T.methods]);
        const body = s.slice(open + 1, end).replace(/(?<![\w.$])([A-Za-z_]\w*)\b(?!\s*:(?!:))/g, (w) => (names.has(w) && !ps.split(/\s*,\s*/).includes(w) ? `this.${w}` : w));
        pending.push([open + 1, end, body]);
        return m;
      });
      for (const [a, b, body] of pending.reverse()) s = s.slice(0, a) + body + s.slice(b);
      pending.length = 0;
      break;
    }
  }

  /* ----- put strings and chars back ----- */
  s = s.replace(/__S(\d+)__/g, (m, i) => `"${strs[+i]}"`);
  s = s.replace(/__CS(\d+)__/g, (m, i) => `"${chars[+i]}"`);
  s = s.replace(/__C(\d+)__/g, (m, i) => String(charCode(chars[+i])));

  if (!fnNames.includes('setup')) throw new CppError(1, 'a sketch needs a void setup() { … } function.');
  if (!fnNames.includes('loop')) throw new CppError(1, 'a sketch needs a void loop() { … } function.');
  return { code: s, libs: pre.libs.map((l) => l.name), names: fnNames, hasSerialEvent: fnNames.includes('serialEvent') };
}
