// Sketch runtime for ESP32, Arduino Uno/Mega and Pico. cpp.js translates the Arduino C++ sketch into async JavaScript;
// this file runs it against simulated pins, sensors, an SSD1306/SH1106 display (Adafruit GFX and U8g2), a buzzer,
// EEPROM and a serial port, with the Arduino core functions, C string and maths functions, and C integer types.

import { translate } from './cpp.js';

/** The translated sketch, as JavaScript (kept for tools and tests). */
export function transpile(src, board) { return translate(src, { board }).code; }

class Stop extends Error {}
class Restart extends Error {}

/* ---------- C integer types ---------- */
function makeConv(fam) {
  const small = fam !== 'esp32' && fam !== 'pico'; // AVR: int is 16 bits
  const wrap = (v, bits, signed) => {
    const m = 2 ** bits; let x = ((Math.trunc(v) % m) + m) % m;
    return signed && x >= m / 2 ? x - m : x;
  };
  return (kind, v) => {
    if (typeof v === 'string') v = v.length ? v.charCodeAt(0) : 0;
    else if (v && typeof v === 'object') v = v.__float !== undefined ? v.__float : Number(v);
    if (kind === 'bool') return !!v;
    v = Number(v); if (!Number.isFinite(v)) v = 0;
    switch (kind) {
      case 'uint8': return wrap(v, 8, false);
      case 'int8': case 'char': return wrap(v, 8, true);
      case 'int16': return wrap(v, 16, true);
      case 'uint16': return wrap(v, 16, false);
      case 'int': return small ? wrap(v, 16, true) : wrap(v, 32, true);
      case 'uint': return small ? wrap(v, 16, false) : wrap(v, 32, false);
      case 'int32': return wrap(v, 32, true);
      case 'uint32': return wrap(v, 32, false);
      default: return Math.trunc(v); // 64-bit: JavaScript numbers hold them exactly up to 2^53
    }
  };
}

/* ---------- char strings: char buf[20], char* name = "Bob" ---------- */
class CBuf {
  constructor(size, init) {
    const text = init instanceof CBuf ? init.toString() : Array.isArray(init) ? null : init != null ? String(init) : '';
    const n = size || (Array.isArray(init) ? init.length : text.length + 1);
    this.b = new Uint8Array(Math.max(1, n));
    if (Array.isArray(init)) init.forEach((c, i) => { this.b[i] = typeof c === 'string' ? c.charCodeAt(0) : c; });
    else this.set(text);
    return new Proxy(this, {
      get: (t, k) => (typeof k === 'string' && /^\d+$/.test(k) ? t.b[+k] ?? 0 : t[k]),
      set: (t, k, v) => { if (typeof k === 'string' && /^\d+$/.test(k)) { if (+k < t.b.length) t.b[+k] = typeof v === 'string' ? v.charCodeAt(0) : v; return true; } t[k] = v; return true; },
    });
  }
  set(str) { str = String(str); const n = Math.min(str.length, this.b.length - 1); this.b.fill(0); for (let i = 0; i < n; i++) this.b[i] = str.charCodeAt(i); return this; }
  toString() { let s = ''; for (const c of this.b) { if (!c) break; s += String.fromCharCode(c); } return s; }
  valueOf() { return this.toString(); }
  get length() { return this.toString().length; }
  [Symbol.toPrimitive]() { return this.toString(); }
}
const str = (v) => (v == null ? '' : v instanceof CBuf ? v.toString() : typeof v === 'object' && v.__float !== undefined ? fmt(v) : String(v));
const code = (c) => (typeof c === 'string' ? c.charCodeAt(0) || 0 : c instanceof CBuf ? c[0] : Number(c) || 0);

