export type Cell = { col: number; row: number };

export type TowerId = "arrow" | "cannon" | "frost" | "sniper";

export interface TowerDef {
  id: TowerId;
  name: string;
  description: string;
  cost: number;
  baseDamage: number;
  baseRange: number;
  baseFireRate: number;
  splashRadius?: number;
  slowFactor?: number;
  slowDuration?: number;
  projectileSpeed: number;
  color: string;
  icon: string;
}

export interface TowerInstance {
  uid: number;
  defId: TowerId;
  col: number;
  row: number;
  runLevel: number;
  cooldown: number;
  tier1Choice?: string;
  tier2Choice?: string;
}

export type EnemyKind = "grunt" | "runner" | "brute";

export interface EnemyDef {
  kind: EnemyKind;
  name: string;
  baseHp: number;
  baseSpeed: number;
  baseDamage: number;
  baseGold: number;
  color: string;
  icon: string;
}

export interface BossDef {
  name: string;
  icon: string;
  hpMult: number;
  dmgMult: number;
  speedMult: number;
  goldMult: number;
}

export interface EnemyInstance {
  uid: number;
  kind: EnemyKind;
  name: string;
  icon: string;
  color: string;
  isElite: boolean;
  isBoss: boolean;
  isMegaBoss: boolean;
  hp: number;
  maxHp: number;
  baseSpeed: number;
  damage: number;
  goldReward: number;
  pos: { col: number; row: number };
  pathIndex: number;
  slowUntil: number;
  slowFactor: number;
  stunUntil: number;
  burnUntil: number;
  burnDps: number;
  poisonUntil: number;
  poisonDps: number;
  abilityTimer: number;
  isSplitChild: boolean;
  lastHealPulseAt: number;
  lastBlockAt: number;
  hasHealer: boolean;
  hasAggro: boolean;
  hasBlocker: boolean;
  hasSplitter: boolean;
}

export interface Projectile {
  uid: number;
  pos: { col: number; row: number };
  targetUid: number;
  damage: number;
  speed: number;
  splashRadius?: number;
  splashFalloff?: number;
  slowFactor?: number;
  slowDuration?: number;
  color: string;
  crit: boolean;
  burnDps?: number;
  burnDuration?: number;
  poisonDps?: number;
  poisonDuration?: number;
  freezeChance?: number;
  freezeDuration?: number;
  splashSlowFactor?: number;
  splashSlowDuration?: number;
  executeThreshold?: number;
  executeBonus?: number;
  antiEliteBonus?: number;
}

export interface ChestDrop {
  uid: number;
  col: number;
  row: number;
  spawnedAt: number;
  rarity: "common" | "rare" | "boss" | "unique";
}

export type RelicRarity = "common" | "rare" | "boss" | "unique";

export interface RelicDef {
  id: string;
  name: string;
  description: string;
  noDrop?: boolean;
  icon: string;
  rarity: RelicRarity;
}

export type MetaUpgradeId =
  | "arrowDamage"
  | "cannonSplash"
  | "frostSlow"
  | "sniperDamage"
  | "startingGold"
  | "crystalHp"
  | "globalFireRate";

export interface MetaUpgradeDef {
  id: MetaUpgradeId;
  name: string;
  description: string;
  icon: string;
  maxLevel: number;
  baseCost: number;
  costGrowth: number;
  effectPerLevel: number;
}

export interface MetaSave {
  gems: number;
  upgrades: Partial<Record<MetaUpgradeId, number>>;
  bestWave: number;
  totalRuns: number;
  bossesDefeated: number;
  itemsFound: number;
}

export type GamePhase =
  | "idle"
  | "building"
  | "wave-active"
  | "wave-clear"
  | "crystal-destroyed"
  | "victory";

export type GameEvent =
  | { type: "shoot"; towerId: TowerId }
  | { type: "explosion" }
  | { type: "kill"; isElite: boolean; isBoss: boolean }
  | { type: "crystalHit" }
  | { type: "waveStart"; isBoss: boolean }
  | { type: "waveClear" }
  | { type: "relic"; rarity: RelicRarity }
  | { type: "gold" }
  | { type: "bossSpawn" }
  | { type: "gameOver" };

export interface RunSnapshot {
  phase: GamePhase;
  wave: number;
  gold: number;
  crystalHp: number;
  crystalMaxHp: number;
  crystalShields: number;
  enemiesRemaining: number;
  selectedTowerUid: number | null;
  relics: string[];
  lastMessage: string | null;
  isBossWave: boolean;
  bossActive: boolean;
  tierColor: string;
  tierName: string;
}
