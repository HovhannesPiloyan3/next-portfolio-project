import { RelicDef } from "./types";

export const RELIC_DEFS: RelicDef[] = [
  {
    id: "sharp_arrows",
    name: "Заточенные наконечники",
    description: "+15% урон всех башен",
    icon: "🗡️",
    rarity: "common",
  },
  {
    id: "rapid_loader",
    name: "Быстрый механизм",
    description: "+15% скорость атаки",
    icon: "⚙️",
    rarity: "common",
  },
  {
    id: "long_scope",
    name: "Дальний прицел",
    description: "+18% дальность атаки",
    icon: "🔭",
    rarity: "common",
  },
  {
    id: "golden_touch",
    name: "Золотое прикосновение",
    description: "+20% золота с врагов",
    icon: "💰",
    rarity: "common",
  },
  {
    id: "frozen_core",
    name: "Ледяное ядро",
    description: "+25% силы заморозки",
    icon: "🧊",
    rarity: "common",
  },
  {
    id: "blast_powder",
    name: "Взрывной порох",
    description: "+25% радиус взрыва пушек",
    icon: "🧨",
    rarity: "common",
  },
  {
    id: "lucky_coin",
    name: "Счастливая монета",
    description: "+10% шанс критического удара (x2 урон)",
    icon: "🍀",
    rarity: "common",
  },
  {
    id: "crystal_ward",
    name: "Оберег кристалла",
    description: "Блокирует один прорыв врага к кристаллу",
    icon: "🛡️",
    rarity: "rare",
  },
  {
    id: "heart_of_mountain",
    name: "Сердце горы",
    description: "+25 максимального HP кристалла (восстанавливает сразу)",
    icon: "❤️‍🔥",
    rarity: "boss",
    noDrop: true,
  },
  {
    id: "meteor_core",
    name: "Осколок метеора",
    description: "Наносит урон всем врагам на поле сразу при получении",
    icon: "☄️",
    rarity: "boss",
    noDrop: true,
  },
  {
    id: "kings_crown",
    name: "Корона короля",
    description: "+30% урон и +30% золото до конца забега",
    icon: "👑",
    rarity: "boss",
  },
];

// Разовые эффекты — продаются только в лавке за золото, из сундуков не выпадают.
export const ONE_TIME_RELIC_IDS = ["heart_of_mountain", "meteor_core"];

// Уникальные предметы, кардинально меняющие билд конкретной башни.
// Гарантированно падают с мега-боссов (каждая 10-я волна).
export const UNIQUE_RELIC_DEFS: RelicDef[] = [
  {
    id: "arrow_mastery",
    name: "Ливень стрел",
    description: "Арбалеты: +60% урон и стрельба по 2 доп. целям за выстрел",
    icon: "🏹",
    rarity: "unique",
  },
  {
    id: "cannon_mastery",
    name: "Ковровый обстрел",
    description: "Пушки: +70% радиус взрыва, побочный урон без ослабления",
    icon: "💣",
    rarity: "unique",
  },
  {
    id: "frost_mastery",
    name: "Вечная мерзлота",
    description: "Мороз: сила замедления до 95%, дальность действия x2",
    icon: "❄️",
    rarity: "unique",
  },
  {
    id: "sniper_mastery",
    name: "Идеальный выстрел",
    description: "Снайперы: гарантированный крит, добивают цели ниже 50% HP",
    icon: "🎯",
    rarity: "unique",
  },
];

export function relicById(id: string): RelicDef | undefined {
  return RELIC_DEFS.find((r) => r.id === id) ?? UNIQUE_RELIC_DEFS.find((r) => r.id === id);
}

export function rollRelic(rarity: "common" | "rare" | "boss"): RelicDef {
  const droppable = RELIC_DEFS.filter((r) => !r.noDrop);
  const pool =
    rarity === "boss"
      ? droppable.filter((r) => r.rarity === "boss" || r.rarity === "rare")
      : rarity === "rare"
        ? droppable.filter((r) => r.rarity === "rare" || r.rarity === "common")
        : droppable.filter((r) => r.rarity === "common");
  return pool[Math.floor(Math.random() * pool.length)];
}

export function rollUniqueRelic(ownedIds: string[]): RelicDef {
  const unowned = UNIQUE_RELIC_DEFS.filter((r) => !ownedIds.includes(r.id));
  const pool = unowned.length > 0 ? unowned : UNIQUE_RELIC_DEFS;
  return pool[Math.floor(Math.random() * pool.length)];
}

export interface RunModifiers {
  damageMult: number;
  fireRateMult: number;
  rangeMult: number;
  goldMult: number;
  splashMult: number;
  slowMult: number;
  critChance: number;
}

const NON_STACKING_IDS = new Set(["crystal_ward", "heart_of_mountain", "meteor_core"]);

export function describeStack(id: string, count: number): string {
  if (NON_STACKING_IDS.has(id)) return count > 1 ? `×${count}` : "";
  const base = computeRunModifiers([]);
  const withStack = computeRunModifiers(Array(count).fill(id));
  const parts: string[] = [];
  const pct = (key: keyof RunModifiers) => Math.round((withStack[key] - base[key]) * 100);
  if (withStack.damageMult !== base.damageMult) parts.push(`+${pct("damageMult")}% урон`);
  if (withStack.fireRateMult !== base.fireRateMult) parts.push(`+${pct("fireRateMult")}% скорость атаки`);
  if (withStack.rangeMult !== base.rangeMult) parts.push(`+${pct("rangeMult")}% дальность`);
  if (withStack.goldMult !== base.goldMult) parts.push(`+${pct("goldMult")}% золото`);
  if (withStack.splashMult !== base.splashMult) parts.push(`+${pct("splashMult")}% радиус взрыва`);
  if (withStack.slowMult !== base.slowMult) parts.push(`+${pct("slowMult")}% сила заморозки`);
  if (withStack.critChance !== base.critChance) parts.push(`+${pct("critChance")}% шанс крита`);
  return parts.join(", ");
}

export function computeRunModifiers(relicIds: string[]): RunModifiers {
  const mods: RunModifiers = {
    damageMult: 1,
    fireRateMult: 1,
    rangeMult: 1,
    goldMult: 1,
    splashMult: 1,
    slowMult: 1,
    critChance: 0,
  };
  for (const id of relicIds) {
    switch (id) {
      case "sharp_arrows":
        mods.damageMult += 0.15;
        break;
      case "rapid_loader":
        mods.fireRateMult += 0.15;
        break;
      case "long_scope":
        mods.rangeMult += 0.18;
        break;
      case "golden_touch":
        mods.goldMult += 0.2;
        break;
      case "frozen_core":
        mods.slowMult += 0.25;
        break;
      case "blast_powder":
        mods.splashMult += 0.25;
        break;
      case "lucky_coin":
        mods.critChance += 0.1;
        break;
      case "kings_crown":
        mods.damageMult += 0.3;
        mods.goldMult += 0.3;
        break;
      default:
        break;
    }
  }
  return mods;
}
