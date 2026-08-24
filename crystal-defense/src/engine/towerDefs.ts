import { TowerDef, TowerId } from "./types";

export const TOWER_DEFS: Record<TowerId, TowerDef> = {
  arrow: {
    id: "arrow",
    name: "Арбалет",
    description: "Дешёвая башня, быстро стреляет по одной цели.",
    cost: 40,
    baseDamage: 8,
    baseRange: 2.6,
    baseFireRate: 1.6,
    projectileSpeed: 9,
    color: "#7dd3fc",
    icon: "🏹",
  },
  cannon: {
    id: "cannon",
    name: "Пушка",
    description: "Урон по области, медленная перезарядка.",
    cost: 70,
    baseDamage: 16,
    baseRange: 2.2,
    baseFireRate: 0.7,
    splashRadius: 1.15,
    projectileSpeed: 6,
    color: "#fb923c",
    icon: "💣",
  },
  frost: {
    id: "frost",
    name: "Мороз",
    description: "Слабый урон, но замедляет врагов.",
    cost: 55,
    baseDamage: 4,
    baseRange: 2.4,
    baseFireRate: 1.0,
    slowFactor: 0.45,
    slowDuration: 1.8,
    projectileSpeed: 7,
    color: "#a5f3fc",
    icon: "❄️",
  },
  sniper: {
    id: "sniper",
    name: "Снайпер",
    description: "Огромный урон и дальность, редкие выстрелы.",
    cost: 110,
    baseDamage: 55,
    baseRange: 4.4,
    baseFireRate: 0.35,
    projectileSpeed: 15,
    color: "#c4b5fd",
    icon: "🎯",
  },
};

export const TOWER_ORDER: TowerId[] = ["arrow", "cannon", "frost", "sniper"];

export const MAX_RUN_LEVEL = 10;

export function runUpgradeCost(defId: TowerId, runLevel: number): number {
  const base = TOWER_DEFS[defId].cost;
  return Math.round(base * 0.5 * runLevel);
}

export function runLevelMultiplier(runLevel: number) {
  return 1 + (runLevel - 1) * 0.18;
}

export function runLevelRangeMultiplier(runLevel: number) {
  return 1 + (runLevel - 1) * 0.05;
}

export function runLevelFireRateMultiplier(runLevel: number) {
  return 1 + (runLevel - 1) * 0.05;
}

export function sellRefund(defId: TowerId, runLevel: number): number {
  const base = TOWER_DEFS[defId].cost;
  let spent = base;
  for (let l = 2; l <= runLevel; l++) spent += runUpgradeCost(defId, l);
  return Math.round(spent * 0.6);
}