/* ---------- printing like Arduino's Print ---------- */
function fmt(v, f) {
  if (v && typeof v === 'object' && v.__float !== undefined) { const x = v.__float; return Number.isFinite(x) ? x.toFixed(typeof f === 'number' && f >= 0 && f < 10 ? f : 2) : Number.isNaN(x) ? 'nan' : 'inf'; }
  if (typeof v === 'boolean') return v ? '1' : '0';
  if (typeof v === 'number') {
    if (!Number.isFinite(v)) return Number.isNaN(v) ? 'nan' : 'inf';
    if (Number.isInteger(v) && [2, 8, 16].includes(f)) return (v >>> 0).toString(f).toUpperCase();
    if (!Number.isInteger(v)) return v.toFixed(typeof f === 'number' && f < 10 ? f : 2);
    if (typeof f === 'number' && f < 10 && f >= 0 && f !== 0 && ![2, 8, 16, 10].includes(f)) return v.toFixed(f);
    return String(v);
  }
  return str(v);
}
/** C printf / sprintf formatting. On AVR boards %f prints ? like the real library. */
function printf(avr, warn, f, ...a) {
  let i = 0;
  return str(f).replace(/%([-+ 0#]*)(\*|\d*)(?:\.(\*|\d+))?(hh|h|ll|l|L|z|j|t)?([diouxXeEfFgGcsp%])/g, (m, flags, w, p, len, t) => {
    if (t === '%') return '%';
    if (w === '*') w = String(a[i++]); if (p === '*') p = String(a[i++]);
    let v = a[i++], s;
    if (v && typeof v === 'object' && v.__float !== undefined) v = v.__float;
    switch (t) {
      case 'd': case 'i': s = String(Math.trunc(Number(v) || 0)); break;
      case 'u': s = String((Number(v) || 0) >>> 0); break;
      case 'x': s = ((Number(v) || 0) >>> 0).toString(16); break;
      case 'X': s = ((Number(v) || 0) >>> 0).toString(16).toUpperCase(); break;
      case 'o': s = ((Number(v) || 0) >>> 0).toString(8); break;
      case 'f': case 'F': if (avr) { warn('sprintf on this board cannot print floats (it prints ?). Use dtostrf(value, width, decimals, buffer) instead.'); s = '?'; } else s = Number(v).toFixed(p ? +p : 6); break;
      case 'e': case 'E': s = Number(v).toExponential(p ? +p : 6); if (t === 'E') s = s.toUpperCase(); break;
      case 'g': case 'G': s = String(Number(Number(v).toPrecision(p ? +p || 1 : 6))); break;
      case 'c': s = typeof v === 'string' ? v[0] || '' : String.fromCharCode(Number(v) || 0); break;
      case 's': s = str(v); if (p) s = s.slice(0, +p); break;
      case 'p': s = '0x3ffb0000'; break;
      default: s = String(v);
    }
    if (flags.includes('+') && /[dif]/.test(t) && Number(v) >= 0) s = '+' + s;
    const n = +w || 0;
    if (s.length < n) s = flags.includes('-') ? s.padEnd(n) : flags.includes('0') && !/[sc]/.test(t) ? (s[0] === '-' || s[0] === '+' ? s[0] + s.slice(1).padStart(n - 1, '0') : s.padStart(n, '0')) : s.padStart(n);
    return s;
  });
}

/* ---------- 1-bit display with Adafruit GFX drawing ---------- */
const FONTS = {
  FreeSans9pt7b: { family: 'Arial, sans-serif', px: 12, adv: 18 }, FreeSans12pt7b: { family: 'Arial, sans-serif', px: 16, adv: 24 }, FreeSans18pt7b: { family: 'Arial, sans-serif', px: 24, adv: 35 },
  FreeSansBold9pt7b: { family: 'Arial, sans-serif', px: 12, adv: 18, weight: 700 }, FreeSansBold12pt7b: { family: 'Arial, sans-serif', px: 16, adv: 24, weight: 700 }, FreeSansBold18pt7b: { family: 'Arial, sans-serif', px: 24, adv: 35, weight: 700 },
  FreeMono9pt7b: { family: 'Consolas, monospace', px: 12, adv: 18 }, FreeMono12pt7b: { family: 'Consolas, monospace', px: 16, adv: 24 }, FreeMonoBold9pt7b: { family: 'Consolas, monospace', px: 12, adv: 18, weight: 700 },
  FreeSerif9pt7b: { family: 'Georgia, serif', px: 12, adv: 18 }, FreeSerif12pt7b: { family: 'Georgia, serif', px: 16, adv: 24 }, FreeSerifBold9pt7b: { family: 'Georgia, serif', px: 12, adv: 18, weight: 700 },
  Org_01: { family: 'Consolas, monospace', px: 6, adv: 7 }, Picopixel: { family: 'Consolas, monospace', px: 6, adv: 7 }, TomThumb: { family: 'Consolas, monospace', px: 6, adv: 7 },
};
// The classic 5×7 font the Adafruit GFX library draws by default (ASCII 32 to 126): five columns per character,
// bit 0 at the top. Each character takes a 6×8 cell.
const FONT5X7 = '000000000000005F00000007000700147F147F14242A7F2A12231308646236495620500008070300001C2241000041221C002A1C7F1C2A08083E080800807030000808080808000060600020100804023E5149453E00427F400072494949462141494D331814127F1027454545393C4A49493141211109073649494936464949291E0000140000004034000000081422411414141414004122140802015909063E415D594E7C1211127C7F494949363E414141227F4141413E7F494949417F090909013E414151737F0808087F00417F41002040413F017F081422417F404040407F021C027F7F0408107F3E4141413E7F090909063E4151215E7F09192946264949493203017F01033F4040403F1F2040201F3F4038403F631408146303047804036159494D43007F4141410204081020004141417F04020102044040404040000307080020545478407F284444383844444428384444287F385454541800087E090218A4A49C787F0804047800447D40002040403D007F1028440000417F40007C047804787C080404783844444438FC1824241818242418FC7C08040408485454542404043F44243C4040207C1C2040201C3C4030403C44281028444C9090907C4464544C440008364100000077000000413608000201020402';
const fontCol = (ch, col) => { const c = ch.charCodeAt(0); if (c < 32 || c > 126) return col === 4 ? 0 : 0x7f & (col % 2 ? 0x41 : 0x7f); return parseInt(FONT5X7.substr(((c - 32) * 5 + col) * 2, 2), 16); };
const glyphCache = new Map();
/** A character as a bitmap: rendered once by the browser, then reused. Empty when there is no browser (tests). */
function glyph(ch, px, family, weight) {
  const key = `${ch}|${px}|${family}|${weight}`;
  if (glyphCache.has(key)) return glyphCache.get(key);
  let g = { w: Math.ceil(px * 0.6), h: Math.ceil(px * 1.25), bits: null, base: Math.ceil(px) };
  if (typeof document !== 'undefined') {
    const c = document.createElement('canvas'); c.width = Math.ceil(px * 1.4) + 2; c.height = Math.ceil(px * 1.4) + 2;
    const x = c.getContext('2d', { willReadFrequently: true });
    x.font = `${weight || 400} ${px}px ${family}`; x.textBaseline = 'alphabetic'; x.fillStyle = '#fff';
    const w = Math.max(1, Math.ceil(x.measureText(ch).width));
    x.fillText(ch, 0, Math.ceil(px));
    const d = x.getImageData(0, 0, c.width, c.height).data, bits = new Uint8Array(c.width * c.height);
    for (let i = 0; i < bits.length; i++) bits[i] = d[i * 4] > 120 ? 1 : 0;
    g = { w, h: c.height, cw: c.width, bits, base: Math.ceil(px) };
  }
  glyphCache.set(key, g); return g;
}

function createDisplay(onShow, i2cOk, warn, opts = {}) {
  const W = opts.w || 128, H = opts.h || 64;
  const fb = new Uint8Array(W * H);
  let rot = 0, size = 1, sizeY = 1, fg = 1, bg = -1, cx = 0, cy = 0, wrap = true, font = null, began = false, inverted = false, scroll = null;
  const width = () => (rot % 2 ? H : W), height = () => (rot % 2 ? W : H);
  function px(x, y, c) {
    x = Math.round(x); y = Math.round(y);
    if (x < 0 || y < 0 || x >= width() || y >= height()) return;
    let X = x, Y = y;
    if (rot === 1) { X = W - 1 - y; Y = x; } else if (rot === 2) { X = W - 1 - x; Y = H - 1 - y; } else if (rot === 3) { X = y; Y = H - 1 - x; }
    const i = Y * W + X; fb[i] = c === 2 ? fb[i] ^ 1 : c ? 1 : 0;
  }
  const hline = (x, y, w, c) => { for (let i = 0; i < w; i++) px(x + i, y, c); };
  const vline = (x, y, h, c) => { for (let i = 0; i < h; i++) px(x, y + i, c); };
  function line(x0, y0, x1, y1, c) {
    x0 = Math.round(x0); y0 = Math.round(y0); x1 = Math.round(x1); y1 = Math.round(y1);
    const steep = Math.abs(y1 - y0) > Math.abs(x1 - x0);
    if (steep) { [x0, y0] = [y0, x0]; [x1, y1] = [y1, x1]; }
    if (x0 > x1) { [x0, x1] = [x1, x0]; [y0, y1] = [y1, y0]; }
    const dx = x1 - x0, dy = Math.abs(y1 - y0), ys = y0 < y1 ? 1 : -1; let err = dx >> 1;
    for (; x0 <= x1; x0++) { if (steep) px(y0, x0, c); else px(x0, y0, c); err -= dy; if (err < 0) { y0 += ys; err += dx; } }
  }
  function circleHelper(x0, y0, r, corners, c) {
    let f = 1 - r, ddx = 1, ddy = -2 * r, x = 0, y = r;
    while (x < y) {
      if (f >= 0) { y--; ddy += 2; f += ddy; } x++; ddx += 2; f += ddx;
      if (corners & 4) { px(x0 + x, y0 + y, c); px(x0 + y, y0 + x, c); }
      if (corners & 2) { px(x0 + x, y0 - y, c); px(x0 + y, y0 - x, c); }
      if (corners & 8) { px(x0 - y, y0 + x, c); px(x0 - x, y0 + y, c); }
      if (corners & 1) { px(x0 - y, y0 - x, c); px(x0 - x, y0 - y, c); }
    }
  }
  function fillCircleHelper(x0, y0, r, corners, delta, c) {
    let f = 1 - r, ddx = 1, ddy = -2 * r, x = 0, y = r, px_ = x, py = y; delta++;
    while (x < y) {
      if (f >= 0) { y--; ddy += 2; f += ddy; } x++; ddx += 2; f += ddx;
      if (x < y + 1) { if (corners & 1) vline(x0 + x, y0 - y, 2 * y + delta, c); if (corners & 2) vline(x0 - x, y0 - y, 2 * y + delta, c); }
      if (y !== py) { if (corners & 1) vline(x0 + py, y0 - px_, 2 * px_ + delta, c); if (corners & 2) vline(x0 - py, y0 - px_, 2 * px_ + delta, c); py = y; }
      px_ = x;
    }
  }
  function fillTriangle(x0, y0, x1, y1, x2, y2, c) {
    let a, b, y, last;
    if (y0 > y1) { [y0, y1] = [y1, y0]; [x0, x1] = [x1, x0]; }
    if (y1 > y2) { [y2, y1] = [y1, y2]; [x2, x1] = [x1, x2]; }
    if (y0 > y1) { [y0, y1] = [y1, y0]; [x0, x1] = [x1, x0]; }
    if (y0 === y2) { a = b = x0; if (x1 < a) a = x1; else if (x1 > b) b = x1; if (x2 < a) a = x2; else if (x2 > b) b = x2; hline(a, y0, b - a + 1, c); return; }
    const dx01 = x1 - x0, dy01 = y1 - y0, dx02 = x2 - x0, dy02 = y2 - y0, dx12 = x2 - x1, dy12 = y2 - y1;
    let sa = 0, sb = 0;
    last = y1 === y2 ? y1 : y1 - 1;
    for (y = y0; y <= last; y++) { a = x0 + Math.trunc(sa / dy01); b = x0 + Math.trunc(sb / dy02); sa += dx01; sb += dx02; if (a > b) [a, b] = [b, a]; hline(a, y, b - a + 1, c); }
    sa = dx12 * (y - y1); sb = dx02 * (y - y0);
    for (; y <= y2; y++) { a = x1 + Math.trunc(sa / dy12); b = x0 + Math.trunc(sb / dy02); sa += dx12; sb += dx02; if (a > b) [a, b] = [b, a]; hline(a, y, b - a + 1, c); }
  }
  function bitmap(x, y, bmp, w, h, c, bgc, lsb) {
    const data = bmp instanceof CBuf ? bmp.b : bmp || [], bw = (w + 7) >> 3;
    for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) {
      const byte = data[j * bw + (i >> 3)] || 0, on = lsb ? (byte >> (i & 7)) & 1 : (byte << (i & 7)) & 0x80;
      if (on) px(x + i, y + j, c); else if (bgc !== undefined) px(x + i, y + j, bgc);
    }
  }
  // Text: the classic 6×8 Adafruit font by default, or a GFX font (cursor y is then the baseline).
  function drawChar(x, y, ch, c, b, sx, sy = sx) {
    if (font) {
      const f = FONTS[font] || FONTS.FreeSans9pt7b, g = glyph(ch, f.px * sx, f.family, f.weight);
      if (g.bits) for (let j = 0; j < g.h; j++) for (let i = 0; i < g.cw; i++) if (g.bits[j * g.cw + i]) px(x + i, y - g.base + j, c);
      return g.w + Math.max(1, sx);
    }
    if (b >= 0 && b !== c) for (let j = 0; j < 8 * sy; j++) for (let i = 0; i < 6 * sx; i++) px(x + i, y + j, b);
    for (let i = 0; i < 5; i++) {
      const col = fontCol(ch, i);
      for (let j = 0; j < 8; j++) if ((col >> j) & 1) for (let a = 0; a < sx; a++) for (let bb = 0; bb < sy; bb++) px(x + i * sx + a, y + j * sy + bb, c);
    }
    return 6 * sx;
  }
  function write(ch) {
    if (ch === '\n') { cx = 0; cy += font ? (FONTS[font]?.adv || 18) * sizeY : 8 * sizeY; return; }
    if (ch === '\r') return;
    const adv = font ? null : 6 * size;
    if (wrap && !font && cx + adv > width()) { cx = 0; cy += 8 * sizeY; }
    cx += drawChar(cx, cy, ch, fg, bg, size, sizeY);
  }
  const text = (s) => { for (const ch of str(s)) write(ch); };
  function show() {
    const out = inverted ? fb.map((v) => 1 - v) : fb;
    if (scroll) { const sh = new Uint8Array(W * H); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const sx_ = scroll.dir > 0 ? (x - scroll.off + W * 4) % W : (x + scroll.off) % W; sh[y * W + x] = out[y * W + sx_]; } onShow(sh, began && i2cOk()); return; }
    onShow(out, began && i2cOk());
  }
  let scrollTimer = null;
  const startScroll = (dir) => { scroll = { dir, off: 0 }; clearInterval(scrollTimer); scrollTimer = setInterval(() => { if (!scroll) return; scroll.off = (scroll.off + 1) % W; show(); }, 40); };
  const api = {
    __fb: fb,
    begin(vcc, addr) { began = i2cOk(); if (!began) warn(`The display is not answering at 0x${(addr || 0x3c).toString(16).toUpperCase()}: check its SDA, SCL, VCC and GND wires.`); fb.fill(0); return began; },
    clearDisplay() { fb.fill(0); cx = 0; cy = 0; },
    // Sending the frame takes as long as on the real I2C bus, which is what sets a game's frame rate.
    display: () => { show(); return opts.transfer?.(); },
    fillScreen(c) { fb.fill(c ? 1 : 0); },
    setTextSize(s, s2) { size = Math.max(1, Math.round(s)); sizeY = Math.max(1, Math.round(s2 ?? s)); },
    setTextColor(c, b) { fg = c; bg = b === undefined ? -1 : b; },
    setCursor(x, y) { cx = x; cy = y; },
    setTextWrap(w) { wrap = !!w; }, cp437() {}, dim() {}, setContrast() {}, ssd1306_command() {}, oled_command() {},
    setFont(f) { font = f ? f.__font || null : null; },
    setRotation(r) { rot = ((r % 4) + 4) % 4; }, getRotation: () => rot,
    invertDisplay(i) { inverted = !!i; show(); },
    startscrollright() { startScroll(1); }, startscrollleft() { startScroll(-1); }, startscrolldiagright() { startScroll(1); }, startscrolldiagleft() { startScroll(-1); },
    stopscroll() { scroll = null; clearInterval(scrollTimer); show(); },
    print: (v, f) => text(fmt(v, f)), println: (v = '', f) => text(fmt(v, f) + '\n'),
    printf: (f, ...a) => text(printf(false, warn, f, ...a)),
    write: (c) => { if (typeof c === 'number') write(String.fromCharCode(c)); else text(c); return 1; },
    drawChar(x, y, ch, c, b, s) { drawChar(x, y, typeof ch === 'number' ? String.fromCharCode(ch) : str(ch)[0] || ' ', c, b ?? -1, s || 1); },
    drawPixel: (x, y, c = 1) => px(x, y, c), getPixel: (x, y) => fb[Math.round(y) * W + Math.round(x)] || 0,
    drawLine: (a, b, c, d, col = 1) => line(a, b, c, d, col),
    drawFastHLine: (x, y, w, c = 1) => hline(x, y, w, c), drawFastVLine: (x, y, h, c = 1) => vline(x, y, h, c),
    drawRect(x, y, w, h, c = 1) { hline(x, y, w, c); hline(x, y + h - 1, w, c); vline(x, y, h, c); vline(x + w - 1, y, h, c); },
    fillRect(x, y, w, h, c = 1) { for (let j = 0; j < h; j++) hline(x, y + j, w, c); },
    drawCircle(x0, y0, r, c = 1) { px(x0, y0 + r, c); px(x0, y0 - r, c); px(x0 + r, y0, c); px(x0 - r, y0, c); circleHelper(x0, y0, r, 15, c); },
    fillCircle(x0, y0, r, c = 1) { vline(x0, y0 - r, 2 * r + 1, c); fillCircleHelper(x0, y0, r, 3, 0, c); },
    drawCircleHelper: (x, y, r, k, c = 1) => circleHelper(x, y, r, k, c), fillCircleHelper: (x, y, r, k, d, c = 1) => fillCircleHelper(x, y, r, k, d, c),
    drawTriangle(x0, y0, x1, y1, x2, y2, c = 1) { line(x0, y0, x1, y1, c); line(x1, y1, x2, y2, c); line(x2, y2, x0, y0, c); },
    fillTriangle: (a, b, c, d, e, f, col = 1) => fillTriangle(a, b, c, d, e, f, col),
    drawRoundRect(x, y, w, h, r, c = 1) { r = Math.min(r, Math.floor(Math.min(w, h) / 2)); hline(x + r, y, w - 2 * r, c); hline(x + r, y + h - 1, w - 2 * r, c); vline(x, y + r, h - 2 * r, c); vline(x + w - 1, y + r, h - 2 * r, c); circleHelper(x + r, y + r, r, 1, c); circleHelper(x + w - r - 1, y + r, r, 2, c); circleHelper(x + w - r - 1, y + h - r - 1, r, 4, c); circleHelper(x + r, y + h - r - 1, r, 8, c); },
    fillRoundRect(x, y, w, h, r, c = 1) { r = Math.min(r, Math.floor(Math.min(w, h) / 2)); for (let j = 0; j < h; j++) hline(x + r, y + j, w - 2 * r, c); fillCircleHelper(x + w - r - 1, y + r, r, 1, h - 2 * r - 1, c); fillCircleHelper(x + r, y + r, r, 2, h - 2 * r - 1, c); },
    drawBitmap: (x, y, b, w, h, c = 1, bgc) => bitmap(x, y, b, w, h, c, bgc, false),
    drawXBitmap: (x, y, b, w, h, c = 1) => bitmap(x, y, b, w, h, c, undefined, true),
    drawGrayscaleBitmap(x, y, b, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, (b[j * w + i] || 0) > 127 ? 1 : 0); },
    drawRGBBitmap(x, y, b, w, h) { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) px(x + i, y + j, b[j * w + i] ? 1 : 0); },
    getTextBounds(s, x, y) {
      const t = str(s);
      if (font) { const f = FONTS[font] || FONTS.FreeSans9pt7b; return [x, y - f.px, Math.round(t.length * f.px * 0.6 * size), Math.round(f.px * 1.2 * sizeY)]; }
      const lines = t.split('\n'); return [x, y, Math.max(...lines.map((l) => l.length)) * 6 * size, lines.length * 8 * sizeY];
    },
    width, height, getCursorX: () => cx, getCursorY: () => cy, getBuffer: () => fb,
    __u8: { px, line, hline, vline, bitmap, fillTriangle, circleHelper, fillCircleHelper, drawChar, get fb() { return fb; }, setFg(c) { fg = c; }, getFg: () => fg },
  };
  return api;
}

