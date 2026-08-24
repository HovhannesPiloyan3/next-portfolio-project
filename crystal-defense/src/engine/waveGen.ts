import { EnemyKind } from "./types";

export interface SpawnEntry {
  kind: EnemyKind | "boss";
  isElite: boolean;
  hasHealer: boolean;
  hasAggro: boolean;
  hasBlocker: boolean;
  hasSplitter: boolean;
  hpScale: number;
  speedScale: number;
  dmgScale: number;
  goldScale: number;
}

export interface WavePlan {
  wave: number;
  isBossWave: boolean;
  entries: SpawnEntry[];
  spawnInterval: number;
}

function pickKind(wave: number): EnemyKind {
  const weights: [EnemyKind, number][] = [["grunt", 5]];
  if (wave >= 2) weights.push(["runner", 4]);
  if (wave >= 3) weights.push(["brute", 3]);
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [kind, w] of weights) {
    if (r < w) return kind;
    r -= w;
  }
  return "grunt";
}

function eliteChance(wave: number): number {
  return Math.min(0.07 + wave * 0.015, 0.38);
}

function healerChance(wave: number): number {
  return wave >= 4 ? Math.min(0.03 + (wave - 3) * 0.01, 0.22) : 0;
}

function aggroChance(wave: number): number {
  return wave >= 3 ? Math.min(0.03 + (wave - 2) * 0.01, 0.22) : 0;
}

function blockerChance(wave: number): number {
  return wave >= 5 ? Math.min(0.03 + (wave - 4) * 0.011, 0.24) : 0;
}

function splitterChance(wave: number): number {
  return wave >= 6 ? Math.min(0.04 + (wave - 5) * 0.012, 0.26) : 0;
}

// Каждые 10 волн враги получают заметный скачок силы поверх плавного
// роста — иначе билд, собранный на ранних волнах, тянет бесконечно.
function milestoneTier(wave: number): number {
  return Math.floor((wave - 1) / 10);
}

function hpMilestoneMult(wave: number): number {
  return 1 + milestoneTier(wave) * 0.35;
}

function dmgMilestoneMult(wave: number): number {
  return 1 + milestoneTier(wave) * 0.25;
}

export function generateWave(wave: number): WavePlan {
  const isBossWave = wave % 5 === 0;
  const hpScale = (1 + (wave - 1) * 0.2) * hpMilestoneMult(wave);
  const speedScale = 1 + Math.min((wave - 1) * 0.024, 0.5);
  const dmgScale = (1 + (wave - 1) * 0.13) * dmgMilestoneMult(wave);
  const goldScale = 1 + (wave - 1) * 0.05;

  const minionCount = isBossWave
    ? 9 + Math.floor(wave / 5) * 2
    : 7 + Math.floor(wave * 1.4);

  const entries: SpawnEntry[] = [];
  for (let i = 0; i < minionCount; i++) {
    entries.push({
      kind: pickKind(wave),
      isElite: Math.random() < eliteChance(wave),
      hasHealer: Math.random() < healerChance(wave),
      hasAggro: Math.random() < aggroChance(wave),
      hasBlocker: Math.random() < blockerChance(wave),
      hasSplitter: Math.random() < splitterChance(wave),
      hpScale,
      speedScale,
      dmgScale,
      goldScale,
    });
  }

  if (isBossWave) {
    entries.push({
      kind: "boss",
      isElite: false,
      hasHealer: false,
      hasAggro: false,
      hasBlocker: false,
      hasSplitter: false,
      hpScale,
      speedScale,
      dmgScale,
      goldScale,
    });
  }

  const spawnInterval = Math.max(0.85 - wave * 0.015, 0.38);

  return { wave, isBossWave, entries, spawnInterval };
}
