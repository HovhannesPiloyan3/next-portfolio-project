import { EnemyKind } from "./types";

export interface SpawnEntry {
  kind: EnemyKind | "boss";
  isElite: boolean;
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
  if (wave >= 4) weights.push(["healer", 2]);
  if (wave >= 6) weights.push(["splitter", 3]);
  const total = weights.reduce((s, [, w]) => s + w, 0);
  let r = Math.random() * total;
  for (const [kind, w] of weights) {
    if (r < w) return kind;
    r -= w;
  }
  return "grunt";
}

export function generateWave(wave: number): WavePlan {
  const isBossWave = wave % 5 === 0;
  const hpScale = 1 + (wave - 1) * 0.17;
  const speedScale = 1 + Math.min((wave - 1) * 0.02, 0.45);
  const dmgScale = 1 + (wave - 1) * 0.11;
  const goldScale = 1 + (wave - 1) * 0.05;
  const eliteChance = Math.min(0.07 + wave * 0.015, 0.38);

  const minionCount = isBossWave
    ? 9 + Math.floor(wave / 5) * 2
    : 6 + Math.floor(wave * 1.3);

  const entries: SpawnEntry[] = [];
  for (let i = 0; i < minionCount; i++) {
    entries.push({
      kind: pickKind(wave),
      isElite: Math.random() < eliteChance,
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
      hpScale,
      speedScale,
      dmgScale,
      goldScale,
    });
  }

  const spawnInterval = Math.max(0.85 - wave * 0.015, 0.38);

  return { wave, isBossWave, entries, spawnInterval };
}