/** U8g2 on the same panel: fonts by name size, y is the text baseline by default. */
function createU8g2(d, warn) {
  const g = d.__u8; let color = 1, font = 'u8g2_font_6x10_tf', fontPx = 10, cx = 0, cy = 0, posTop = false, mode = 0;
  const pxOf = (name) => { const m = /(\d+)x(\d+)|(?:B|R|b|r|_)(\d+)_|(\d+)/.exec(name.replace(/^u8g2_font_/, '')); return m ? +(m[2] || m[3] || m[4] || 10) : 10; };
  const textW = (s) => str(s).length * 6 * Math.max(1, Math.round(fontPx / 8));
  function drawStr(x, y, s) {
    const k = Math.max(1, Math.round(fontPx / 8)), top = posTop ? y : y - 7 * k;
    let xx = x;
    for (const ch of str(s)) xx += g.drawChar(xx, top, ch, color, -1, k, k);
    return xx - x;
  }
  let page = 0;
  const api = {
    begin() { d.begin(); return true; }, clearBuffer() { g.fb.fill(0); }, sendBuffer: () => d.display(), clearDisplay() { g.fb.fill(0); return d.display(); }, clear() { g.fb.fill(0); return d.display(); },
    firstPage() { g.fb.fill(0); page = 0; }, async nextPage() { await d.display(); return false; },
    setFont(f) { font = String(f); fontPx = pxOf(font); }, setFontMode(m) { mode = m; }, setDrawColor(c) { color = c; }, setFontPosTop() { posTop = true; }, setFontPosBaseline() { posTop = false; },
    setFontPosCenter() { posTop = false; }, setFontPosBottom() { posTop = false; }, setFontDirection() {}, setPowerSave() {}, setContrast() {}, setFlipMode() {}, setBitmapMode() {}, enableUTF8Print() {},
    drawStr: (x, y, s) => drawStr(x, y, s), drawUTF8: (x, y, s) => drawStr(x, y, s), drawGlyph: (x, y, c) => drawStr(x, y, String.fromCharCode(c)),
    setCursor(x, y) { cx = x; cy = y; }, print(v, f) { cx += drawStr(cx, cy, fmt(v, f)); }, println(v = '', f) { drawStr(cx, cy, fmt(v, f)); cy += fontPx + 2; cx = 0; },
    getStrWidth: (s) => textW(s), getUTF8Width: (s) => textW(s), getAscent: () => Math.round(fontPx * 0.8), getDescent: () => -Math.round(fontPx * 0.2), getMaxCharHeight: () => fontPx, getMaxCharWidth: () => Math.round(fontPx * 0.6),
    getDisplayWidth: () => 128, getDisplayHeight: () => 64, getWidth: () => 128, getHeight: () => 64,
    drawPixel: (x, y) => g.px(x, y, color), drawLine: (a, b, c, e) => g.line(a, b, c, e, color), drawHLine: (x, y, w) => g.hline(x, y, w, color), drawVLine: (x, y, h) => g.vline(x, y, h, color),
    drawBox(x, y, w, h) { for (let j = 0; j < h; j++) g.hline(x, y + j, w, color); }, drawFrame(x, y, w, h) { g.hline(x, y, w, color); g.hline(x, y + h - 1, w, color); g.vline(x, y, h, color); g.vline(x + w - 1, y, h, color); },
    drawRBox(x, y, w, h) { for (let j = 0; j < h; j++) g.hline(x, y + j, w, color); }, drawRFrame(x, y, w, h) { api.drawFrame(x, y, w, h); },
    drawCircle(x, y, r) { d.drawCircle(x, y, r, color); }, drawDisc(x, y, r) { d.fillCircle(x, y, r, color); }, drawEllipse(x, y, rx, ry) { d.drawCircle(x, y, Math.max(rx, ry), color); }, drawFilledEllipse(x, y, rx, ry) { d.fillCircle(x, y, Math.max(rx, ry), color); },
    drawTriangle: (a, b, c, e, f, h) => g.fillTriangle(a, b, c, e, f, h, color),
    drawXBMP: (x, y, w, h, b) => g.bitmap(x, y, b, w, h, color, undefined, true), drawXBM: (x, y, w, h, b) => g.bitmap(x, y, b, w, h, color, undefined, true),
    drawBitmap: (x, y, cnt, h, b) => g.bitmap(x, y, b, cnt * 8, h, color, undefined, false),
  };
  return api;
}

