import { CHECKPOINT_1, CHECKPOINT_2, CRYSTAL, GRID_COLS, GRID_ROWS, SPAWN, findFullPath } from "./grid";
import {
  MAX_RUN_LEVEL,
  TOWER_DEFS,
  TOWER_ORDER,
  runLevelFireRateMultiplier,
  runLevelMultiplier,
  runLevelRangeMultiplier,
  runUpgradeCost,
  sellRefund,
} from "./towerDefs";
import {
  BLOCK_CHANCE,
  BOSS_SLOW_CAP,
  ENEMY_DEFS,
  HEAL_PULSE_FRACTION,
  HEAL_PULSE_INTERVAL,
  HEAL_PULSE_RADIUS,
  SPLIT_CHILD_COUNT,
  SPLIT_CHILD_GOLD_FRACTION,
  SPLIT_CHILD_HP_FRACTION,
  bossForWave,
  tierColor,
  tierName,
} from "./enemyDefs";
import { computeRunModifiers, rollRelic, rollUniqueRelic, relicById, RunModifiers } from "./relics";
import { metaEffect } from "./metaUpgrades";
import { generateWave, SpawnEntry, WavePlan } from "./waveGen";
import { TIER1_LEVEL, TIER2_LEVEL, computeUpgradeEffects, findChoice, getChoices } from "./towerUpgradeTree";
import { RunSaveData, currentSaveVersion } from "./runSave";
import {
  Cell,
  ChestDrop,
  EnemyInstance,
  GameEvent,
  GamePhase,
  MetaSave,
  Projectile,
  RunSnapshot,
  TowerId,
  TowerInstance,
} from "./types";

const CRYSTAL_BASE_HP = 100;
const WAVE_CLEAR_GOLD_BASE = 18;
const STARTING_GOLD_BASE = 90;

const SHOP_ITEM_IDS: { id: string; name: string; icon: string; cost: number }[] = [
  { id: "sharp_arrows", name: "Заточка", icon: "🗡️", cost: 55 },
  { id: "rapid_loader", name: "Смазка", icon: "⚙️", cost: 60 },
  { id: "long_scope", name: "Прицел", icon: "🔭", cost: 50 },
  { id: "golden_touch", name: "Жадность", icon: "💰", cost: 65 },
  { id: "frozen_core", name: "Хладагент", icon: "🧊", cost: 45 },
  { id: "blast_powder", name: "Порох", icon: "🧨", cost: 50 },
  { id: "heart_of_mountain", name: "Сердце горы", icon: "❤️‍🔥", cost: 85 },
  { id: "meteor_core", name: "Осколок метеора", icon: "☄️", cost: 95 },
];

export interface EngineCallbacks {
  onSnapshot: (snapshot: RunSnapshot) => void;
  onGemsEarned: (amount: number) => void;
  onRunEnded: (result: { wave: number; bossesDefeated: number; itemsFound: number; gemsEarned: number }) => void;
  onEvent?: (event: GameEvent) => void;
}

let uidCounter = 1;
const nextUid = () => uidCounter++;

export class GameEngine {
  meta: MetaSave;
  callbacks: EngineCallbacks;

  towers: TowerInstance[] = [];
  enemies: EnemyInstance[] = [];
  projectiles: Projectile[] = [];
  chests: ChestDrop[] = [];
  relics: string[] = [];
  modifiers: RunModifiers = computeRunModifiers([]);

  path: Cell[] = [];
  blocked = new Set<string>();

  gold = STARTING_GOLD_BASE;
  crystalHp = CRYSTAL_BASE_HP;
  crystalMaxHp = CRYSTAL_BASE_HP;
  crystalShields = 0;
  wave = 0;
  phase: GamePhase = "idle";
  time = 0;

  spawnQueue: SpawnEntry[] = [];
  spawnTimer = 0;
  currentWavePlan: WavePlan | null = null;
  bossPending = false;

  selectedTowerUid: number | null = null;
  pendingTowerId: TowerId | null = null;

  bossesDefeated = 0;
  itemsFound = 0;
  brittleIceActive = false;
  shopPurchaseCounts: Record<string, number> = {};
  lastMessage: string | null = null;
  private messageTimer = 0;
  private dirty = true;

  constructor(meta: MetaSave, callbacks: EngineCallbacks) {
    this.meta = meta;
    this.callbacks = callbacks;
    this.gold = STARTING_GOLD_BASE + metaEffect(meta, "startingGold");
    this.crystalMaxHp = CRYSTAL_BASE_HP + metaEffect(meta, "crystalHp");
    this.crystalHp = this.crystalMaxHp;
    this.path = findFullPath((c, r) => this.blocked.has(`${c},${r}`))!;
    this.phase = "building";
    this.emit();
  }

  private key(c: number, r: number) {
    return `${c},${r}`;
  }

  private setMessage(msg: string) {
    this.lastMessage = msg;
    this.messageTimer = 3;
    this.dirty = true;
  }

  private emit() {
    this.callbacks.onSnapshot(this.getSnapshot());
  }

  private emitEvent(event: GameEvent) {
    this.callbacks.onEvent?.(event);
  }

  serialize(): RunSaveData {
    return {
      version: currentSaveVersion(),
      towers: this.towers,
      enemies: this.enemies,
      chests: this.chests,
      relics: this.relics,
      blocked: Array.from(this.blocked),
      gold: this.gold,
      crystalHp: this.crystalHp,
      crystalMaxHp: this.crystalMaxHp,
      crystalShields: this.crystalShields,
      wave: this.wave,
      phase: this.phase,
      time: this.time,
      spawnQueue: this.spawnQueue,
      spawnTimer: this.spawnTimer,
      currentWavePlan: this.currentWavePlan,
      bossesDefeated: this.bossesDefeated,
      itemsFound: this.itemsFound,
      shopPurchaseCounts: this.shopPurchaseCounts,
    };
  }

