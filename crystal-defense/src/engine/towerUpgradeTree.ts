import { TowerId, TowerInstance } from "./types";

export const TIER1_LEVEL = 5;
export const TIER2_LEVEL = 10;

export interface UpgradeChoice {
  id: string;
  name: string;
  description: string;
  icon: string;
}

export const UPGRADE_TREE: Record<TowerId, { tier1: UpgradeChoice[]; tier2: UpgradeChoice[] }> = {
  arrow: {
    tier1: [
      { id: "multishot", name: "Мультивыстрел", icon: "🏹✨", description: "Стреляет ещё по 2 доп. целям за выстрел" },
      { id: "fire", name: "Огненные стрелы", icon: "🔥", description: "Поджигают цель: урон со временем" },
      { id: "poison", name: "Ядовитые стрелы", icon: "☠️", description: "Отравляют цель: слабый, но долгий урон" },
    ],
    tier2: [
      { id: "rapid", name: "Шквальный огонь", icon: "💨", description: "+35% скорость атаки" },
      { id: "potent", name: "Токсичный катализатор", icon: "🧪", description: "+70% силы горения и яда" },
      { id: "crit", name: "Смертельная точность", icon: "🎯", description: "+20% шанс критического удара (x2 урон)" },
    ],
  },
  cannon: {
    tier1: [
      { id: "bigblast", name: "Кассетный снаряд", icon: "💥", description: "+60% радиус взрыва" },
      { id: "shockwave", name: "Шоковая волна", icon: "🌊", description: "Взрыв замедляет всех задетых врагов" },
      { id: "warhead", name: "Разрывной снаряд", icon: "🎇", description: "+70% урон, но -20% радиус взрыва" },
    ],
    tier2: [
      { id: "heavy", name: "Тяжёлые снаряды", icon: "⚙️", description: "+40% урон" },
      { id: "reload", name: "Быстрая перезарядка", icon: "🔄", description: "+35% скорость атаки" },
      { id: "megablast", name: "Всесокрушающий взрыв", icon: "☢️", description: "Ещё +40% радиус взрыва" },
    ],
  },
  frost: {
    tier1: [
      { id: "freeze", name: "Ледяная хватка", icon: "🧊", description: "25% шанс полностью заморозить цель на 1.2с" },
      { id: "aura", name: "Ледяная аура", icon: "🌀", description: "Пассивно замедляет ВСЕХ врагов в радиусе" },
      { id: "brittle", name: "Хрупкий лёд", icon: "💎", description: "Замороженные враги получают +25% урона от всех башен" },
    ],
    tier2: [
      { id: "duration", name: "Вечная мерзлота", icon: "⏳", description: "+50% длительности заморозки/замедления" },
      { id: "absolute", name: "Абсолютный ноль", icon: "❄️", description: "+50% силы замедления" },
      { id: "reach", name: "Расширенный купол", icon: "📡", description: "+25% дальности атаки" },
    ],
  },
  sniper: {
    tier1: [
      { id: "execute", name: "Добивающий выстрел", icon: "💀", description: "+120% урон по врагам с HP < 30%" },
      { id: "antielite", name: "Охотник на элиту", icon: "🏆", description: "+80% урон по элитным и боссам" },
      { id: "doublebarrel", name: "Спаренный ствол", icon: "🔫", description: "+100% скорострельности" },
    ],
    tier2: [
      { id: "scope", name: "Оптический прицел", icon: "🔭", description: "+30% дальность" },
      { id: "destroyer", name: "Мастер разрушения", icon: "💪", description: "+50% урон" },
      { id: "icebullets", name: "Замораживающие пули", icon: "🥶", description: "Попадания замедляют цель на 35% на 2с" },
    ],
  },
};

export function getChoices(defId: TowerId, level: number): UpgradeChoice[] | null {
  if (level === TIER1_LEVEL) return UPGRADE_TREE[defId].tier1;
  if (level === TIER2_LEVEL) return UPGRADE_TREE[defId].tier2;
  return null;
}

export function findChoice(defId: TowerId, id: string): UpgradeChoice | undefined {
  const tree = UPGRADE_TREE[defId];
  return tree.tier1.find((c) => c.id === id) ?? tree.tier2.find((c) => c.id === id);
}

