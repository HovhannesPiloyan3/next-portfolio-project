import { BossDef, EnemyDef, EnemyKind } from "./types";

export const ENEMY_DEFS: Record<EnemyKind, EnemyDef> = {
  grunt: {
    kind: "grunt",
    name: "Слизень",
    baseHp: 22,
    baseSpeed: 1.05,
    baseDamage: 1,
    baseGold: 3,
    color: "#84cc16",
    icon: "🟢",
  },
  runner: {
    kind: "runner",
    name: "Бегун",
    baseHp: 13,
    baseSpeed: 1.85,
    baseDamage: 1,
    baseGold: 4,
    color: "#facc15",
    icon: "🟡",
  },
  brute: {
    kind: "brute",
    name: "Громила",
    baseHp: 58,
    baseSpeed: 0.68,
    baseDamage: 2,
    baseGold: 6,
    color: "#f87171",
    icon: "🔴",
  },
};

export const BOSS_DEFS: BossDef[] = [
  {
    name: "Хранитель Руин",
    icon: "👹",
    hpMult: 16,
    dmgMult: 5,
    speedMult: 0.55,
    goldMult: 10,
  },
  {
    name: "Кристальный Голем",
    icon: "🗿",
    hpMult: 20,
    dmgMult: 6,
    speedMult: 0.5,
    goldMult: 12,
  },
  {
    name: "Король Пепла",
    icon: "🐉",
    hpMult: 26,
    dmgMult: 7,
    speedMult: 0.5,
    goldMult: 15,
  },
];

export function bossForWave(wave: number): BossDef {
  const cycle = Math.max(0, Math.floor(wave / 5) - 1);
  return BOSS_DEFS[cycle % BOSS_DEFS.length];
}
