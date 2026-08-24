import { MetaSave } from "./types";

const STORAGE_KEY = "td-crystal-defense-save-v1";

export function defaultMetaSave(): MetaSave {
  return {
    gems: 0,
    upgrades: {},
    bestWave: 0,
    totalRuns: 0,
    bossesDefeated: 0,
    itemsFound: 0,
  };
}

export function loadMetaSave(): MetaSave {
  if (typeof window === "undefined") return defaultMetaSave();
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return defaultMetaSave();
    const parsed = JSON.parse(raw);
    return { ...defaultMetaSave(), ...parsed };
  } catch {
    return defaultMetaSave();
  }
}

export function saveMetaSave(save: MetaSave) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // storage unavailable, ignore
  }
}
