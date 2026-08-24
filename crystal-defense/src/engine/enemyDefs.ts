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
};

export const HEAL_PULSE_INTERVAL = 4;
export const HEAL_PULSE_RADIUS = 1.8;
export const HEAL_PULSE_FRACTION = 0.12;
export const SPLIT_CHILD_HP_FRACTION = 0.4;
export const SPLIT_CHILD_GOLD_FRACTION = 0.3;
export const SPLIT_CHILD_COUNT = 2;
export const BLOCK_CHANCE = 0.3;
// Боссы сопротивляются контролю: замедление у них капается ниже,
// а полный стан (заморозка) на них вообще не действует.
export const BOSS_SLOW_CAP = 0.5;

export interface AffixDef {
  id: "healer" | "aggro" | "blocker" | "splitter";
  name: string;
  icon: string;
  description: string;
}

export const AFFIX_DEFS: AffixDef[] = [
  { id: "healer", name: "Целитель", icon: "💉", description: "Периодически лечит врагов рядом" },
  { id: "aggro", name: "Провокатор", icon: "📢", description: "Оттягивает огонь башен на себя" },
  { id: "blocker", name: "Щит", icon: "🛡️", description: `Блокирует ${Math.round(BLOCK_CHANCE * 100)}% попаданий полностью` },
  { id: "splitter", name: "Делитель", icon: "🟣", description: "При смерти распадается на 2 слабых копии" },
];

// Каждая волна принадлежит цветовому тиру: чем выше волна, тем опаснее
// и заметнее враги. Каждые 5 волн (и их босс) — новый тир, палитра
// зациклена после последнего цвета.
export const TIER_BRACKET_SIZE = 5;
export const TIER_COLORS = ["#4ade80", "#facc15", "#fb923c", "#f87171", "#c084fc", "#f472b6"];
export const TIER_NAMES = ["Зелёный", "Жёлтый", "Оранжевый", "Красный", "Фиолетовый", "Розовый"];

export function tierIndex(wave: number): number {
  return Math.max(0, Math.floor((wave - 1) / TIER_BRACKET_SIZE)) % TIER_COLORS.length;
}

export function tierColor(wave: number): string {
  return TIER_COLORS[tierIndex(wave)];
}

export function tierName(wave: number): string {
  return TIER_NAMES[tierIndex(wave)];
}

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