export interface TowerUpgradeEffects {
  damageMult: number;
  fireRateMult: number;
  rangeMult: number;
  splashMult: number;
  multishotTargets: number;
  multishotFalloff: number;
  burnDps: number;
  burnDuration: number;
  poisonDps: number;
  poisonDuration: number;
  critChanceBonus: number;
  freezeChance: number;
  freezeDuration: number;
  auraSlowFactor: number;
  brittleIce: boolean;
  splashSlowFactor: number;
  splashSlowDuration: number;
  executeThreshold: number;
  executeBonus: number;
  antiEliteBonus: number;
  onHitSlowFactor: number;
  onHitSlowDuration: number;
  slowStrengthMult: number;
  slowDurationMult: number;
}

function neutralEffects(): TowerUpgradeEffects {
  return {
    damageMult: 1,
    fireRateMult: 1,
    rangeMult: 1,
    splashMult: 1,
    multishotTargets: 1,
    multishotFalloff: 1,
    burnDps: 0,
    burnDuration: 0,
    poisonDps: 0,
    poisonDuration: 0,
    critChanceBonus: 0,
    freezeChance: 0,
    freezeDuration: 0,
    auraSlowFactor: 0,
    brittleIce: false,
    splashSlowFactor: 0,
    splashSlowDuration: 0,
    executeThreshold: 0,
    executeBonus: 0,
    antiEliteBonus: 0,
    onHitSlowFactor: 0,
    onHitSlowDuration: 0,
    slowStrengthMult: 1,
    slowDurationMult: 1,
  };
}

export function computeUpgradeEffects(tower: TowerInstance): TowerUpgradeEffects {
  const fx = neutralEffects();
  let dotAmplifier = 1;

  if (tower.tier2Choice === "potent") dotAmplifier = 1.7;

  switch (tower.tier1Choice) {
    case "multishot":
      fx.multishotTargets = 3;
      fx.multishotFalloff = 0.7;
      break;
    case "fire":
      fx.burnDps = 6 * dotAmplifier;
      fx.burnDuration = 3;
      break;
    case "poison":
      fx.poisonDps = 3 * dotAmplifier;
      fx.poisonDuration = 6;
      break;
    case "bigblast":
      fx.splashMult *= 1.6;
      break;
    case "shockwave":
      fx.splashSlowFactor = 0.5;
      fx.splashSlowDuration = 2;
      break;
    case "warhead":
      fx.damageMult *= 1.7;
      fx.splashMult *= 0.8;
      break;
    case "freeze":
      fx.freezeChance = 0.25;
      fx.freezeDuration = 1.2;
      break;
    case "aura":
      fx.auraSlowFactor = 0.2;
      break;
    case "brittle":
      fx.brittleIce = true;
      break;
    case "execute":
      fx.executeThreshold = 0.3;
      fx.executeBonus = 1.2;
      break;
    case "antielite":
      fx.antiEliteBonus = 0.8;
      break;
    case "doublebarrel":
      fx.fireRateMult *= 2;
      break;
    default:
      break;
  }

  switch (tower.tier2Choice) {
    case "rapid":
      fx.fireRateMult *= 1.35;
      break;
    case "crit":
      fx.critChanceBonus = 0.2;
      break;
    case "heavy":
      fx.damageMult *= 1.4;
      break;
    case "reload":
      fx.fireRateMult *= 1.35;
      break;
    case "megablast":
      fx.splashMult *= 1.4;
      break;
    case "duration":
      fx.freezeDuration *= 1.5;
      fx.splashSlowDuration *= 1.5;
      fx.slowDurationMult *= 1.5;
      break;
    case "absolute":
      fx.slowStrengthMult *= 1.5;
      break;
    case "reach":
      fx.rangeMult *= 1.25;
      break;
    case "scope":
      fx.rangeMult *= 1.3;
      break;
    case "destroyer":
      fx.damageMult *= 1.5;
      break;
    case "icebullets":
      fx.onHitSlowFactor = 0.35;
      fx.onHitSlowDuration = 2;
      break;
    default:
      break;
  }

  return fx;
}
