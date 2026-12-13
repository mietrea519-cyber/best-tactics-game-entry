// Sound: tiny WebAudio synth — no files, no network. Each action has a
// short motif so a turn can be followed by ear as well as by eye.

let audioContext = null;
let muted = false;

export function unlockAudio() {
  if (audioContext) {
    if (audioContext.state === 'suspended') audioContext.resume();
    return;
  }
  const Ctor = window.AudioContext || window.webkitAudioContext;
  if (Ctor) audioContext = new Ctor();
}

export function toggleMute() {
  muted = !muted;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone(freq, start, length, type, gain) {
  if (!audioContext || muted) return;
  const t0 = audioContext.currentTime + start;
  const osc = audioContext.createOscillator();
  const amp = audioContext.createGain();
  osc.type = type || 'sine';
  osc.frequency.setValueAtTime(freq, t0);
  amp.gain.setValueAtTime(gain || 0.08, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  osc.connect(amp).connect(audioContext.destination);
  osc.start(t0);
  osc.stop(t0 + length + 0.02);
}

function sweep(from, to, length, type, gain) {
  if (!audioContext || muted) return;
  const t0 = audioContext.currentTime;
  const osc = audioContext.createOscillator();
  const amp = audioContext.createGain();
  osc.type = type || 'sawtooth';
  osc.frequency.setValueAtTime(from, t0);
  osc.frequency.exponentialRampToValueAtTime(Math.max(30, to), t0 + length);
  amp.gain.setValueAtTime(gain || 0.05, t0);
  amp.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
  osc.connect(amp).connect(audioContext.destination);
  osc.start(t0);
  osc.stop(t0 + length + 0.02);
}

export const sfx = {
  select() { tone(660, 0, 0.08, 'triangle', 0.05); },
  move() { tone(330, 0, 0.07, 'triangle', 0.04); tone(392, 0.07, 0.07, 'triangle', 0.04); },
  swordHit() { sweep(900, 220, 0.14, 'sawtooth', 0.06); tone(140, 0.02, 0.12, 'square', 0.05); },
  bowShot() { sweep(1400, 500, 0.16, 'triangle', 0.05); },
  emberBlast() { sweep(300, 60, 0.35, 'sawtooth', 0.09); tone(90, 0, 0.3, 'sine', 0.12); },
  miss() { sweep(700, 900, 0.12, 'sine', 0.04); },
  heal() { tone(523, 0, 0.14, 'sine', 0.06); tone(659, 0.1, 0.14, 'sine', 0.06); tone(784, 0.2, 0.2, 'sine', 0.06); },
  levelUp() { [523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.09, 0.16, 'triangle', 0.07)); },
  death() { sweep(400, 70, 0.4, 'triangle', 0.07); },
  turnStart() { tone(440, 0, 0.1, 'triangle', 0.05); tone(587, 0.09, 0.12, 'triangle', 0.05); },
  victory() { [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, i * 0.13, 0.28, 'triangle', 0.08)); },
  defeat() { [392, 330, 262, 196].forEach((f, i) => tone(f, i * 0.16, 0.3, 'triangle', 0.07)); },
  denied() { tone(180, 0, 0.1, 'square', 0.04); },
};
