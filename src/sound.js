// Buzzer sound, shared by the Simulator and the Maker IDE. Any number of buzzers can be "on"; while at least one
// is, a quiet square tone plays: 2.3 kHz (a typical active buzzer), or the pitch a sketch's tone() asks for. Settings can mute it.
let ctx = null, osc = null, gain = null;
const active = new Map(); // key -> pitch in Hz
let muted = (() => { try { return localStorage.getItem('cbh-sound') === 'off'; } catch { return false; } })();

function update() {
  const want = active.size > 0 && !muted;
  try {
    if (want && !ctx) {
      const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
      ctx = new AC(); osc = ctx.createOscillator(); gain = ctx.createGain();
      osc.type = 'square'; osc.frequency.value = 2300; gain.gain.value = 0; osc.connect(gain).connect(ctx.destination); osc.start();
    }
    if (!ctx) return;
    if (want && ctx.state === 'suspended') ctx.resume();
    if (want) osc.frequency.setTargetAtTime([...active.values()].pop() || 2300, ctx.currentTime, 0.005);
    gain.gain.setTargetAtTime(want ? 0.03 : 0, ctx.currentTime, 0.01);
  } catch { /* audio not available */ }
}

/** Mark one buzzer (by any unique key) as sounding or silent. */
export function buzz(key, on, hz = 2300) {
  if (on ? active.get(key) === hz : !active.has(key)) return;
  if (on) active.set(key, hz); else active.delete(key);
  update();
}
/** Silence every buzzer from one source (e.g. when a bench is cleared or hidden). */
export function silence(prefix) { for (const k of [...active.keys()]) if (String(k).startsWith(prefix)) active.delete(k); update(); }
export const isMuted = () => muted;
export function setMuted(m) { muted = !!m; try { localStorage.setItem('cbh-sound', muted ? 'off' : 'on'); } catch { /* storage blocked */ } update(); }