  loadSnapshot(data: RunSaveData) {
    this.towers = data.towers;
    this.enemies = data.enemies;
    this.chests = data.chests;
    this.relics = data.relics;
    this.modifiers = computeRunModifiers(this.relics);
    this.blocked = new Set(data.blocked);
    this.path = findFullPath((c, r) => this.blocked.has(`${c},${r}`)) ?? this.path;
    this.gold = data.gold;
    this.crystalHp = data.crystalHp;
    this.crystalMaxHp = data.crystalMaxHp;
    this.crystalShields = data.crystalShields;
    this.wave = data.wave;
    this.phase = data.phase;
    this.time = data.time;
    this.spawnQueue = data.spawnQueue;
    this.spawnTimer = data.spawnTimer;
    this.currentWavePlan = data.currentWavePlan;
    this.bossesDefeated = data.bossesDefeated;
    this.itemsFound = data.itemsFound;
    this.shopPurchaseCounts = data.shopPurchaseCounts;
    this.projectiles = [];
    this.selectedTowerUid = null;
    this.recomputeBrittleIce();
    const maxUid = Math.max(
      0,
      ...this.towers.map((t) => t.uid),
      ...this.enemies.map((e) => e.uid),
      ...this.chests.map((c) => c.uid)
    );
    if (uidCounter <= maxUid) uidCounter = maxUid + 1;
    this.dirty = true;
    this.emit();
  }

  getSnapshot(): RunSnapshot {
    return {
      phase: this.phase,
      wave: this.wave,
      gold: Math.floor(this.gold),
      crystalHp: Math.max(0, Math.round(this.crystalHp)),
      crystalMaxHp: this.crystalMaxHp,
      crystalShields: this.crystalShields,
      enemiesRemaining: this.enemies.length + this.spawnQueue.length,
      selectedTowerUid: this.selectedTowerUid,
      relics: [...this.relics],
      lastMessage: this.lastMessage,
      isBossWave: this.currentWavePlan?.isBossWave ?? false,
      bossActive: this.enemies.some((e) => e.isBoss),
      tierColor: tierColor(Math.max(1, this.wave + 1)),
      tierName: tierName(Math.max(1, this.wave + 1)),
    };
  }

  // ---------- placement ----------

  canPlaceTower(col: number, row: number): boolean {
    if (col < 0 || row < 0 || col >= GRID_COLS || row >= GRID_ROWS) return false;
    if (col === SPAWN.col && row === SPAWN.row) return false;
    if (col === CRYSTAL.col && row === CRYSTAL.row) return false;
    if (col === CHECKPOINT_1.col && row === CHECKPOINT_1.row) return false;
    if (col === CHECKPOINT_2.col && row === CHECKPOINT_2.row) return false;
    if (this.blocked.has(this.key(col, row))) return false;
    const nearEnemy = this.enemies.some(
      (e) => Math.hypot(e.pos.col - (col + 0.5), e.pos.row - (row + 0.5)) < 0.55
    );
    if (nearEnemy) return false;
    return true;
  }

  placeTower(col: number, row: number, defId: TowerId): boolean {
    if (!this.canPlaceTower(col, row)) return false;
    const def = TOWER_DEFS[defId];
    if (this.gold < def.cost) {
      this.setMessage("Недостаточно золота");
      return false;
    }
    const k = this.key(col, row);
    const testBlocked = new Set(this.blocked);
    testBlocked.add(k);
    const newPath = findFullPath((c, r) => testBlocked.has(`${c},${r}`));
    if (!newPath) {
      this.setMessage("Нет пути для врагов!");
      return false;
    }
    this.gold -= def.cost;
    this.blocked = testBlocked;
    this.towers.push({ uid: nextUid(), defId, col, row, runLevel: 1, cooldown: 0 });
    this.applyNewPath(newPath);
    this.recomputeBrittleIce();
    this.emitEvent({ type: "gold" });
    this.dirty = true;
    this.emit();
    return true;
  }

