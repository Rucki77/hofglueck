// Kleine Synthesizer-Soundeffekte (keine Audiodateien nötig)
import { S } from './game';

let ac: AudioContext | null = null;
let master: GainNode | null = null;
function ctx() {
  if (!ac) {
    try {
      ac = new (window.AudioContext || (window as any).webkitAudioContext)();
      master = ac.createGain(); master.gain.value = 0.5; master.connect(ac.destination);
    } catch { return null; }
  }
  if (ac.state === 'suspended') ac.resume();
  return ac;
}
function tone(freq: number, dur: number, type: OscillatorType = 'sine', vol = 0.2, delay = 0, slide = 0) {
  if (!S?.settings?.sound) return;
  const a = ctx(); if (!a || !master) return;
  const t = a.currentTime + delay;
  const o = a.createOscillator(), g = a.createGain();
  o.type = type; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(30, freq * slide), t + dur);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g); g.connect(master); o.start(t); o.stop(t + dur + 0.05);
}
function noise(dur: number, vol = 0.15, hp = 800) {
  if (!S?.settings?.sound) return;
  const a = ctx(); if (!a || !master) return;
  const buf = a.createBuffer(1, Math.floor(a.sampleRate * dur), a.sampleRate);
  const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  const s = a.createBufferSource(); s.buffer = buf;
  const f = a.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
  const g = a.createGain(); g.gain.value = vol;
  s.connect(f); f.connect(g); g.connect(master); s.start();
}
let lastPop = 0;
let musicTimer: number | null = null;
export const audio = {
  unlock() { ctx(); if (S?.settings?.music) audio.music(true); },
  click() { tone(660, 0.06, 'triangle', 0.08); },
  pop() { const t = performance.now(); if (t - lastPop < 45) return; lastPop = t; const f = 520 + Math.random() * 260; tone(f, 0.09, 'sine', 0.18, 0, 1.8); },
  plant() { const t = performance.now(); if (t - lastPop < 45) return; lastPop = t; tone(180 + Math.random() * 40, 0.08, 'triangle', 0.14, 0, 0.6); },
  coin() { tone(988, 0.08, 'square', 0.06); tone(1319, 0.22, 'square', 0.06, 0.07); },
  error() { tone(200, 0.15, 'sawtooth', 0.06, 0, 0.7); },
  build() { noise(0.12, 0.12, 400); tone(330, 0.12, 'triangle', 0.12, 0.05); tone(494, 0.18, 'triangle', 0.12, 0.13); },
  chop() { noise(0.09, 0.2, 1200); tone(140, 0.1, 'triangle', 0.15, 0, 0.5); },
  quest() { [784, 988, 1175].forEach((f, i) => tone(f, 0.18, 'triangle', 0.12, i * 0.08)); },
  levelup() { [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, 0.3, 'triangle', 0.14, i * 0.1)); tone(1568, 0.6, 'sine', 0.1, 0.5); },
  animal(id: string) {
    const t = performance.now(); if (t - lastPop < 120) return; lastPop = t;
    if (id === 'cow') { tone(150, 0.6, 'sawtooth', 0.07, 0, 0.75); tone(152, 0.6, 'triangle', 0.08, 0, 0.75); }
    else if (id === 'chicken' || id === 'quail' || id === 'duck' || id === 'peacock') { for (let i = 0; i < 3; i++) tone(id === 'duck' ? 380 : 900 + i * 60, 0.07, id === 'duck' ? 'sawtooth' : 'square', 0.04, i * 0.09, 0.8); }
    else if (id === 'pig') { noise(0.18, 0.12, 200); tone(110, 0.2, 'sawtooth', 0.06, 0, 0.8); }
    else if (id === 'sheep' || id === 'goat' || id === 'alpaca') { for (let i = 0; i < 5; i++) tone(320 + (i % 2) * 30, 0.08, 'sawtooth', 0.05, i * 0.07); }
    else if (id === 'dogbark') { tone(420, 0.09, 'sawtooth', 0.08, 0, 0.6); tone(400, 0.09, 'sawtooth', 0.08, 0.16, 0.6); }
    else if (id === 'catmeow') { tone(700, 0.35, 'triangle', 0.07, 0, 1.4); }
    else if (id === 'bee') { tone(220, 0.5, 'sawtooth', 0.03, 0, 1.05); }
    else tone(600, 0.1, 'triangle', 0.06);
  },
  music(on: boolean) {
    if (musicTimer) { clearInterval(musicTimer); musicTimer = null; }
    if (!on) return;
    const scale = [392, 440, 494, 587, 659, 784, 880];
    const chords = [[196, 247, 294], [220, 262, 330], [175, 220, 262], [196, 247, 294]];
    let step = 0;
    musicTimer = window.setInterval(() => {
      if (!S.settings.music || !S.settings.sound || document.hidden) return;
      const bar = Math.floor(step / 8) % 4;
      if (step % 8 === 0) chords[bar].forEach(f => tone(f, 2.2, 'sine', 0.025));
      if (Math.random() < 0.6) tone(scale[Math.floor(Math.random() * scale.length)], 0.5, 'triangle', 0.035);
      step++;
    }, 300);
  },
};
