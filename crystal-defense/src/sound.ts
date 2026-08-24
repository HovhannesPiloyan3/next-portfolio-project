import { RelicRarity, TowerId } from "./engine/types";

const MUTE_KEY = "td-crystal-defense-muted";

let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let muted = readMuted();

function readMuted(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

function writeMuted(value: boolean) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(MUTE_KEY, value ? "1" : "0");
  } catch {
    // ignore
  }
}

function getCtx(): AudioContext | null {
  if (typeof window === "undefined") return null;
  const Ctor = window.AudioContext || (window as any).webkitAudioContext;
  if (!Ctor) return null;
  if (!ctx) {
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 1;
    master.connect(ctx.destination);
  }
  return ctx;
}

export function unlockAudio() {
  const c = getCtx();
  if (c && c.state === "suspended") c.resume().catch(() => {});
}

export function isMuted(): boolean {
  return muted;
}

export function setMuted(value: boolean) {
  muted = value;
  writeMuted(value);
  getCtx();
  if (master && ctx) master.gain.setTargetAtTime(value ? 0 : 1, ctx.currentTime, 0.05);
}

const lastPlayed: Record<string, number> = {};
function throttled(name: string, minIntervalMs: number): boolean {
  const now = performance.now();
  const last = lastPlayed[name] ?? -Infinity;
  if (now - last < minIntervalMs) return false;
  lastPlayed[name] = now;
  return true;
}

interface ToneOpts {
  type?: OscillatorType;
  gain?: number;
  freqEnd?: number;
  delay?: number;
  attack?: number;
}

function tone(freq: number, duration: number, opts: ToneOpts = {}) {
  const c = getCtx();
  if (!c || !master) return;
  const start = c.currentTime + (opts.delay ?? 0);
  const osc = c.createOscillator();
  osc.type = opts.type ?? "sine";
  osc.frequency.setValueAtTime(freq, start);
  if (opts.freqEnd) osc.frequency.exponentialRampToValueAtTime(Math.max(1, opts.freqEnd), start + duration);
  const gainNode = c.createGain();
  const peak = opts.gain ?? 0.15;
  const attack = opts.attack ?? 0.008;
  gainNode.gain.setValueAtTime(0, start);
  gainNode.gain.linearRampToValueAtTime(peak, start + attack);
  gainNode.gain.exponentialRampToValueAtTime(0.001, start + duration);
  osc.connect(gainNode);
  gainNode.connect(master);
  osc.start(start);
  osc.stop(start + duration + 0.02);
}

interface NoiseOpts {
  gain?: number;
  filterStart?: number;
  filterEnd?: number;
  delay?: number;
}

function noiseBurst(duration: number, opts: NoiseOpts = {}) {
  const c = getCtx();
  if (!c || !master) return;
  const start = c.currentTime + (opts.delay ?? 0);
  const bufferSize = Math.max(1, Math.floor(c.sampleRate * duration));
  const buffer = c.createBuffer(1, bufferSize, c.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < bufferSize; i++) data[i] = Math.random() * 2 - 1;
  const src = c.createBufferSource();
  src.buffer = buffer;
  const filter = c.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(opts.filterStart ?? 2000, start);
  if (opts.filterEnd) filter.frequency.exponentialRampToValueAtTime(Math.max(1, opts.filterEnd), start + duration);
  const gainNode = c.createGain();
  const peak = opts.gain ?? 0.2;
  gainNode.gain.setValueAtTime(peak, start);
  gainNode.gain.exponentialRampToValueAtTime(0.001, start + duration);
  src.connect(filter);
  filter.connect(gainNode);
  gainNode.connect(master);
  src.start(start);
  src.stop(start + duration + 0.02);
}

export function sfxShoot(towerId: TowerId) {
  if (!throttled(`shoot:${towerId}`, 45)) return;
  switch (towerId) {
    case "arrow":
      tone(900, 0.05, { type: "triangle", gain: 0.1, freqEnd: 650 });
      break;
    case "cannon":
      tone(150, 0.12, { type: "sine", gain: 0.22, freqEnd: 70 });
      noiseBurst(0.06, { gain: 0.08, filterStart: 900, filterEnd: 200 });
      break;
    case "frost":
      tone(1200, 0.09, { type: "sine", gain: 0.08 });
      tone(1800, 0.09, { type: "sine", gain: 0.05, delay: 0.015 });
      break;
    case "sniper":
      noiseBurst(0.03, { gain: 0.12, filterStart: 3000, filterEnd: 1200 });
      tone(1800, 0.05, { type: "square", gain: 0.07, freqEnd: 900 });
      break;
  }
}

export function sfxExplosion() {
  if (!throttled("explosion", 60)) return;
  noiseBurst(0.16, { gain: 0.22, filterStart: 900, filterEnd: 90 });
}

export function sfxKill(isElite: boolean, isBoss: boolean) {
  if (isBoss) {
    if (!throttled("kill:boss", 100)) return;
    tone(320, 0.4, { type: "sawtooth", gain: 0.22, freqEnd: 80 });
    noiseBurst(0.3, { gain: 0.15, filterStart: 700, filterEnd: 90, delay: 0.05 });
    return;
  }
  if (!throttled("kill", 35)) return;
  tone(isElite ? 620 : 500, isElite ? 0.12 : 0.08, { type: "sine", gain: isElite ? 0.14 : 0.09, freqEnd: 180 });
}

export function sfxCrystalHit() {
  if (!throttled("crystalHit", 150)) return;
  tone(150, 0.16, { type: "square", gain: 0.18, freqEnd: 90 });
  noiseBurst(0.1, { gain: 0.1, filterStart: 500, filterEnd: 120, delay: 0.02 });
}

export function sfxWaveStart(isBoss: boolean) {
  if (isBoss) {
    tone(220, 0.6, { type: "sawtooth", gain: 0.2, freqEnd: 480 });
    tone(110, 0.6, { type: "sine", gain: 0.15, freqEnd: 220, delay: 0.05 });
  } else {
    tone(320, 0.3, { type: "triangle", gain: 0.14, freqEnd: 700 });
  }
}

export function sfxWaveClear() {
  tone(523, 0.12, { type: "triangle", gain: 0.13 });
  tone(659, 0.12, { type: "triangle", gain: 0.13, delay: 0.09 });
  tone(784, 0.18, { type: "triangle", gain: 0.15, delay: 0.18 });
}

export function sfxGold() {
  if (!throttled("gold", 40)) return;
  tone(988, 0.05, { type: "square", gain: 0.07 });
  tone(1319, 0.07, { type: "square", gain: 0.08, delay: 0.045 });
}

export function sfxRelic(rarity: RelicRarity) {
  const notes = rarity === "boss" ? [523, 659, 784, 1046, 1318] : rarity === "rare" ? [587, 740, 932] : [659, 880];
  notes.forEach((f, i) => tone(f, 0.14, { type: "triangle", gain: 0.12, delay: i * 0.06 }));
}

export function sfxBossSpawn() {
  tone(110, 0.8, { type: "sawtooth", gain: 0.22, freqEnd: 55 });
  noiseBurst(0.6, { gain: 0.12, filterStart: 400, filterEnd: 60, delay: 0.1 });
}

export function sfxGameOver() {
  tone(392, 0.25, { type: "sine", gain: 0.16 });
  tone(330, 0.25, { type: "sine", gain: 0.16, delay: 0.22 });
  tone(220, 0.5, { type: "sine", gain: 0.18, delay: 0.44 });
}