  private applyNewPath(newPath: Cell[]) {
    this.path = newPath;
    for (const e of this.enemies) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < newPath.length; i++) {
        const d = Math.hypot(newPath[i].col - e.pos.col, newPath[i].row - e.pos.row);
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      e.pathIndex = bestIdx;
    }
  }

  upgradeTower(uid: number, choiceId?: string): boolean {
    const tower = this.towers.find((t) => t.uid === uid);
    if (!tower) return false;
    if (tower.runLevel >= MAX_RUN_LEVEL) {
      this.setMessage("Максимальный уровень");
      return false;
    }
    const nextLevel = tower.runLevel + 1;
    const choices = getChoices(tower.defId, nextLevel);
    if (choices && !choices.some((c) => c.id === choiceId)) {
      this.setMessage("Выберите специализацию башни");
      return false;
    }
    const cost = runUpgradeCost(tower.defId, nextLevel);
    if (this.gold < cost) {
      this.setMessage("Недостаточно золота");
      return false;
    }
    this.gold -= cost;
    tower.runLevel = nextLevel;
    if (nextLevel === TIER1_LEVEL) tower.tier1Choice = choiceId;
    if (nextLevel === TIER2_LEVEL) tower.tier2Choice = choiceId;
    this.recomputeBrittleIce();
    this.emitEvent({ type: "gold" });
    this.dirty = true;
    this.emit();
    return true;
  }

  private recomputeBrittleIce() {
    this.brittleIceActive = this.towers.some(
      (t) => t.defId === "frost" && t.tier1Choice === "brittle"
    );
  }

  sellTower(uid: number): boolean {
    const idx = this.towers.findIndex((t) => t.uid === uid);
    if (idx === -1) return false;
    const tower = this.towers[idx];
    const refund = sellRefund(tower.defId, tower.runLevel);
    this.blocked.delete(this.key(tower.col, tower.row));
    this.towers.splice(idx, 1);
    this.gold += refund;
    if (this.selectedTowerUid === uid) this.selectedTowerUid = null;
    const newPath = findFullPath((c, r) => this.blocked.has(`${c},${r}`));
    if (newPath) this.applyNewPath(newPath);
    this.recomputeBrittleIce();
    this.dirty = true;
    this.emit();
    return true;
  }

  selectTower(uid: number | null) {
    this.selectedTowerUid = uid;
    this.dirty = true;
    this.emit();
  }

  setPendingTower(defId: TowerId | null) {
    this.pendingTowerId = defId;
  }

  buyShopItem(id: string): boolean {
    if (id === "repair") {
      const cost = 35;
      if (this.gold < cost) {
        this.setMessage("Недостаточно золота");
        return false;
      }
      this.gold -= cost;
      this.crystalHp = Math.min(this.crystalMaxHp, this.crystalHp + 30);
      this.setMessage("Кристалл восстановлен");
      this.emitEvent({ type: "gold" });
      this.emit();
      return true;
    }
    if (id === "icewave") {
      const cost = 45;
      if (this.gold < cost) {
        this.setMessage("Недостаточно золота");
        return false;
      }
      this.gold -= cost;
      for (const e of this.enemies) this.applySlow(e, 0.5, 3);
      this.setMessage("Враги заморожены!");
      this.emitEvent({ type: "gold" });
      this.emit();
      return true;
    }
    const item = SHOP_ITEM_IDS.find((s) => s.id === id);
    if (!item) return false;
    const timesBought = this.shopPurchaseCounts[id] ?? 0;
    const cost = Math.round(item.cost * Math.pow(1.6, timesBought));
    if (this.gold < cost) {
      this.setMessage("Недостаточно золота");
      return false;
    }
    this.gold -= cost;
    this.shopPurchaseCounts[id] = timesBought + 1;
    this.emitEvent({ type: "gold" });
    this.relics.push(id);
    this.modifiers = computeRunModifiers(this.relics);
    this.applyOneTimeRelicEffect(id);
    this.setMessage(`Куплено: ${item.name}`);
    this.emit();
    return true;
  }

  shopItemCost(id: string): number {
    if (id === "repair") return 35;
    if (id === "icewave") return 45;
    const item = SHOP_ITEM_IDS.find((s) => s.id === id);
    if (!item) return 0;
    const timesBought = this.shopPurchaseCounts[id] ?? 0;
    return Math.round(item.cost * Math.pow(1.6, timesBought));
  }

  getShopItems() {
    return SHOP_ITEM_IDS;
  }

  // ---------- waves ----------

  startNextWave() {
    if (this.phase !== "building" && this.phase !== "wave-clear") return;
    this.wave += 1;
    const plan = generateWave(this.wave);
    this.currentWavePlan = plan;
    this.spawnQueue = [...plan.entries];
    this.spawnTimer = 0;
    this.phase = "wave-active";
    this.setMessage(plan.isBossWave ? `Волна ${this.wave}: приближается босс!` : `Волна ${this.wave} началась`);
    this.emitEvent({ type: "waveStart", isBoss: plan.isBossWave });
    this.emit();
  }

  private spawnFromEntry(entry: SpawnEntry) {
    const isBoss = entry.kind === "boss";
    if (isBoss) {
      const bd = bossForWave(this.wave);
      const isMegaBoss = this.wave % 10 === 0;
      const megaMult = isMegaBoss ? 2 : 1;
      const enemy: EnemyInstance = {
        uid: nextUid(),
        kind: "brute",
        name: isMegaBoss ? `${bd.name} (усиленный)` : bd.name,
        icon: bd.icon,
        color: "#e11d48",
        isElite: false,
        isBoss: true,
        isMegaBoss,
        hp: Math.round(ENEMY_DEFS.brute.baseHp * bd.hpMult * entry.hpScale * megaMult),
        maxHp: Math.round(ENEMY_DEFS.brute.baseHp * bd.hpMult * entry.hpScale * megaMult),
        baseSpeed: ENEMY_DEFS.brute.baseSpeed * bd.speedMult,
        damage: Math.round(ENEMY_DEFS.brute.baseDamage * bd.dmgMult * entry.dmgScale * megaMult),
        goldReward: Math.round(ENEMY_DEFS.brute.baseGold * bd.goldMult * entry.goldScale * megaMult),
        pos: { col: SPAWN.col + 0.5, row: SPAWN.row + 0.5 },
        pathIndex: 0,
        slowUntil: 0,
        slowFactor: 0,
        stunUntil: 0,
        burnUntil: 0,
        burnDps: 0,
        poisonUntil: 0,
        poisonDps: 0,
        abilityTimer: HEAL_PULSE_INTERVAL,
        isSplitChild: false,
        lastHealPulseAt: -999,
        lastBlockAt: -999,
        hasHealer: false,
        hasAggro: false,
        hasBlocker: false,
        hasSplitter: false,
      };
      this.enemies.push(enemy);
      this.bossPending = false;
      this.emitEvent({ type: "bossSpawn" });
      return;
    }
    const def = ENEMY_DEFS[entry.kind as keyof typeof ENEMY_DEFS];
    const eliteMult = entry.isElite ? 2.6 : 1;
    const enemy: EnemyInstance = {
      uid: nextUid(),
      kind: def.kind,
      name: def.name,
      icon: def.icon,
      color: def.color,
      isElite: entry.isElite,
      isBoss: false,
      isMegaBoss: false,
      hp: Math.round(def.baseHp * entry.hpScale * eliteMult),
      maxHp: Math.round(def.baseHp * entry.hpScale * eliteMult),
      baseSpeed: def.baseSpeed * entry.speedScale,
      damage: Math.round(def.baseDamage * entry.dmgScale * (entry.isElite ? 1.4 : 1)),
      goldReward: Math.round(def.baseGold * entry.goldScale * (entry.isElite ? 2.2 : 1)),
      pos: { col: SPAWN.col + 0.5, row: SPAWN.row + 0.5 },
      pathIndex: 0,
      slowUntil: 0,
      slowFactor: 0,
      stunUntil: 0,
      burnUntil: 0,
      burnDps: 0,
      poisonUntil: 0,
      poisonDps: 0,
      abilityTimer: HEAL_PULSE_INTERVAL,
      isSplitChild: false,
      lastHealPulseAt: -999,
      lastBlockAt: -999,
      hasHealer: entry.hasHealer,
      hasAggro: entry.hasAggro,
      hasBlocker: entry.hasBlocker,
      hasSplitter: entry.hasSplitter,
    };
    this.enemies.push(enemy);
  }

  private spawnSplitChildren(parent: EnemyInstance) {
    for (let i = 0; i < SPLIT_CHILD_COUNT; i++) {
      const child: EnemyInstance = {
        ...parent,
        uid: nextUid(),
        hp: Math.max(1, Math.round(parent.maxHp * SPLIT_CHILD_HP_FRACTION)),
        maxHp: Math.max(1, Math.round(parent.maxHp * SPLIT_CHILD_HP_FRACTION)),
        goldReward: Math.max(1, Math.round(parent.goldReward * SPLIT_CHILD_GOLD_FRACTION)),
        isElite: false,
        isBoss: false,
        isSplitChild: true,
        hasHealer: false,
        hasAggro: false,
        hasBlocker: false,
        hasSplitter: false,
        pos: { ...parent.pos },
        pathIndex: parent.pathIndex,
        slowUntil: 0,
        slowFactor: 0,
        stunUntil: 0,
        burnUntil: 0,
        burnDps: 0,
        poisonUntil: 0,
        poisonDps: 0,
      };
      this.enemies.push(child);
    }
  }

  // ---------- combat ----------

  getTowerStats(tower: TowerInstance) {
    return this.effectiveTowerStats(tower);
  }

  private hasUnique(id: string): boolean {
    return this.relics.includes(id);
  }

  private effectiveTowerStats(tower: TowerInstance) {
    const def = TOWER_DEFS[tower.defId];
    const fx = computeUpgradeEffects(tower);
    const lvlMult = runLevelMultiplier(tower.runLevel);
    const lvlRangeMult = runLevelRangeMultiplier(tower.runLevel);
    const lvlFireRateMult = runLevelFireRateMultiplier(tower.runLevel);
    let metaDmgBonus = 0;
    if (tower.defId === "arrow") metaDmgBonus = metaEffect(this.meta, "arrowDamage");
    if (tower.defId === "sniper") metaDmgBonus = metaEffect(this.meta, "sniperDamage");
    const metaFireRate = metaEffect(this.meta, "globalFireRate");

    let uniqueDamageMult = 1;
    let uniqueRangeMult = 1;
    let splashFalloff = 0.6;
    if (tower.defId === "arrow" && this.hasUnique("arrow_mastery")) {
      uniqueDamageMult *= 1.6;
      fx.multishotTargets = Math.max(fx.multishotTargets, 3);
      fx.multishotFalloff = Math.max(fx.multishotFalloff, 0.7);
    }
    if (tower.defId === "cannon" && this.hasUnique("cannon_mastery")) {
      fx.splashMult *= 1.7;
      splashFalloff = 1;
    }
    if (tower.defId === "frost" && this.hasUnique("frost_mastery")) {
      fx.slowStrengthMult *= 1.4;
      uniqueRangeMult *= 2;
    }
    if (tower.defId === "sniper" && this.hasUnique("sniper_mastery")) {
      fx.critChanceBonus = Math.max(fx.critChanceBonus, 1);
      fx.executeThreshold = Math.max(fx.executeThreshold, 0.5);
      fx.executeBonus = Math.max(fx.executeBonus, 1);
    }

    const damage =
      def.baseDamage * lvlMult * this.modifiers.damageMult * (1 + metaDmgBonus) * fx.damageMult * uniqueDamageMult;
    const fireRate =
      def.baseFireRate * lvlFireRateMult * this.modifiers.fireRateMult * (1 + metaFireRate) * fx.fireRateMult;
    const range = def.baseRange * lvlRangeMult * this.modifiers.rangeMult * fx.rangeMult * uniqueRangeMult;
    let splashRadius: number | undefined;
    if (def.splashRadius) {
      splashRadius =
        def.splashRadius * this.modifiers.splashMult * (1 + metaEffect(this.meta, "cannonSplash")) * fx.splashMult;
    }
    let slowFactor: number | undefined;
    if (def.slowFactor) {
      slowFactor = Math.min(
        0.95,
        def.slowFactor * this.modifiers.slowMult * (1 + metaEffect(this.meta, "frostSlow")) * fx.slowStrengthMult
      );
    }
    const slowDuration = def.slowDuration ? def.slowDuration * fx.slowDurationMult : def.slowDuration;
    return {
      damage,
      fireRate,
      range,
      splashRadius,
      splashFalloff,
      slowFactor,
      slowDuration,
      critChance: this.modifiers.critChance + fx.critChanceBonus,
      fx,
    };
  }

  private findTargets(tower: TowerInstance, range: number, count: number): EnemyInstance[] {
    const cx = tower.col + 0.5;
    const cy = tower.row + 0.5;
    const inRange: EnemyInstance[] = [];
    for (const e of this.enemies) {
      const dist = Math.hypot(e.pos.col - cx, e.pos.row - cy);
      if (dist <= range) inRange.push(e);
    }
    const priority = (e: EnemyInstance) => (e.hasHealer ? 2 : e.hasAggro ? 1 : 0);
    inRange.sort((a, b) => {
      const diff = priority(b) - priority(a);
      if (diff !== 0) return diff;
      return b.pathIndex - a.pathIndex;
    });
    return inRange.slice(0, count);
  }

  private applyAuras(dt: number) {
    for (const tower of this.towers) {
      const fx = computeUpgradeEffects(tower);
      if (fx.auraSlowFactor <= 0) continue;
      const stats = this.effectiveTowerStats(tower);
      const cx = tower.col + 0.5;
      const cy = tower.row + 0.5;
      for (const e of this.enemies) {
        const dist = Math.hypot(e.pos.col - cx, e.pos.row - cy);
        if (dist > stats.range) continue;
        this.applySlow(e, fx.auraSlowFactor, 0.4);
      }
    }
  }

  private tickTowers(dt: number) {
    this.applyAuras(dt);
    for (const tower of this.towers) {
      tower.cooldown -= dt;
      if (tower.cooldown > 0) continue;
      const stats = this.effectiveTowerStats(tower);
      const targets = this.findTargets(tower, stats.range, stats.fx.multishotTargets);
      if (targets.length === 0) continue;
      tower.cooldown = 1 / Math.max(0.05, stats.fireRate);
      const def = TOWER_DEFS[tower.defId];
      const onHitSlowFactor = stats.slowFactor ?? (stats.fx.onHitSlowFactor || undefined);
      const onHitSlowDuration = stats.slowFactor ? stats.slowDuration : stats.fx.onHitSlowDuration;
      targets.forEach((target, i) => {
        const falloff = i === 0 ? 1 : stats.fx.multishotFalloff;
        const crit = Math.random() < stats.critChance;
        this.projectiles.push({
          uid: nextUid(),
          pos: { col: tower.col + 0.5, row: tower.row + 0.5 },
          targetUid: target.uid,
          damage: stats.damage * falloff * (crit ? 2 : 1),
          speed: def.projectileSpeed,
          splashRadius: stats.splashRadius,
          splashFalloff: stats.splashFalloff,
          slowFactor: onHitSlowFactor,
          slowDuration: onHitSlowDuration,
          color: def.color,
          crit,
          burnDps: stats.fx.burnDps || undefined,
          burnDuration: stats.fx.burnDuration || undefined,
          poisonDps: stats.fx.poisonDps || undefined,
          poisonDuration: stats.fx.poisonDuration || undefined,
          freezeChance: stats.fx.freezeChance || undefined,
          freezeDuration: stats.fx.freezeDuration || undefined,
          splashSlowFactor: stats.fx.splashSlowFactor || undefined,
          splashSlowDuration: stats.fx.splashSlowDuration || undefined,
          executeThreshold: stats.fx.executeThreshold || undefined,
          executeBonus: stats.fx.executeBonus || undefined,
          antiEliteBonus: stats.fx.antiEliteBonus || undefined,
        });
      });
      this.emitEvent({ type: "shoot", towerId: tower.defId });
    }
  }

  private dealDamage(enemy: EnemyInstance, amount: number) {
    if (enemy.hasBlocker && Math.random() < BLOCK_CHANCE) {
      enemy.lastBlockAt = this.time;
      return;
    }
    if (this.brittleIceActive && (this.time < enemy.slowUntil || this.time < enemy.stunUntil)) {
      amount *= 1.25;
    }
    enemy.hp -= amount;
    if (enemy.hp <= 0) this.killEnemy(enemy);
  }

  private killEnemy(enemy: EnemyInstance) {
    const idx = this.enemies.findIndex((e) => e.uid === enemy.uid);
    if (idx === -1) return;
    this.enemies.splice(idx, 1);
    this.gold += enemy.goldReward * this.modifiers.goldMult;
    this.emitEvent({ type: "kill", isElite: enemy.isElite, isBoss: enemy.isBoss });

    if (enemy.isBoss) {
      this.bossesDefeated += 1;
      this.spawnChest(enemy.pos.col, enemy.pos.row, enemy.isMegaBoss ? "unique" : "boss");
      this.callbacks.onGemsEarned(enemy.isMegaBoss ? 8 : 3);
      this.setMessage(`Босс ${enemy.name} повержен!`);
      return;
    }
    if (enemy.hasSplitter && !enemy.isSplitChild) {
      this.spawnSplitChildren(enemy);
    }

    const affixCount = [enemy.isElite, enemy.hasHealer, enemy.hasAggro, enemy.hasBlocker, enemy.hasSplitter].filter(
      Boolean
    ).length;
    const chance = this.dropChanceFor(affixCount);
    if (Math.random() < chance) {
      this.spawnChest(enemy.pos.col, enemy.pos.row, affixCount > 0 ? "rare" : "common");
    }
  }

  private dropChanceFor(affixCount: number): number {
    if (affixCount === 0) return 0.025;
    const waveCompensation = Math.max(0.4, 1 - (this.wave - 1) * 0.015);
    const affixBonus = 1 + (affixCount - 1) * 0.15;
    return 0.1 * waveCompensation * affixBonus;
  }

  private spawnChest(col: number, row: number, rarity: ChestDrop["rarity"]) {
    this.chests.push({ uid: nextUid(), col, row, spawnedAt: this.time, rarity });
  }

  private applyOneTimeRelicEffect(id: string) {
    if (id === "meteor_core") {
      const burst = 60 + this.wave * 6;
      for (const e of [...this.enemies]) this.dealDamage(e, burst);
    }
    if (id === "heart_of_mountain") {
      this.crystalMaxHp += 25;
      this.crystalHp = Math.min(this.crystalMaxHp, this.crystalHp + 25);
    }
    if (id === "crystal_ward") {
      this.crystalShields += 1;
    }
  }

  private tickChests() {
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const chest = this.chests[i];
      if (this.time - chest.spawnedAt < 0.6) continue;
      const relic = chest.rarity === "unique" ? rollUniqueRelic(this.relics) : rollRelic(chest.rarity);
      this.relics.push(relic.id);
      this.itemsFound += 1;
      this.modifiers = computeRunModifiers(this.relics);
      this.applyOneTimeRelicEffect(relic.id);
      this.setMessage(`${relic.icon} Найдено: ${relic.name}`);
      this.emitEvent({ type: "relic", rarity: chest.rarity });
      this.chests.splice(i, 1);
    }
  }

  private applyOnHitEffects(target: EnemyInstance, p: Projectile) {
    if (p.burnDps) {
      target.burnUntil = Math.max(target.burnUntil, this.time + (p.burnDuration ?? 3));
      target.burnDps = Math.max(target.burnDps, p.burnDps);
    }
    if (p.poisonDps) {
      target.poisonUntil = Math.max(target.poisonUntil, this.time + (p.poisonDuration ?? 6));
      target.poisonDps = Math.max(target.poisonDps, p.poisonDps);
    }
    if (p.freezeChance && Math.random() < p.freezeChance) {
      this.applyStun(target, p.freezeDuration ?? 1);
    }
    if (p.slowFactor) {
      this.applySlow(target, p.slowFactor, p.slowDuration ?? 1.5);
    }
  }

  private applySlow(target: EnemyInstance, factor: number, duration: number) {
    const cap = target.isBoss ? BOSS_SLOW_CAP : 0.95;
    target.slowUntil = Math.max(target.slowUntil, this.time + duration);
    target.slowFactor = Math.max(target.slowFactor, Math.min(factor, cap));
  }

  private applyStun(target: EnemyInstance, duration: number) {
    if (target.isBoss) return;
    target.stunUntil = Math.max(target.stunUntil, this.time + duration);
  }

  private hitDamage(target: EnemyInstance, p: Projectile): number {
    let dmg = p.damage;
    if (p.executeThreshold && target.hp / target.maxHp < p.executeThreshold) {
      dmg *= 1 + (p.executeBonus ?? 0);
    }
    if (p.antiEliteBonus && (target.isElite || target.isBoss)) {
      dmg *= 1 + p.antiEliteBonus;
    }
    return dmg;
  }

  private tickProjectiles(dt: number) {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const target = this.enemies.find((e) => e.uid === p.targetUid);
      if (!target) {
        this.projectiles.splice(i, 1);
        continue;
      }
      const dx = target.pos.col - p.pos.col;
      const dy = target.pos.row - p.pos.row;
      const dist = Math.hypot(dx, dy);
      const step = p.speed * dt;
      if (dist <= step || dist < 0.12) {
        this.dealDamage(target, this.hitDamage(target, p));
        if (target.hp > 0) this.applyOnHitEffects(target, p);
        if (p.splashRadius) {
          this.emitEvent({ type: "explosion" });
          for (const e of this.enemies) {
            if (e.uid === target.uid) continue;
            const d = Math.hypot(e.pos.col - target.pos.col, e.pos.row - target.pos.row);
            if (d <= p.splashRadius) {
              this.dealDamage(e, this.hitDamage(e, p) * (p.splashFalloff ?? 0.6));
              if (e.hp > 0 && p.splashSlowFactor) {
                this.applySlow(e, p.splashSlowFactor, p.splashSlowDuration ?? 1.5);
              }
            }
          }
        }
        this.projectiles.splice(i, 1);
        continue;
      }
      p.pos = { col: p.pos.col + (dx / dist) * step, row: p.pos.row + (dy / dist) * step };
    }
  }

  private tickStatusEffects(dt: number) {
    for (const e of [...this.enemies]) {
      if (this.time < e.burnUntil) this.dealDamage(e, e.burnDps * dt);
      if (e.hp > 0 && this.time < e.poisonUntil) this.dealDamage(e, e.poisonDps * dt);
    }
  }

  private tickAbilities(dt: number) {
    for (const healer of this.enemies) {
      if (!healer.hasHealer) continue;
      healer.abilityTimer -= dt;
      if (healer.abilityTimer > 0) continue;
      healer.abilityTimer = HEAL_PULSE_INTERVAL;
      healer.lastHealPulseAt = this.time;
      for (const e of this.enemies) {
        const d = Math.hypot(e.pos.col - healer.pos.col, e.pos.row - healer.pos.row);
        if (d > HEAL_PULSE_RADIUS) continue;
        e.hp = Math.min(e.maxHp, e.hp + e.maxHp * HEAL_PULSE_FRACTION);
      }
    }
  }

  private tickEnemies(dt: number) {
    for (const e of [...this.enemies]) {
      const stunned = this.time < e.stunUntil;
      const slowed = !stunned && this.time < e.slowUntil;
      const speed = stunned ? 0 : slowed ? e.baseSpeed * (1 - e.slowFactor) : e.baseSpeed;
      let remaining = speed * dt;
      let guard = 0;
      while (remaining > 0 && guard < 8) {
        guard++;
        const next = this.path[e.pathIndex + 1];
        if (!next) {
          this.enemyReachesCrystal(e);
          break;
        }
        const dx = next.col + 0.5 - e.pos.col;
        const dy = next.row + 0.5 - e.pos.row;
        const dist = Math.hypot(dx, dy);
        if (dist <= remaining || dist < 1e-4) {
          e.pos = { col: next.col + 0.5, row: next.row + 0.5 };
          e.pathIndex += 1;
          remaining -= dist;
        } else {
          const ratio = remaining / dist;
          e.pos = { col: e.pos.col + dx * ratio, row: e.pos.row + dy * ratio };
          remaining = 0;
        }
      }
    }
  }

  private enemyReachesCrystal(e: EnemyInstance) {
    const idx = this.enemies.findIndex((x) => x.uid === e.uid);
    if (idx !== -1) this.enemies.splice(idx, 1);
    if (this.crystalShields > 0) {
      this.crystalShields -= 1;
      this.setMessage("Оберег поглотил удар!");
      return;
    }
    this.emitEvent({ type: "crystalHit" });
    this.crystalHp -= e.damage;
    if (this.crystalHp <= 0) {
      this.crystalHp = 0;
      this.endRun();
    }
  }

  private endRun() {
    if (this.phase === "crystal-destroyed") return;
    this.phase = "crystal-destroyed";
    this.emitEvent({ type: "gameOver" });
    const gemsEarned = Math.floor(this.wave / 2);
    this.callbacks.onGemsEarned(gemsEarned);
    this.callbacks.onRunEnded({
      wave: this.wave,
      bossesDefeated: this.bossesDefeated,
      itemsFound: this.itemsFound,
      gemsEarned,
    });
  }

  private tickSpawning(dt: number) {
    if (this.phase !== "wave-active") return;
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0 && this.spawnQueue.length > 0) {
      const entry = this.spawnQueue.shift()!;
      const isBoss = entry.kind === "boss";
      this.spawnFromEntry(entry);
      this.spawnTimer = isBoss ? 1.6 : (this.currentWavePlan?.spawnInterval ?? 0.7);
    }
    if (this.spawnQueue.length === 0 && this.enemies.length === 0 && this.phase === "wave-active") {
      this.phase = "wave-clear";
      const bonus = WAVE_CLEAR_GOLD_BASE + this.wave * 2;
      this.gold += bonus;
      this.setMessage(`Волна ${this.wave} зачищена! +${bonus} золота`);
      this.emitEvent({ type: "waveClear" });
    }
  }

  tick(dt: number) {
    if (this.phase === "crystal-destroyed" || this.phase === "victory") return;
    this.time += dt;
    if (this.messageTimer > 0) {
      this.messageTimer -= dt;
      if (this.messageTimer <= 0) this.lastMessage = null;
    }
    this.tickSpawning(dt);
    this.tickTowers(dt);
    this.tickProjectiles(dt);
    this.tickStatusEffects(dt);
    this.tickAbilities(dt);
    this.tickEnemies(dt);
    this.tickChests();
    this.emit();
  }

  // ---------- rendering ----------

  render(ctx: CanvasRenderingContext2D, cellSize: number) {
    const w = GRID_COLS * cellSize;
    const h = GRID_ROWS * cellSize;

    ctx.fillStyle = "#050914";
    ctx.fillRect(0, 0, w, h);

    ctx.strokeStyle = "rgba(148,163,184,0.12)";
    ctx.lineWidth = 1;
    for (let c = 0; c <= GRID_COLS; c++) {
      ctx.beginPath();
      ctx.moveTo(c * cellSize, 0);
      ctx.lineTo(c * cellSize, h);
      ctx.stroke();
    }
    for (let r = 0; r <= GRID_ROWS; r++) {
      ctx.beginPath();
      ctx.moveTo(0, r * cellSize);
      ctx.lineTo(w, r * cellSize);
      ctx.stroke();
    }

    ctx.fillStyle = "rgba(99,102,241,0.14)";
    for (const cell of this.path) {
      ctx.fillRect(cell.col * cellSize, cell.row * cellSize, cellSize, cellSize);
    }

    ctx.font = `${cellSize * 0.55}px sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    ctx.fillStyle = "rgba(74,222,128,0.25)";
    ctx.fillRect(SPAWN.col * cellSize, SPAWN.row * cellSize, cellSize, cellSize);
    ctx.fillText("🚪", (SPAWN.col + 0.5) * cellSize, (SPAWN.row + 0.5) * cellSize);

    ctx.fillStyle = "rgba(251,191,36,0.22)";
    for (const cp of [CHECKPOINT_1, CHECKPOINT_2]) {
      ctx.fillRect(cp.col * cellSize, cp.row * cellSize, cellSize, cellSize);
      ctx.fillText("🚩", (cp.col + 0.5) * cellSize, (cp.row + 0.5) * cellSize);
    }

    const pulse = 0.85 + Math.sin(this.time * 3) * 0.15;
    ctx.save();
    ctx.shadowColor = "#60a5fa";
    ctx.shadowBlur = 14 * pulse;
    ctx.fillStyle = "rgba(96,165,250,0.22)";
    ctx.fillRect(CRYSTAL.col * cellSize, CRYSTAL.row * cellSize, cellSize, cellSize);
    ctx.font = `${cellSize * 0.65 * pulse}px sans-serif`;
    ctx.fillText("💎", (CRYSTAL.col + 0.5) * cellSize, (CRYSTAL.row + 0.5) * cellSize);
    ctx.restore();

    ctx.font = `${cellSize * 0.55}px sans-serif`;
    for (const tower of this.towers) {
      const def = TOWER_DEFS[tower.defId];
      const cx = (tower.col + 0.5) * cellSize;
      const cy = (tower.row + 0.5) * cellSize;

      if (tower.uid === this.selectedTowerUid) {
        const stats = this.effectiveTowerStats(tower);
        ctx.beginPath();
        ctx.arc(cx, cy, stats.range * cellSize, 0, Math.PI * 2);
        ctx.strokeStyle = "rgba(255,255,255,0.35)";
        ctx.fillStyle = "rgba(255,255,255,0.06)";
        ctx.fill();
        ctx.stroke();
      }

      ctx.fillStyle = def.color + "33";
      ctx.beginPath();
      ctx.roundRect(tower.col * cellSize + 3, tower.row * cellSize + 3, cellSize - 6, cellSize - 6, 6);
      ctx.fill();
      ctx.strokeStyle = tower.uid === this.selectedTowerUid ? "#ffffff" : def.color;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillText(def.icon, cx, cy);

      if (tower.runLevel > 1) {
        ctx.font = `${cellSize * 0.24}px sans-serif`;
        ctx.fillStyle = "#fff";
        ctx.fillText(`Lv${tower.runLevel}`, cx, tower.row * cellSize + cellSize - 6);
        ctx.font = `${cellSize * 0.55}px sans-serif`;
      }

      const badgeIds = [tower.tier1Choice, tower.tier2Choice].filter(Boolean) as string[];
      if (badgeIds.length > 0) {
        ctx.font = `${cellSize * 0.3}px sans-serif`;
        badgeIds.forEach((choiceId, i) => {
          const choice = findChoice(tower.defId, choiceId);
          if (!choice) return;
          ctx.fillText(
            choice.icon.slice(0, 2),
            tower.col * cellSize + cellSize - 9 - i * cellSize * 0.32,
            tower.row * cellSize + 9
          );
        });
        ctx.font = `${cellSize * 0.55}px sans-serif`;
      }
    }

    for (const chest of this.chests) {
      const bob = Math.sin((this.time - chest.spawnedAt) * 10) * 2;
      ctx.font = `${cellSize * 0.6}px sans-serif`;
      ctx.fillText(
        chest.rarity === "unique" ? "🏆" : chest.rarity === "boss" ? "🎁" : chest.rarity === "rare" ? "🧰" : "📦",
        chest.col * cellSize,
        chest.row * cellSize + bob
      );
    }

    for (const e of this.enemies) {
      const cx = e.pos.col * cellSize;
      const cy = e.pos.row * cellSize;
      const radius = (e.isMegaBoss ? 0.52 : e.isBoss ? 0.42 : e.isElite ? 0.34 : 0.28) * cellSize;

      const pulseAge = this.time - e.lastHealPulseAt;
      if (e.hasHealer && pulseAge >= 0 && pulseAge < 0.5) {
        const t = pulseAge / 0.5;
        ctx.beginPath();
        ctx.arc(cx, cy, HEAL_PULSE_RADIUS * cellSize * t, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(74,222,128,${0.5 * (1 - t)})`;
        ctx.lineWidth = 2;
        ctx.stroke();
      }

      const blockAge = this.time - e.lastBlockAt;
      if (blockAge >= 0 && blockAge < 0.3) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 5, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(148,163,184,${0.8 * (1 - blockAge / 0.3)})`;
        ctx.lineWidth = 3;
        ctx.stroke();
      }

      const tint = tierColor(this.wave);
      if (e.isElite || e.isBoss) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
        ctx.strokeStyle = e.isBoss ? "#fbbf24" : "#f472b6";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }
      if (e.isMegaBoss) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 7, 0, Math.PI * 2);
        ctx.strokeStyle = "#dc2626";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.font = `${cellSize * 0.24}px sans-serif`;
        ctx.fillStyle = "#fbbf24";
        ctx.fillText("×2", cx, cy - radius - 14);
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = tint;
      ctx.fill();

      ctx.font = `${radius * 1.3}px sans-serif`;
      ctx.fillText(e.icon, cx, cy);

      const barW = radius * 2.2;
      const hpRatio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(cx - barW / 2, cy - radius - 8, barW, 4);
      ctx.fillStyle = hpRatio > 0.4 ? "#4ade80" : "#f87171";
      ctx.fillRect(cx - barW / 2, cy - radius - 8, barW * hpRatio, 4);

      const statusIcons: string[] = [];
      if (this.time < e.stunUntil) statusIcons.push("💫");
      else if (this.time < e.slowUntil) statusIcons.push("❄️");
      if (this.time < e.burnUntil) statusIcons.push("🔥");
      if (this.time < e.poisonUntil) statusIcons.push("☠️");
      if (statusIcons.length > 0) {
        ctx.font = `${cellSize * 0.26}px sans-serif`;
        statusIcons.forEach((icon, i) => {
          ctx.fillText(icon, cx + radius * 0.9 + i * cellSize * 0.24, cy - radius * 0.9);
        });
        ctx.font = `${radius * 1.3}px sans-serif`;
      }

      const affixIcons: string[] = [];
      if (e.hasHealer) affixIcons.push("💉");
      if (e.hasAggro) affixIcons.push("📢");
      if (e.hasBlocker) affixIcons.push("🛡️");
      if (e.hasSplitter) affixIcons.push("🟣");
      if (affixIcons.length > 0) {
        ctx.font = `${cellSize * 0.24}px sans-serif`;
        affixIcons.forEach((icon, i) => {
          ctx.fillText(icon, cx - radius * 0.9 - i * cellSize * 0.22, cy - radius * 0.9);
        });
        ctx.font = `${radius * 1.3}px sans-serif`;
      }
    }

    for (const p of this.projectiles) {
      ctx.beginPath();
      ctx.arc(p.pos.col * cellSize, p.pos.row * cellSize, p.crit ? 5 : 3.5, 0, Math.PI * 2);
      ctx.fillStyle = p.color;
      ctx.fill();
    }
  }
}
