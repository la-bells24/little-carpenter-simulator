// Short, non-musical tool effects made on the device.
let ctx,
  enabled = true;
export function soundOn(value) {
  enabled = value;
  if (!enabled) hush();
}
export function wakeSound() {
  if (!enabled) return;
  try {
    const C = window.AudioContext || window.webkitAudioContext;
    if (C && !ctx) ctx = new C();
    if (ctx?.state === 'suspended') ctx.resume().catch(() => {});
  } catch {
    /* The visual feedback works without an audio device. */
  }
}
function hit(f, duration, volume, delay = 0, to = f) {
  const start = ctx.currentTime + delay;
  const gain = ctx.createGain();
  let src;
  if (f) {
    src = ctx.createOscillator();
    src.frequency.setValueAtTime(f, start);
    src.frequency.exponentialRampToValueAtTime(to, start + duration);
    src.connect(gain);
  } else {
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = to || 1200;
    const buf = ctx.createBuffer(1, Math.ceil(duration * ctx.sampleRate), ctx.sampleRate);
    const ch = buf.getChannelData(0);
    for (let i = 0; i < ch.length; i++) ch[i] = Math.random() * 2 - 1;
    src = ctx.createBufferSource();
    src.buffer = buf;
    src.connect(filter);
    filter.connect(gain);
  }
  gain.connect(ctx.destination);
  gain.gain.setValueAtTime(0.00001, start);
  gain.gain.exponentialRampToValueAtTime(volume, start + 0.004);
  gain.gain.exponentialRampToValueAtTime(0.00001, start + duration);
  src.start(start);
  src.stop(start + duration);
}
// A tool that is moving. Each call keeps it sounding a moment longer, so the
// noise follows the player's own rhythm and fades as soon as they stop.
const voices = {
  sand: [3100, 0.7, 0.2],
  pencil: [4300, 0.85, 0.14],
  saw: [1650, 1.3, 0.42],
  paint: [850, 0.6, 0.2],
  drill: [1250, 1, 0.17],
  // Finished toys at play.
  roll: [310, 0.9, 0.3],
  slide: [760, 0.8, 0.11],
  whirl: [430, 1.3, 0.24],
};
const loops = {};
function loop(name) {
  const [pitch, focus] = voices[name];
  const gain = ctx.createGain();
  gain.gain.value = 0;
  gain.connect(ctx.destination);
  const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
  const noise = ctx.createBufferSource();
  noise.buffer = buffer;
  noise.loop = true;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = pitch;
  filter.Q.value = focus;
  noise.connect(filter).connect(gain);
  noise.start();
  if (name === 'drill') {
    const motor = ctx.createOscillator();
    const soft = ctx.createBiquadFilter();
    motor.type = 'sawtooth';
    motor.frequency.value = 118;
    soft.frequency.value = 900;
    motor.connect(soft).connect(gain);
    motor.start();
  }
  return gain.gain;
}
export function scrape(name, power = 1) {
  if (!enabled || !ctx) return;
  const volume = (loops[name] ??= loop(name));
  const now = ctx.currentTime;
  volume.cancelScheduledValues(now);
  volume.setTargetAtTime(voices[name][2] * Math.min(1, power), now, 0.015);
  volume.setTargetAtTime(0, now + 0.08, 0.045);
}
// Wood on wood. A harder hit is louder, and no two sound the same.
export function knock(power) {
  if (!enabled || !ctx) return;
  hit(0, 0.05, 0.3 * power, 0, 800 + Math.random() * 1100);
  hit(210 + Math.random() * 260, 0.1, 0.24 * power, 0, 150);
}
// The three chisels on the wall and the three stars. Each rings a little higher.
export function note(i) {
  if (!enabled || !ctx) return;
  const f = [1047, 1319, 1568][i];
  hit(f, 1.1, 0.13, 0, f * 0.997);
  hit(f * 2.76, 0.35, 0.04, 0, f * 2.75);
}
export function fx(name = 'click', power = 1) {
  if (!enabled || !ctx) return;
  switch (name) {
    case 'hammer':
      hit(0, 0.14, 0.64 * power, 0, 1750);
      hit(188, 0.28, 0.35 * power, 0, 93);
      hit(510, 0.15, 0.13 * power, 0, 430);
      break;
    case 'saw':
      hit(0, 0.4, 0.45, 0, 2500);
      hit(0, 0.25, 0.25, 0.1, 610);
      break;
    case 'drill':
      hit(170, 0.4, 0.18, 0, 1040);
      hit(0, 0.38, 0.25);
      break;
    case 'paint':
      hit(0, 0.29, 0.25, 0, 2250);
      hit(580, 0.12, 0.14, 0, 165);
      break;
    case 'fit':
      hit(0, 0.1, 0.24);
      hit(288, 0.17, 0.25, 0, 152);
      hit(510, 0.1, 0.12, 0.08, 370);
      break;
    case 'tick':
      hit(1500, 0.035, 0.05, 0, 900);
      break;
    case 'bell':
      hit(784, 1.5, 0.16, 0, 780);
      hit(1571, 0.9, 0.06, 0, 1566);
      hit(2349, 0.45, 0.035, 0, 2340);
      break;
    case 'chirp':
      hit(2300, 0.09, 0.07, 0, 3500);
      hit(2700, 0.08, 0.07, 0.12, 3900);
      hit(3300, 0.13, 0.06, 0.23, 2500);
      break;
    case 'oops':
      hit(285, 0.24, 0.13, 0, 145);
      break;
    case 'yay':
      for (let i = 0; i < 12; i++) hit(1000 + Math.random() * 1800, 0.13, 0.028, i * 0.04, 3600);
      hit(0, 0.45, 0.08);
      break;
    default:
      hit(670, 0.105, 0.1, 0, 320);
  }
}
let currentSpeech;
export function hush() {
  currentSpeech = null;
  window.speechSynthesis?.cancel();
}
// Some voices read "cm" as two letters and skip the math symbols.
export function spoken(text) {
  return text
    .replace(/([\d.]+) cm\b/g, (_, n) => n + (n === '1' ? ' centimeter' : ' centimeters'))
    .replaceAll('°', ' degrees')
    .replaceAll('÷', 'divided by')
    .replaceAll('×', 'times')
    .replaceAll('−', 'minus')
    .replaceAll('+', 'plus')
    .replaceAll('=', 'equals');
}
export function readAloud(text) {
  if (!enabled || !window.speechSynthesis || !window.SpeechSynthesisUtterance) return null;
  hush();
  const speech = new SpeechSynthesisUtterance(spoken(text));
  speech.lang = 'en-US';
  speech.rate = 0.9;
  const voice = speechSynthesis.getVoices().find((v) => v.lang.startsWith('en') && v.localService);
  if (voice) speech.voice = voice;
  currentSpeech = speech;
  speechSynthesis.speak(speech);
  // A dialog's asynchronous close event can arrive after the next step starts.
  return () => {
    if (currentSpeech === speech) hush();
  };
}
