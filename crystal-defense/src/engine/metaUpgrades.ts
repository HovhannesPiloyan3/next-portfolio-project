import { MetaSave, MetaUpgradeDef, MetaUpgradeId } from "./types";

export const META_UPGRADE_DEFS: MetaUpgradeDef[] = [
  {
    id: "arrowDamage",
    name: "Кузница арбалетов",
    description: "+6% урон башен Арбалет за уровень",
    icon: "🏹",
    maxLevel: 10,
    baseCost: 3,
    costGrowth: 1.35,
    effectPerLevel: 0.06,
  },
  {
    id: "cannonSplash",
    name: "Мастерская пушек",
    description: "+6% радиус взрыва Пушек за уровень",
    icon: "💣",
    maxLevel: 10,
    baseCost: 3,
    costGrowth: 1.35,
    effectPerLevel: 0.06,
  },
  {
    id: "frostSlow",
    name: "Морозная гильдия",
    description: "+6% сила заморозки за уровень",
    icon: "❄️",
    maxLevel: 10,
    baseCost: 3,
    costGrowth: 1.35,
    effectPerLevel: 0.06,
  },
  {
    id: "sniperDamage",
    name: "Оружейная снайперов",
    description: "+7% урон Снайперов за уровень",
    icon: "🎯",
    maxLevel: 10,
    baseCost: 4,
    costGrowth: 1.4,
    effectPerLevel: 0.07,
  },
  {
    id: "startingGold",
    name: "Казначейство",
    description: "+15 стартового золота за уровень",
    icon: "💰",
    maxLevel: 10,
    baseCost: 2,
    costGrowth: 1.3,
    effectPerLevel: 15,
  },
  {
    id: "crystalHp",
    name: "Укрепление кристалла",
    description: "+8 макс. HP кристалла за уровень",
    icon: "💎",
    maxLevel: 10,
    baseCost: 3,
    costGrowth: 1.35,
    effectPerLevel: 8,
  },
  {
    id: "globalFireRate",
    name: "Ускорители",
    description: "+4% скорость атаки всех башен за уровень",
    icon: "⚙️",
    maxLevel: 10,
    baseCost: 4,
    costGrowth: 1.4,
    effectPerLevel: 0.04,
  },
];

export function metaUpgradeCost(def: MetaUpgradeDef, currentLevel: number): number {
  return Math.round(def.baseCost * Math.pow(def.costGrowth, currentLevel));
}

export function metaLevel(save: MetaSave, id: MetaUpgradeId): number {
  return save.upgrades[id] ?? 0;
}

export function metaEffect(save: MetaSave, id: MetaUpgradeId): number {
  const def = META_UPGRADE_DEFS.find((d) => d.id === id)!;
  return metaLevel(save, id) * def.effectPerLevel;
}