// pitches.h from the Arduino toneMelody example, built in: NOTE_C4 is 262 Hz.
const PITCHES = (() => {
  const names = ['C', 'CS', 'D', 'DS', 'E', 'F', 'FS', 'G', 'GS', 'A', 'AS', 'B'], out = { REST: 0 };
  for (let o = 0; o <= 8; o++) names.forEach((n, i) => { const midi = 12 * (o + 1) + i; if (midi >= 23 && midi <= 111) out[`NOTE_${n}${o}`] = Math.round(440 * 2 ** ((midi - 69) / 12)); });
  return out;
})();

/** Names a sketch can use without declaring them (the checker uses this to spot wrong capital letters). */
export const SKETCH_NAMES = ['pinMode', 'digitalWrite', 'digitalRead', 'analogRead', 'analogWrite', 'analogReadResolution', 'analogWriteResolution', 'analogSetAttenuation', 'analogReadMilliVolts',
  'delay', 'delayMicroseconds', 'millis', 'micros', 'pulseIn', 'pulseInLong', 'shiftOut', 'shiftIn', 'tone', 'noTone', 'map', 'constrain', 'random', 'randomSeed', 'abs', 'min', 'max', 'sqrt', 'pow', 'sq',
  'sin', 'cos', 'tan', 'atan2', 'floor', 'ceil', 'round', 'radians', 'degrees', 'HIGH', 'LOW', 'INPUT', 'OUTPUT', 'INPUT_PULLUP', 'INPUT_PULLDOWN', 'LED_BUILTIN', 'DEC', 'HEX', 'BIN', 'OCT',
  'attachInterrupt', 'detachInterrupt', 'digitalPinToInterrupt', 'interrupts', 'noInterrupts', 'RISING', 'FALLING', 'CHANGE',
  'ledcAttach', 'ledcAttachPin', 'ledcSetup', 'ledcWrite', 'ledcWriteTone', 'ledcDetach', 'dacWrite', 'touchRead', 'bitRead', 'bitSet', 'bitClear', 'bitWrite', 'highByte', 'lowByte',
  'sprintf', 'snprintf', 'strlen', 'strcpy', 'strcat', 'strcmp', 'dtostrf', 'itoa', 'atoi', 'atof', 'isDigit', 'isAlpha', 'toupper', 'tolower',
  'SSD1306_WHITE', 'SSD1306_BLACK', 'SSD1306_INVERSE', 'WHITE', 'BLACK', 'SSD1306_SWITCHCAPVCC', 'Serial', 'Wire', 'display', 'EEPROM', 'PI',
  'Servo', 'DHT', 'DHT11', 'DHT22', 'isnan', 'attach', 'detach', 'writeMicroseconds', 'readTemperature', 'readHumidity', 'vTaskDelay', 'drawBitmap'];

/**
 * hooks: board (from boards.js), io { digital(g), analog(g), echo(g), dht(g), i2c(sda, scl) }, onSerial(text, kind, baud), onShow(bits, on), onTone(gpio, hz | 0)
 * io answers null when nothing on the bench drives that pin.
 */
