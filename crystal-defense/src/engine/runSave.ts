import { SpawnEntry, WavePlan } from "./waveGen";
import { ChestDrop, EnemyInstance, GamePhase, TowerInstance } from "./types";

const RUN_KEY = "td-crystal-defense-run-v1";
const SAVE_FORMAT_VERSION = 1;

export interface RunSaveData {
  version: number;
  towers: TowerInstance[];
  enemies: EnemyInstance[];
  chests: ChestDrop[];
  relics: string[];
  blocked: string[];
  gold: number;
  crystalHp: number;
  crystalMaxHp: number;
  crystalShields: number;
  wave: number;
  phase: GamePhase;
  time: number;
  spawnQueue: SpawnEntry[];
  spawnTimer: number;
  currentWavePlan: WavePlan | null;
  bossesDefeated: number;
  itemsFound: number;
  shopPurchaseCounts: Record<string, number>;
}

export function saveRun(data: RunSaveData) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(RUN_KEY, JSON.stringify(data));
  } catch {
    // storage unavailable or full, skip silently
  }
}

export function loadRun(): RunSaveData | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(RUN_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as RunSaveData;
    if (data.version !== SAVE_FORMAT_VERSION) return null;
    if (data.phase === "crystal-destroyed" || data.phase === "victory") return null;
    return data;
  } catch {
    return null;
  }
}

export function clearRun() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(RUN_KEY);
  } catch {
    // ignore
  }
}

export function currentSaveVersion(): number {
  return SAVE_FORMAT_VERSION;
}
