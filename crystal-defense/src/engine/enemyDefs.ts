import { BossDef, EnemyDef, EnemyKind } from "./types";

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  grunt: {
    kind: "grunt",
    name: "Слизень",
    baseHp: 27,
    baseSpeed: 1.05,
    baseDamage: 1,
    baseGold: 3,
    color: "#84cc16",
    icon: "🟢",
  },
  runner: {
    kind: "runner",
    name: "Бегун",
    baseHp: 16,
    baseSpeed: 1.9,
    baseDamage: 1,
    baseGold: 4,
    color: "#facc15",
    icon: "🟡",
  },
  brute: {
    kind: "brute",
    name: "Громила",
    baseHp: 72,
    baseSpeed: 0.68,
    baseDamage: 3,
    baseGold: 6,
    color: "#f87171",
    icon: "🔴",
  },
  healer: {
    kind: "healer",
    name: "Целитель",
    baseHp: 32,
    baseSpeed: 0.85,
    baseDamage: 1,
    baseGold: 7,
    color: "#4ade80",
    icon: "💉",
  },
  splitter: {
    kind: "splitter",
    name: "Делитель",
    baseHp: 42,
    baseSpeed: 1.0,
    baseDamage: 2,
    baseGold: 6,
    color: "#c084fc",
    icon: "🟣",
  },
};

export const HEAL_PULSE_INTERVAL = 4;
export const HEAL_PULSE_RADIUS = 1.8;
export const HEAL_PULSE_FRACTION = 0.12;
export const SPLIT_CHILD_HP_FRACTION = 0.4;
export const SPLIT_CHILD_GOLD_FRACTION = 0.3;
export const SPLIT_CHILD_COUNT = 2;

export const BOSS_DEFS: BossDef[] = [
  {
    name: "Хранитель Руин",
    icon: "👹",
    hpMult: 20,
    dmgMult: 6,
    speedMult: 0.55,
    goldMult: 10,
  },
  {
    name: "Кристальный Голем",
    icon: "🗿",
    hpMult: 26,
    dmgMult: 7,
    speedMult: 0.5,
    goldMult: 12,
  },
  {
    name: "Король Пепла",
    icon: "🐉",
    hpMult: 34,
    dmgMult: 9,
    speedMult: 0.5,
    goldMult: 15,
  },
];

export function bossForWave(wave: number): BossDef {
  const cycle = Math.max(0, Math.floor(wave / 5) - 1);
  return BOSS_DEFS[cycle % BOSS_DEFS.length];
}