export function createRuntime(hooks) {
  const pins = {}; // gpio -> { mode, value, pwm, servo, tone }
  const B = hooks.board, io = hooks.io, fam = B.family || B.id, avr = fam !== 'esp32' && fam !== 'pico';
  let stopped = false, start = 0, baud = 0, adcBits = null, pwmBits = 8, sda = B.i2c?.sda, scl = B.i2c?.scl;
  const fell = {}; // gpio -> time of the last HIGH->LOW edge, for HC-SR04 triggers
  const input = [];
  const warned = new Set();
  const warn = (msg) => { if (!warned.has(msg)) { warned.add(msg); hooks.onSerial(`[sim] ${msg}\n`, 'warn'); } };
  const check = () => { if (stopped) throw new Stop(); };
  const timers = new Set();
  const sleep = (ms) => new Promise((res, rej) => { const id = setTimeout(() => { timers.delete(id); stopped ? rej(new Stop()) : res(); }, Math.max(0, ms)); timers.add(id); });
  const noise = (n) => Math.round((Math.random() - 0.5) * 2 * n);
  const pin = (p) => (pins[p] ||= { mode: null, value: 0, pwm: null });
  const valid = (p, what) => { if (!B.gpios.includes(p)) { warn(`Pin ${p} does not exist on the ${B.name} (${what}).`); return false; } return true; };
  const conv = makeConv(fam);
  const i2cOk = () => io.i2c(sda, scl);

  /* ----- loops and interrupts ----- */
  let lastYield = 0; const isrs = new Map(); let isrTimer = null;
  function pollInterrupts() {
    for (const [p, h] of isrs) {
      const v = digitalRead(p, true);
      const fire = (h.mode === 'CHANGE' && v !== h.last) || (h.mode === 'RISING' && v && !h.last) || (h.mode === 'FALLING' && !v && h.last) || (h.mode === 'LOW' && !v) || (h.mode === 'HIGH' && v);
      h.last = v;
      if (fire && !h.busy) { h.busy = true; Promise.resolve().then(() => h.fn()).catch((e) => { if (!(e instanceof Stop)) hooks.onSerial(`[sim] interrupt handler stopped: ${e.message}\n`, 'err'); }).finally(() => { h.busy = false; }); }
    }
  }
  /** Called inside every loop of the sketch: keeps the page responsive and lets Stop work, even in while(1). */
  function __tick() {
    check();
    const now = performance.now();
    if (now - lastYield > 12) { lastYield = now; return sleep(0); }
    return undefined;
  }

  /* ----- Serial ----- */
  const parseNum = (float) => {
    while (input.length && !/[-\d.]/.test(input[0])) input.shift();
    let t = ''; while (input.length && /[-\d.]/.test(input[0]) && (float || input[0] !== '.')) t += input.shift();
    return float ? parseFloat(t) || 0 : parseInt(t, 10) || 0;
  };
  const makeSerial = (prefix = '') => ({
    begin(b) { baud = b || baud; },
    end() {},
    print: (v, f) => { check(); hooks.onSerial(prefix + fmt(v, f), 'out', baud); return str(fmt(v, f)).length; },
    println: (v = '', f) => { check(); hooks.onSerial(prefix + fmt(v, f) + '\n', 'out', baud); return str(fmt(v, f)).length + 2; },
    printf: (f, ...a) => { check(); const t = printf(false, warn, f, ...a); hooks.onSerial(prefix + t, 'out', baud); return t.length; },
    write: (v, n) => { const t = typeof v === 'number' ? String.fromCharCode(v) : n !== undefined ? str(v).slice(0, n) : str(v); hooks.onSerial(prefix + t, 'out', baud); return t.length; },
    available: () => input.length, availableForWrite: () => 64,
    read: () => (input.length ? input.shift().charCodeAt(0) : -1),
    peek: () => (input.length ? input[0].charCodeAt(0) : -1),
    readString: () => input.splice(0).join(''),
    readStringUntil: (c) => { const ch = typeof c === 'number' ? String.fromCharCode(c) : str(c); const end = input.indexOf(ch); const out = input.splice(0, end < 0 ? input.length : end + 1); if (end >= 0) out.pop(); return out.join(''); },
    readBytes: (buf, n) => { const got = input.splice(0, n); got.forEach((ch, i) => { buf[i] = ch.charCodeAt(0); }); return got.length; },
    readBytesUntil: (c, buf, n) => { const ch = typeof c === 'number' ? String.fromCharCode(c) : str(c); let k = 0; while (input.length && k < n) { const x = input.shift(); if (x === ch) break; buf[k++] = x.charCodeAt(0); } if (buf instanceof CBuf && k < buf.b.length) buf.b[k] = 0; return k; },
    find: (t) => { const s = input.join(''), i = s.indexOf(str(t)); if (i < 0) { input.length = 0; return false; } input.splice(0, i + str(t).length); return true; },
    parseInt: () => parseNum(false), parseFloat: () => parseNum(true), setTimeout() {}, flush() {}, setDebugOutput() {}, setRxBufferSize() {},
  });
  const Serial = makeSerial();

  /* ----- pins ----- */
  function digitalRead(p, quiet) {
    if (!quiet) check();
    const v = io.digital(p); if (v != null) return v;
    const st = pins[p];
    if (!quiet && (!st || !st.mode)) warn(`digitalRead(${p}) before pinMode(${p}, INPUT).`);
    return st?.mode === 'INPUT_PULLUP' ? 1 : st?.value ? 1 : 0;
  }
  function analogRead(p) {
    check();
    if (!B.adcPins.includes(p)) warn(`analogRead(${p}): that pin has no ADC on the ${B.name}. Use ${B.adcPins.map(B.code).slice(0, 4).join(', ')}…`);
    const max = adcBits ? 2 ** adcBits - 1 : B.adcMax, f = io.analog(p), n = max / 400;
    const raw = f == null ? (pins[p]?.value ? max : Math.random() * n * 3) : f * max + noise(n * 3);
    return Math.max(0, Math.min(max, Math.round(raw)));
  }
  function digitalWrite(p, v) {
    check(); if (!valid(p, 'digitalWrite')) return;
    if (B.inputOnly.includes(p)) { warn(`GPIO ${p} is input-only; digitalWrite does nothing.`); return; }
    const s = pin(p); if (s.mode !== 'OUTPUT') warn(`digitalWrite(${p}) without pinMode(${p}, OUTPUT).`);
    const hi = v ? 1 : 0;
    if (s.value === 1 && !hi) fell[p] = performance.now();
    s.value = hi; s.pwm = null;
  }
  function setPwm(p, duty, what) {
    check(); if (!valid(p, what)) return;
    const s = pin(p); if (s.mode !== 'OUTPUT' && s.mode !== 'SERVO') s.mode = 'OUTPUT';
    s.pwm = Math.max(0, Math.min(255, Math.round(duty))); s.value = s.pwm > 0 ? 1 : 0;
  }
  async function pulseIn(p, state = 1, timeout = 1000000) {
    check();
    const e = io.echo(p);
    const wait = Math.min(timeout / 1000, 38);
    if (!e) { await sleep(wait); return 0; }
    if (!e.powered) { warn('The HC-SR04 is not powered: wire VCC and GND.'); await sleep(wait); return 0; }
    const now = performance.now();
    if (!e.trig.some((g) => now - (fell[g] ?? -1e9) < 60)) { warn('pulseIn on ECHO without a TRIG pulse: set TRIG HIGH for 10 µs, then LOW, on the pin wired to TRIG.'); await sleep(wait); return 0; }
    const d = e.distance;
    if (d < 2 || d > 400) { await sleep(wait); return 0; }
    const us = d * 58.3 + noise(15);
    await sleep(us / 1000); return Math.max(0, Math.round(us));
  }
  // tone(): the pin drives the buzzer with a square wave; the IDE plays that pitch.
  const toneTimers = {};
  function tone(p, hz, dur) {
    check(); if (!valid(p, 'tone')) return;
    const s = pin(p); s.mode = 'OUTPUT'; s.pwm = 128; s.value = 1; s.tone = hz;
    hooks.onTone?.(p, hz);
    clearTimeout(toneTimers[p]);
    if (dur) toneTimers[p] = setTimeout(() => noTone(p), dur);
  }
  function noTone(p) { const s = pin(p); s.pwm = null; s.value = 0; s.tone = 0; clearTimeout(toneTimers[p]); hooks.onTone?.(p, 0); }

  // ESP32 PWM (ledc): core 3 works by pin, core 2 by channel.
  const ledcBits = {}, ledcChan = {}, chanBits = {};
  const ledc = {
    ledcAttach(p, freq, bits = 8) { ledcBits[p] = bits; setPwm(p, 0, 'ledcAttach'); return true; },
    ledcAttachChannel(p, freq, bits = 8, ch) { ledcBits[p] = bits; (ledcChan[ch] ||= []).push(p); chanBits[ch] = bits; return true; },
    ledcSetup(ch, freq, bits = 8) { chanBits[ch] = bits; return freq; },
    ledcAttachPin(p, ch) { (ledcChan[ch] ||= []).push(p); setPwm(p, 0, 'ledcAttachPin'); },
    ledcDetach(p) { pin(p).pwm = null; delete ledcBits[p]; }, ledcDetachPin(p) { pin(p).pwm = null; },
    ledcWrite(x, duty) {
      if (ledcBits[x] !== undefined) return setPwm(x, (duty / (2 ** ledcBits[x] - 1)) * 255, 'ledcWrite');
      if (ledcChan[x]) { for (const p of ledcChan[x]) setPwm(p, (duty / (2 ** (chanBits[x] ?? 8) - 1)) * 255, 'ledcWrite'); return; }
      if (B.gpios.includes(x)) return setPwm(x, (duty / 255) * 255, 'ledcWrite');
      warn(`ledcWrite(${x}): attach the pin first with ledcAttach(pin, freq, bits).`);
    },
    ledcRead(x) { const p = ledcBits[x] !== undefined ? x : ledcChan[x]?.[0]; return p == null ? 0 : Math.round(((pins[p]?.pwm || 0) / 255) * (2 ** (ledcBits[p] ?? chanBits[x] ?? 8) - 1)); },
    ledcWriteTone(x, hz) { const ps = ledcBits[x] !== undefined ? [x] : ledcChan[x] || [x]; for (const p of ps) { if (hz) tone(p, hz); else noTone(p); } return hz; },
    ledcWriteNote(x, note, oct) { const f = 440 * 2 ** ((['C', 'Cs', 'D', 'Eb', 'E', 'F', 'Fs', 'G', 'Gs', 'A', 'Bb', 'B'].indexOf(note) - 9) / 12 + (oct - 4)); return ledc.ledcWriteTone(x, f); },
    ledcChangeFrequency() { return true; },
  };

  /* ----- libraries ----- */
  // A 128×64 frame is 1024 bytes plus addressing, 9 bits a byte on the I2C bus: about 24 ms at 400 kHz, 95 ms at the default 100 kHz.
  let i2cHz = 100000;
  const display = createDisplay(hooks.onShow, i2cOk, warn, { transfer: () => sleep((1060 * 9 * 1000) / i2cHz) });
  let oledMade = false;
  function __oled() { if (oledMade) warn('Only one display is on the bench: a second display object shares it.'); oledMade = true; return display; }
  let u8 = null;
  function __u8g2() { return (u8 ||= createU8g2(display, warn)); }
  // Servo library: write(angle) moves the horn of a servo whose SIG is wired to the attached pin.
  function __servo() {
    let at = null, angle = 90, minUs = 544, maxUs = 2400;
    const set = (a) => { angle = Math.max(0, Math.min(180, Math.round(a))); if (at != null) pin(at).servo = angle; };
    return {
      attach(p, mn, mx) { check(); if (!valid(p, 'Servo.attach')) return 0; at = p; if (mn) minUs = mn; if (mx) maxUs = mx; Object.assign(pin(p), { mode: 'SERVO', servo: angle }); return 1; },
      detach() { if (at != null) pin(at).mode = null; at = null; },
      write(a) { check(); if (at == null) warn('Servo.write before attach(pin): the servo does not know which pin to use.'); if (a > 200) set(((a - minUs) / (maxUs - minUs)) * 180); else set(a); },
      writeMicroseconds(us) { set(((us - minUs) / (maxUs - minUs)) * 180); },
      read: () => angle, readMicroseconds: () => Math.round(minUs + (angle / 180) * (maxUs - minUs)), attached: () => at != null, setPeriodHertz() {},
    };
  }
  // DHT library: temperature and humidity from the DHT11 wired to that pin, or NaN when it does not answer.
  function __dht(p, type = 11) {
    const read = (key) => {
      check();
      const d = io.dht?.(p);
      if (!d || !d.powered) { warn(`The DHT on pin ${p} is not answering: check its DATA, VCC and GND wires.`); return NaN; }
      const v = d[key] + (Math.random() - 0.5) * 0.4;
      return type === 22 ? Math.round(v * 10) / 10 : Math.round(v);
    };
    return { begin() {}, read: () => true, readTemperature: (f) => { const t = read('temp'); return f ? t * 1.8 + 32 : t; }, readHumidity: () => read('hum'),
      computeHeatIndex: (t, h, f) => (f === false ? t : t), convertCtoF: (c) => c * 1.8 + 32, convertFtoC: (f) => (f - 32) / 1.8 };
  }
  // NewPing: the distance the HC-SR04 on those pins sees.
  function __newping(trig, echo, maxCm = 500) {
    const us = (max = maxCm) => {
      check();
      const e = io.echo(echo);
      if (!e) { warn(`NewPing: nothing is wired to the echo pin ${echo}.`); return 0; }
      if (!e.powered) { warn('The HC-SR04 is not powered: wire VCC and GND.'); return 0; }
      if (!e.trig.includes(trig) && trig !== echo) { warn(`NewPing: pin ${trig} is not wired to the sensor's TRIG.`); return 0; }
      if (e.distance > max || e.distance < 2) return 0;
      return Math.round(e.distance * 57 + noise(10));
    };
    return { ping: us, ping_cm: (m) => Math.round(us(m) / 57), ping_in: (m) => Math.round(us(m) / 146), ping_median: (n = 5, m) => us(m), convert_cm: (u) => Math.round(u / 57), convert_in: (u) => Math.round(u / 146), timer_stop() {} };
  }
  // EEPROM and Preferences keep their data on this computer, like a real board keeps it through a reset.
  const storeKey = `cbh-eeprom-${B.id}`;
  const load = () => { try { return JSON.parse(localStorage.getItem(storeKey) || '{}'); } catch { return {}; } };
  const save = (o) => { try { localStorage.setItem(storeKey, JSON.stringify(o)); } catch { /* storage blocked */ } };
  const ee = load(); ee.bytes ||= {}; ee.vals ||= {}; ee.prefs ||= {};
  const eeSize = avr ? (B.id === 'mega' ? 4096 : 1024) : 4096;
  const EEPROM = new Proxy({
    begin() { return true; }, end() {}, commit() { save(ee); return true; }, length: () => eeSize,
    read: (a) => ee.bytes[a] ?? 255,
    write(a, v) { if (a < 0 || a >= eeSize) { warn(`EEPROM address ${a} is outside 0…${eeSize - 1}.`); return; } ee.bytes[a] = conv('uint8', v); delete ee.vals[a]; if (avr) save(ee); },
    update(a, v) { EEPROM.write(a, v); },
    put(a, v) { ee.vals[a] = v instanceof CBuf ? v.toString() : typeof v === 'object' ? JSON.parse(JSON.stringify(v)) : v; if (avr) save(ee); return v; },
    get(a, like) { if (a in ee.vals) { const v = ee.vals[a]; return like && typeof like === 'object' && !(like instanceof CBuf) ? Object.assign(Object.create(Object.getPrototypeOf(like)), v) : v; } return typeof like === 'number' ? (ee.bytes[a] ?? 255) : like; },
  }, { get: (t, k) => (typeof k === 'string' && /^\d+$/.test(k) ? t.read(+k) : t[k]), set: (t, k, v) => { if (/^\d+$/.test(k)) t.write(+k, v); return true; } });
  function __prefs() {
    let ns = 'default';
    const box = () => (ee.prefs[ns] ||= {});
    const put = (k, v) => { box()[k] = v; save(ee); return 1; }, get = (k, d) => (k in box() ? box()[k] : d);
    const p = { begin(n) { ns = str(n); return true; }, end() {}, clear() { ee.prefs[ns] = {}; save(ee); return true; }, remove(k) { delete box()[k]; save(ee); return true; }, isKey: (k) => k in box(), freeEntries: () => 400 };
    for (const t of ['Char', 'UChar', 'Short', 'UShort', 'Int', 'UInt', 'Long', 'ULong', 'Long64', 'ULong64', 'Float', 'Double', 'Bool', 'String', 'Bytes']) { p[`put${t}`] = (k, v) => put(k, t === 'String' ? str(v) : v); p[`get${t}`] = (k, d = t === 'String' ? '' : t === 'Bool' ? false : 0) => get(k, d); }
    return p;
  }
  // Wire: the display answers at 0x3C/0x3D when it is wired to the board's I2C pins.
  let txAddr = 0;
  const Wire = {
    begin(a, b) { if (typeof a === 'number' && typeof b === 'number') { sda = a; scl = b; } return true; }, setClock(hz) { if (hz > 0) i2cHz = Math.min(hz, 1000000); }, setPins(a, b) { sda = a; scl = b; },
    beginTransmission(a) { txAddr = a; }, write: () => 1, endTransmission: () => ((txAddr === 0x3c || txAddr === 0x3d) && i2cOk() ? 0 : 2),
    requestFrom: () => 0, available: () => 0, read: () => -1, end() {},
  };

  /* ----- C library helpers ----- */
  const cstr = (v) => str(v);
  const into = (buf, text) => { if (buf instanceof CBuf) buf.set(text); return buf; };
  const isCh = (re) => (c) => re.test(typeof c === 'number' ? String.fromCharCode(c) : str(c)[0] || '');
  const chars = {
    isDigit: isCh(/[0-9]/), isdigit: isCh(/[0-9]/), isAlpha: isCh(/[A-Za-z]/), isalpha: isCh(/[A-Za-z]/), isAlphaNumeric: isCh(/[A-Za-z0-9]/), isalnum: isCh(/[A-Za-z0-9]/),
    isSpace: isCh(/[ \t\n\r\f\v]/), isspace: isCh(/[ \t\n\r\f\v]/), isWhitespace: isCh(/[ \t]/), isUpperCase: isCh(/[A-Z]/), isupper: isCh(/[A-Z]/), isLowerCase: isCh(/[a-z]/), islower: isCh(/[a-z]/),
    isPunct: isCh(/[!-/:-@[-`{-~]/), ispunct: isCh(/[!-/:-@[-`{-~]/), isHexadecimalDigit: isCh(/[0-9A-Fa-f]/), isxdigit: isCh(/[0-9A-Fa-f]/), isAscii: (c) => code(c) < 128,
    isControl: (c) => code(c) < 32 || code(c) === 127, iscntrl: (c) => code(c) < 32 || code(c) === 127, isPrintable: (c) => code(c) >= 32 && code(c) < 127, isprint: (c) => code(c) >= 32 && code(c) < 127, isGraph: (c) => code(c) > 32 && code(c) < 127,
    toupper: (c) => { const n = code(c); return n >= 97 && n <= 122 ? n - 32 : n; }, tolower: (c) => { const n = code(c); return n >= 65 && n <= 90 ? n + 32 : n; }, toAscii: (c) => code(c) & 127,
  };
  const cfuncs = {
    strlen: (s) => cstr(s).length,
    strcpy: (d, s) => into(d, cstr(s)), strncpy: (d, s, n) => into(d, cstr(s).slice(0, n)), strcat: (d, s) => into(d, cstr(d) + cstr(s)), strncat: (d, s, n) => into(d, cstr(d) + cstr(s).slice(0, n)),
    strcmp: (a, b) => Math.sign(cstr(a).localeCompare(cstr(b), 'en', { sensitivity: 'variant' })) || (cstr(a) === cstr(b) ? 0 : cstr(a) < cstr(b) ? -1 : 1),
    strncmp: (a, b, n) => cfuncs.strcmp(cstr(a).slice(0, n), cstr(b).slice(0, n)), strcasecmp: (a, b) => cfuncs.strcmp(cstr(a).toLowerCase(), cstr(b).toLowerCase()),
    strstr: (h, n) => { const i = cstr(h).indexOf(cstr(n)); return i < 0 ? null : new CBuf(0, cstr(h).slice(i)); },
    strchr: (h, c) => { const i = cstr(h).indexOf(typeof c === 'number' ? String.fromCharCode(c) : cstr(c)); return i < 0 ? null : new CBuf(0, cstr(h).slice(i)); },
    strrchr: (h, c) => { const i = cstr(h).lastIndexOf(typeof c === 'number' ? String.fromCharCode(c) : cstr(c)); return i < 0 ? null : new CBuf(0, cstr(h).slice(i)); },
    atoi: (s) => parseInt(cstr(s), 10) || 0, atol: (s) => parseInt(cstr(s), 10) || 0, atof: (s) => parseFloat(cstr(s)) || 0,
    strtol: (s, e, b = 10) => parseInt(cstr(s), b) || 0, strtoul: (s, e, b = 10) => (parseInt(cstr(s), b) || 0) >>> 0, strtod: (s) => parseFloat(cstr(s)) || 0, strtof: (s) => parseFloat(cstr(s)) || 0,
    itoa: (v, buf, base = 10) => into(buf, Math.trunc(v).toString(base)), ltoa: (v, buf, base = 10) => into(buf, Math.trunc(v).toString(base)), utoa: (v, buf, base = 10) => into(buf, (v >>> 0).toString(base)), ultoa: (v, buf, base = 10) => into(buf, (v >>> 0).toString(base)),
    dtostrf: (v, w, p, buf) => into(buf, Number(v?.__float ?? v).toFixed(p).padStart(Math.abs(w), ' ')),
    sprintf: (buf, f, ...a) => { const t = printf(avr, warn, f, ...a); into(buf, t); return t.length; },
    snprintf: (buf, n, f, ...a) => { const t = printf(avr, warn, f, ...a); into(buf, t.slice(0, Math.max(0, n - 1))); return t.length; },
    memset: (buf, v, n) => { if (buf instanceof CBuf) buf.b.fill(v, 0, n); else if (Array.isArray(buf)) buf.fill(v, 0, n); return buf; },
    memcpy: (d, s, n) => { for (let i = 0; i < n; i++) d[i] = s[i]; return d; },
  };

  /* ----- what the translated sketch can use ----- */
  const fontObjects = Object.fromEntries(Object.keys(FONTS).map((k) => [k, { __font: k }]));
  const ESP = { restart() { throw new Restart(); }, getFreeHeap: () => 248000, getHeapSize: () => 327680, getChipModel: () => (B.id === 'esp32c3' ? 'ESP32-C3' : B.id === 'esp32s3' ? 'ESP32-S3' : 'ESP32-D0WDQ6'), getChipRevision: () => 3, getCpuFreqMHz: () => 240, getEfuseMac: () => 0x24a1600b2c3d, getChipCores: () => 2, getFlashChipSize: () => 4194304, getSketchSize: () => 284000, getFreeSketchSpace: () => 1310720 };
  const api = {
    ...PITCHES,
    Serial, Serial1: makeSerial(), Serial2: makeSerial(), SerialUSB: Serial, Wire, SPI: { begin() {}, end() {}, transfer: () => 0, beginTransaction() {}, endTransaction() {} }, EEPROM, ESP,
    __oled, __u8g2, __servo, __dht, __newping, __prefs, ESP32PWM: { allocateTimer() {} }, ...fontObjects,
    DHT11: 11, DHT12: 12, DHT21: 21, DHT22: 22, AM2301: 21, U8G2_R0: 0, U8G2_R1: 1, U8G2_R2: 2, U8G2_R3: 3, U8X8_PIN_NONE: 255, OLED_RESET: -1,
    SH110X_WHITE: 1, SH110X_BLACK: 0, SH110X_INVERSE: 2, SSD1306_WHITE: 1, SSD1306_BLACK: 0, SSD1306_INVERSE: 2, WHITE: 1, BLACK: 0, INVERSE: 2, SSD1306_SWITCHCAPVCC: 2, SSD1306_EXTERNALVCC: 1,
    // pins and time
    pinMode(p, m) { check(); if (!valid(p, 'pinMode')) return; if (m === 'OUTPUT' && B.inputOnly.includes(p)) warn(`GPIO ${p} is input-only and cannot be an OUTPUT.`); if (m === 'INPUT_PULLDOWN' && avr) warn('INPUT_PULLDOWN does not exist on AVR boards like the Uno: use INPUT with a resistor to GND.'); pin(p).mode = m; },
    digitalWrite, digitalRead: (p) => digitalRead(p), analogRead,
    analogWrite(p, v) { if (avr && ![3, 5, 6, 9, 10, 11].includes(p) && B.id === 'uno') warn(`analogWrite(${p}): on the Uno only pins 3, 5, 6, 9, 10 and 11 can do PWM (marked ~).`); setPwm(p, (v / (2 ** pwmBits - 1)) * 255, 'analogWrite'); },
    analogReadResolution(b) { adcBits = b; }, analogWriteResolution(b) { pwmBits = b; }, analogWriteFrequency() {}, analogSetAttenuation() {}, analogSetPinAttenuation() {}, analogReference() {},
    analogReadMilliVolts(p) { const f = io.analog(p); return Math.round((f ?? 0) * (B.logic || 3.3) * 1000); },
    dacWrite(p, v) { setPwm(p, v, 'dacWrite'); },
    touchRead(p) { warn('touchRead: raw touch pads are not simulated. Use the TTP223 touch sensor module on a digital pin.'); return 70; },
    temperatureRead: () => 47.5, hallRead: () => 0, esp_random: () => (Math.random() * 4294967296) >>> 0, yield: () => sleep(0),
    delay: (ms) => { check(); return sleep(Number(ms) || 0); }, delayMicroseconds: (us) => { check(); return us >= 1000 ? sleep(us / 1000) : Promise.resolve(); },
    vTaskDelay: (t) => { check(); return sleep(Number(t) || 0); }, pdMS_TO_TICKS: (ms) => ms, portTICK_PERIOD_MS: 1, portTICK_RATE_MS: 1, xTaskGetTickCount: () => Math.floor(performance.now() - start),
    millis: () => Math.floor(performance.now() - start), micros: () => Math.floor((performance.now() - start) * 1000),
    pulseIn, pulseInLong: pulseIn, tone, noTone, ...ledc,
    shiftOut(dp, cp, order, val) { for (let i = 0; i < 8; i++) { digitalWrite(dp, order === 1 ? (val >> i) & 1 : (val >> (7 - i)) & 1); digitalWrite(cp, 1); digitalWrite(cp, 0); } },
    shiftIn(dp, cp, order) { let v = 0; for (let i = 0; i < 8; i++) { digitalWrite(cp, 1); const b = digitalRead(dp); v |= order === 1 ? b << i : b << (7 - i); digitalWrite(cp, 0); } return v; },
    LSBFIRST: 1, MSBFIRST: 0,
    attachInterrupt(p, fn, mode) { check(); isrs.set(p, { fn, mode: mode || 'CHANGE', last: digitalRead(p, true), busy: false }); if (!isrTimer) isrTimer = setInterval(() => { if (!stopped) pollInterrupts(); }, 2); },
    detachInterrupt(p) { isrs.delete(p); }, digitalPinToInterrupt: (p) => p, interrupts() {}, noInterrupts() {}, sei() {}, cli() {},
    RISING: 'RISING', FALLING: 'FALLING', CHANGE: 'CHANGE', ONLOW: 'LOW', ONHIGH: 'HIGH',
    HIGH: 1, LOW: 0, INPUT: 'INPUT', OUTPUT: 'OUTPUT', INPUT_PULLUP: 'INPUT_PULLUP', INPUT_PULLDOWN: 'INPUT_PULLDOWN', OUTPUT_OPEN_DRAIN: 'OUTPUT', ANALOG: 'INPUT',
    LED_BUILTIN: B.ledBuiltin, ...B.aliases, DEC: 10, HEX: 16, BIN: 2, OCT: 8,
    // maths
    map: (x, a, b, c, d) => (b === a ? c : Math.trunc(((x - a) * (d - c)) / (b - a) + c)), constrain: (x, a, b) => Math.min(b, Math.max(a, x)),
    random: (a, b) => (b === undefined ? Math.floor(Math.random() * a) : Math.floor(a + Math.random() * (b - a))), randomSeed() {},
    abs: Math.abs, fabs: Math.abs, labs: Math.abs, min: Math.min, max: Math.max, fmin: Math.min, fmax: Math.max, sqrt: Math.sqrt, cbrt: Math.cbrt, pow: Math.pow, sq: (x) => x * x, hypot: Math.hypot,
    sin: Math.sin, cos: Math.cos, tan: Math.tan, asin: Math.asin, acos: Math.acos, atan: Math.atan, atan2: Math.atan2, exp: Math.exp, log: Math.log, log10: Math.log10, log2: Math.log2,
    floor: Math.floor, ceil: Math.ceil, round: Math.round, trunc: Math.trunc, lround: Math.round, fmod: (a, b) => a % b, isnan: Number.isNaN, isinf: (x) => x === Infinity || x === -Infinity,
    PI: Math.PI, HALF_PI: Math.PI / 2, TWO_PI: Math.PI * 2, DEG_TO_RAD: Math.PI / 180, RAD_TO_DEG: 180 / Math.PI, EULER: Math.E, M_PI: Math.PI,
    radians: (d) => (d * Math.PI) / 180, degrees: (r) => (r * 180) / Math.PI,
    INT_MAX: avr ? 32767 : 2147483647, INT_MIN: avr ? -32768 : -2147483648, LONG_MAX: 2147483647, LONG_MIN: -2147483648, UINT_MAX: avr ? 65535 : 4294967295, ULONG_MAX: 4294967295,
    bitRead: (x, n) => (x >> n) & 1, bit: (n) => 2 ** n, highByte: (x) => (x >> 8) & 0xff, lowByte: (x) => x & 0xff, word: (h, l) => (l === undefined ? h & 0xffff : ((h & 0xff) << 8) | (l & 0xff)), makeWord: (h, l) => ((h & 0xff) << 8) | (l & 0xff),
    __bitSet: (x, n) => x | (2 ** n), __bitClear: (x, n) => x & ~(2 ** n), __bitWrite: (x, n, b) => (b ? x | (2 ** n) : x & ~(2 ** n)),
    ...chars, ...cfuncs,
    // the translator's helpers
    __c: conv, __f: (v) => Number(v?.__float ?? (typeof v === 'string' ? v.charCodeAt(0) : v)),
    __idiv(a, b) {
      a = Number(a?.__float ?? a); b = Number(b?.__float ?? b);
      if (b === 0) { if (!avr) throw new Error('Integer divide by zero: a real ESP32 crashes and restarts here (Guru Meditation Error).'); warn('Division by zero: on the Uno the result is garbage (here -1).'); return -1; }
      return Math.trunc(a / b);
    },
    __F: (v) => (typeof v === 'number' ? { __float: v, [Symbol.toPrimitive]: (hint) => (hint === 'number' ? v : fmt({ __float: v })) } : v), __chr: (v) => (typeof v === 'number' ? String.fromCharCode(v) : str(v)),
    __cc: (c) => (c === undefined ? 0 : typeof c === 'string' ? c.charCodeAt(0) || 0 : c), __ccat: (s, i) => (s.charCodeAt(i) || 0),
    __cbuf: (n, init) => new CBuf(n, init), __tick,
    __arr(dims, fill) { const make = (d) => (d.length === 1 ? Array.from({ length: Math.max(0, d[0]) }, fill) : Array.from({ length: Math.max(0, d[0]) }, () => make(d.slice(1)))); return make(dims); },
    __pad(arr, dims, fill) { const pad = (a, d) => { if (d.length > 1) a.forEach((x, i) => { if (Array.isArray(x)) pad(x, d.slice(1)); }); while (d[0] && a.length < d[0]) a.push(d.length > 1 ? api.__arr(d.slice(1), fill) : fill()); return a; }; return pad(arr, dims); },
    __copy: (v) => (v && typeof v === 'object' && !(v instanceof CBuf) ? Object.assign(Object.create(Object.getPrototypeOf(v)), JSON.parse(JSON.stringify(v))) : v),
    __sizeof(x) {
      const sizes = { char: 1, byte: 1, bool: 1, boolean: 1, uint8_t: 1, int8_t: 1, short: 2, int16_t: 2, uint16_t: 2, word: 2, int: avr ? 2 : 4, 'unsigned int': avr ? 2 : 4, long: 4, 'unsigned long': 4, float: 4, double: avr ? 4 : 8, uint32_t: 4, int32_t: 4, 'long long': 8, uint64_t: 8, int64_t: 8, size_t: avr ? 2 : 4 };
      if (typeof x === 'string' && sizes[x]) return sizes[x];
      if (x instanceof CBuf) return x.b.length;
      if (Array.isArray(x)) return x.length * (Array.isArray(x[0]) ? api.__sizeof(x[0]) : typeof x[0] === 'object' && x[0] ? 4 * Object.keys(x[0]).length : avr ? 2 : 4);
      if (typeof x === 'string') return x.length + 1;
      if (x && typeof x === 'object') return 4 * Object.keys(x).length;
      return avr ? 2 : 4;
    },
    __s_replace: (s, a, b) => str(s).split(typeof a === 'number' ? String.fromCharCode(a) : str(a)).join(typeof b === 'number' ? String.fromCharCode(b) : str(b)),
    __s_remove: (s, i, n) => (n === undefined ? str(s).slice(0, i) : str(s).slice(0, i) + str(s).slice(i + n)),
    __s_setCharAt: (s, i, c) => (i < str(s).length ? str(s).slice(0, i) + (typeof c === 'number' ? String.fromCharCode(c) : str(c)) + str(s).slice(i + 1) : str(s)),
    __s_concat: (s, x) => str(s) + str(x),
    // Arduino's String(): String(3.14159) is "3.14", String(255, HEX) is "FF".
    String: (v = '', f) => {
      if (v && typeof v === 'object' && v.__float !== undefined) return fmt(v, f);
      if (typeof v === 'number') { if (Number.isInteger(v) && [2, 8, 16].includes(f)) return (v >>> 0).toString(f).toLowerCase(); if (!Number.isInteger(v) || typeof f === 'number' && f !== 10) return v.toFixed(typeof f === 'number' && f < 10 ? f : 2); return String(v); }
      return str(v);
    },
  };
  // Arduino String methods, on JavaScript strings.
  if (!String.prototype.toInt) {
    Object.defineProperties(String.prototype, {
      toInt: { value() { return parseInt(this, 10) || 0; } }, toFloat: { value() { return parseFloat(this) || 0; } }, toDouble: { value() { return parseFloat(this) || 0; } },
      equals: { value(o) { return String(this) === str(o); } }, equalsIgnoreCase: { value(o) { return String(this).toLowerCase() === str(o).toLowerCase(); } },
      compareTo: { value(o) { return String(this) < str(o) ? -1 : String(this) > str(o) ? 1 : 0; } }, c_str: { value() { return String(this); } }, reserve: { value() { return true; } },
      isEmpty: { value() { return this.length === 0; } }, toCharArray: { value(buf, n) { into(buf, String(this).slice(0, (n ?? 1e9) - 1)); } },
      getBytes: { value(buf, n) { for (let i = 0; i < Math.min(n, this.length); i++) buf[i] = this.charCodeAt(i); } },
    });
  }

  async function run(source) {
    const { code: js, hasSerialEvent } = translate(source, { board: B });
    const names = Object.keys(api);
    // The sketch runs in its own scope, so its own names (#define WHITE, OLED_RESET, PI …) win over the simulator's.
    const factory = new Function(...names, `return (function () { ${js}\n;return { setup, loop, serialEvent: typeof serialEvent === 'function' ? serialEvent : null }; })();`);
    for (;;) {
      const { setup, loop, serialEvent } = factory(...names.map((n) => api[n]));
      start = performance.now(); lastYield = start;
      try {
        await setup();
        while (!stopped) {
          await loop();
          if (hasSerialEvent && input.length && serialEvent) await serialEvent();
          // loop() runs back to back like on a real board; the page gets a turn every 12 ms.
          const now = performance.now(); if (now - lastYield > 12) { lastYield = now; await sleep(0); }
        }
        return;
      } catch (err) {
        if (err instanceof Stop) return;
        if (err instanceof Restart) { hooks.onSerial('\n[sim] ESP.restart(): the board resets and runs setup() again.\n', 'sys'); isrs.clear(); continue; }
        throw err;
      }
    }
  }

  return {
    pins, run,
    get baud() { return baud; },
    send(text) { for (const ch of text) input.push(ch); },
    stop() { stopped = true; for (const id of timers) clearTimeout(id); clearInterval(isrTimer); for (const p of Object.keys(toneTimers)) clearTimeout(toneTimers[p]); for (const p of Object.keys(pins)) if (pins[p].tone) hooks.onTone?.(+p, 0); display.stopscroll?.(); },
  };
}

/** Line number of a runtime error inside the sketch, if the engine reports one. */
export function errorLine(err) {
  const m = /<anonymous>:(\d+):\d+/.exec(err?.stack || '');
  return m ? Math.max(1, +m[1] - 2) : null;
}
