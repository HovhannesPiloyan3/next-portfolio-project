import { CHECKPOINT_1, CHECKPOINT_2, CRYSTAL, GRID_COLS, GRID_ROWS, SPAWN, findFullPath } from "./grid";
import {
  MAX_RUN_LEVEL,
  TOWER_DEFS,
  TOWER_ORDER,
  runLevelMultiplier,
  runLevelRangeMultiplier,
  runUpgradeCost,
  sellRefund,
} from "./towerDefs";
import { ENEMY_DEFS, bossForWave } from "./enemyDefs";
import { computeRunModifiers, rollRelic, relicById, RunModifiers } from "./relics";
import { metaEffect } from "./metaUpgrades";
import { generateWave, SpawnEntry, WavePlan } from "./waveGen";
import {
  Cell,
  ChestDrop,
  EnemyInstance,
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
];

export interface EngineCallbacks {
  onSnapshot: (snapshot: RunSnapshot) => void;
  onGemsEarned: (amount: number) => void;
  onRunEnded: (result: { wave: number; bossesDefeated: number; itemsFound: number; gemsEarned: number }) => void;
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

  upgradeTower(uid: number): boolean {
    const tower = this.towers.find((t) => t.uid === uid);
    if (!tower) return false;
    if (tower.runLevel >= MAX_RUN_LEVEL) {
      this.setMessage("Максимальный уровень");
      return false;
    }
    const cost = runUpgradeCost(tower.defId, tower.runLevel + 1);
    if (this.gold < cost) {
      this.setMessage("Недостаточно золота");
      return false;
    }
    this.gold -= cost;
    tower.runLevel += 1;
    this.dirty = true;
    this.emit();
    return true;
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
      for (const e of this.enemies) {
        e.slowUntil = this.time + 3;
        e.slowFactor = Math.max(e.slowFactor, 0.5);
      }
      this.setMessage("Враги заморожены!");
      this.emit();
      return true;
    }
    const item = SHOP_ITEM_IDS.find((s) => s.id === id);
    if (!item) return false;
    const timesBought = this.relics.filter((r) => r === id).length;
    const cost = Math.round(item.cost * Math.pow(1.6, timesBought));
    if (this.gold < cost) {
      this.setMessage("Недостаточно золота");
      return false;
    }
    this.gold -= cost;
    this.relics.push(id);
    this.modifiers = computeRunModifiers(this.relics);
    this.setMessage(`Куплено: ${item.name}`);
    this.emit();
    return true;
  }

  shopItemCost(id: string): number {
    if (id === "repair") return 35;
    if (id === "icewave") return 45;
    const item = SHOP_ITEM_IDS.find((s) => s.id === id);
    if (!item) return 0;
    const timesBought = this.relics.filter((r) => r === id).length;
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
    this.emit();
  }

  private spawnFromEntry(entry: SpawnEntry) {
    const isBoss = entry.kind === "boss";
    if (isBoss) {
      const bd = bossForWave(this.wave);
      const enemy: EnemyInstance = {
        uid: nextUid(),
        kind: "brute",
        name: bd.name,
        icon: bd.icon,
        color: "#e11d48",
        isElite: false,
        isBoss: true,
        hp: Math.round(ENEMY_DEFS.brute.baseHp * bd.hpMult * entry.hpScale),
        maxHp: Math.round(ENEMY_DEFS.brute.baseHp * bd.hpMult * entry.hpScale),
        baseSpeed: ENEMY_DEFS.brute.baseSpeed * bd.speedMult,
        damage: Math.round(ENEMY_DEFS.brute.baseDamage * bd.dmgMult * entry.dmgScale),
        goldReward: Math.round(ENEMY_DEFS.brute.baseGold * bd.goldMult * entry.goldScale),
        pos: { col: SPAWN.col + 0.5, row: SPAWN.row + 0.5 },
        pathIndex: 0,
        slowUntil: 0,
        slowFactor: 0,
      };
      this.enemies.push(enemy);
      this.bossPending = false;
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
      hp: Math.round(def.baseHp * entry.hpScale * eliteMult),
      maxHp: Math.round(def.baseHp * entry.hpScale * eliteMult),
      baseSpeed: def.baseSpeed * entry.speedScale,
      damage: Math.round(def.baseDamage * entry.dmgScale * (entry.isElite ? 1.4 : 1)),
      goldReward: Math.round(def.baseGold * entry.goldScale * (entry.isElite ? 2.2 : 1)),
      pos: { col: SPAWN.col + 0.5, row: SPAWN.row + 0.5 },
      pathIndex: 0,
      slowUntil: 0,
      slowFactor: 0,
    };
    this.enemies.push(enemy);
  }

  // ---------- combat ----------

  private effectiveTowerStats(tower: TowerInstance) {
    const def = TOWER_DEFS[tower.defId];
    const lvlMult = runLevelMultiplier(tower.runLevel);
    const lvlRangeMult = runLevelRangeMultiplier(tower.runLevel);
    let metaDmgBonus = 0;
    if (tower.defId === "arrow") metaDmgBonus = metaEffect(this.meta, "arrowDamage");
    if (tower.defId === "sniper") metaDmgBonus = metaEffect(this.meta, "sniperDamage");
    const metaFireRate = metaEffect(this.meta, "globalFireRate");

    const damage = def.baseDamage * lvlMult * this.modifiers.damageMult * (1 + metaDmgBonus);
    const fireRate =
      def.baseFireRate * (1 + (tower.runLevel - 1) * 0.08) * this.modifiers.fireRateMult * (1 + metaFireRate);
    const range = def.baseRange * lvlRangeMult * this.modifiers.rangeMult;
    let splashRadius: number | undefined;
    if (def.splashRadius) {
      splashRadius = def.splashRadius * this.modifiers.splashMult * (1 + metaEffect(this.meta, "cannonSplash"));
    }
    let slowFactor: number | undefined;
    if (def.slowFactor) {
      slowFactor = Math.min(0.85, def.slowFactor * this.modifiers.slowMult * (1 + metaEffect(this.meta, "frostSlow")));
    }
    return { damage, fireRate, range, splashRadius, slowFactor, slowDuration: def.slowDuration };
  }

  private findTarget(tower: TowerInstance, range: number): EnemyInstance | null {
    const cx = tower.col + 0.5;
    const cy = tower.row + 0.5;
    let best: EnemyInstance | null = null;
    let bestProgress = -1;
    for (const e of this.enemies) {
      const dist = Math.hypot(e.pos.col - cx, e.pos.row - cy);
      if (dist > range) continue;
      if (e.pathIndex > bestProgress) {
        bestProgress = e.pathIndex;
        best = e;
      }
    }
    return best;
  }

  private tickTowers(dt: number) {
    for (const tower of this.towers) {
      tower.cooldown -= dt;
      if (tower.cooldown > 0) continue;
      const stats = this.effectiveTowerStats(tower);
      const target = this.findTarget(tower, stats.range);
      if (!target) continue;
      tower.cooldown = 1 / Math.max(0.05, stats.fireRate);
      const crit = Math.random() < this.modifiers.critChance;
      this.projectiles.push({
        uid: nextUid(),
        pos: { col: tower.col + 0.5, row: tower.row + 0.5 },
        targetUid: target.uid,
        damage: stats.damage * (crit ? 2 : 1),
        speed: TOWER_DEFS[tower.defId].projectileSpeed,
        splashRadius: stats.splashRadius,
        slowFactor: stats.slowFactor,
        slowDuration: stats.slowDuration,
        color: TOWER_DEFS[tower.defId].color,
        crit,
      });
    }
  }

  private dealDamage(enemy: EnemyInstance, amount: number) {
    enemy.hp -= amount;
    if (enemy.hp <= 0) this.killEnemy(enemy);
  }

  private killEnemy(enemy: EnemyInstance) {
    const idx = this.enemies.findIndex((e) => e.uid === enemy.uid);
    if (idx === -1) return;
    this.enemies.splice(idx, 1);
    this.gold += enemy.goldReward * this.modifiers.goldMult;

    if (enemy.isBoss) {
      this.bossesDefeated += 1;
      this.spawnChest(enemy.pos.col, enemy.pos.row, "boss");
      this.callbacks.onGemsEarned(3);
      this.setMessage(`Босс ${enemy.name} повержен!`);
      return;
    }
    const chance = enemy.isElite ? 0.1 : 0.025;
    if (Math.random() < chance) {
      this.spawnChest(enemy.pos.col, enemy.pos.row, enemy.isElite ? "rare" : "common");
    }
  }

  private spawnChest(col: number, row: number, rarity: ChestDrop["rarity"]) {
    this.chests.push({ uid: nextUid(), col, row, spawnedAt: this.time, rarity });
  }

  private tickChests() {
    for (let i = this.chests.length - 1; i >= 0; i--) {
      const chest = this.chests[i];
      if (this.time - chest.spawnedAt < 0.6) continue;
      const relic = rollRelic(chest.rarity);
      this.relics.push(relic.id);
      this.itemsFound += 1;
      this.modifiers = computeRunModifiers(this.relics);
      if (relic.id === "meteor_core") {
        const burst = 60 + this.wave * 6;
        for (const e of [...this.enemies]) this.dealDamage(e, burst);
      }
      if (relic.id === "heart_of_mountain") {
        this.crystalMaxHp += 25;
        this.crystalHp = Math.min(this.crystalMaxHp, this.crystalHp + 25);
      }
      if (relic.id === "crystal_ward") {
        this.crystalShields += 1;
      }
      this.setMessage(`${relic.icon} Найдено: ${relic.name}`);
      this.chests.splice(i, 1);
    }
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
        this.dealDamage(target, p.damage);
        if (target.hp > 0 && p.slowFactor) {
          target.slowUntil = this.time + (p.slowDuration ?? 1.5);
          target.slowFactor = Math.max(target.slowFactor, p.slowFactor);
        }
        if (p.splashRadius) {
          for (const e of this.enemies) {
            if (e.uid === target.uid) continue;
            const d = Math.hypot(e.pos.col - target.pos.col, e.pos.row - target.pos.row);
            if (d <= p.splashRadius) this.dealDamage(e, p.damage * 0.6);
          }
        }
        this.projectiles.splice(i, 1);
        continue;
      }
      p.pos = { col: p.pos.col + (dx / dist) * step, row: p.pos.row + (dy / dist) * step };
    }
  }

  private tickEnemies(dt: number) {
    for (const e of [...this.enemies]) {
      const slowed = this.time < e.slowUntil;
      const speed = slowed ? e.baseSpeed * (1 - e.slowFactor) : e.baseSpeed;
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
    this.crystalHp -= e.damage;
    if (this.crystalHp <= 0) {
      this.crystalHp = 0;
      this.endRun();
    }
  }

  private endRun() {
    if (this.phase === "crystal-destroyed") return;
    this.phase = "crystal-destroyed";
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
    }

    for (const chest of this.chests) {
      const bob = Math.sin((this.time - chest.spawnedAt) * 10) * 2;
      ctx.font = `${cellSize * 0.6}px sans-serif`;
      ctx.fillText(
        chest.rarity === "boss" ? "🎁" : chest.rarity === "rare" ? "🧰" : "📦",
        chest.col * cellSize,
        chest.row * cellSize + bob
      );
    }

    for (const e of this.enemies) {
      const cx = e.pos.col * cellSize;
      const cy = e.pos.row * cellSize;
      const radius = (e.isBoss ? 0.42 : e.isElite ? 0.34 : 0.28) * cellSize;

      if (e.isElite || e.isBoss) {
        ctx.beginPath();
        ctx.arc(cx, cy, radius + 3, 0, Math.PI * 2);
        ctx.strokeStyle = e.isBoss ? "#fbbf24" : "#f472b6";
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      ctx.beginPath();
      ctx.arc(cx, cy, radius, 0, Math.PI * 2);
      ctx.fillStyle = e.color;
      ctx.fill();

      ctx.font = `${radius * 1.3}px sans-serif`;
      ctx.fillText(e.icon, cx, cy);

      const barW = radius * 2.2;
      const hpRatio = Math.max(0, e.hp / e.maxHp);
      ctx.fillStyle = "rgba(0,0,0,0.5)";
      ctx.fillRect(cx - barW / 2, cy - radius - 8, barW, 4);
      ctx.fillStyle = hpRatio > 0.4 ? "#4ade80" : "#f87171";
      ctx.fillRect(cx - barW / 2, cy - radius - 8, barW * hpRatio, 4);

      if (this.time < e.slowUntil) {
        ctx.font = `${cellSize * 0.28}px sans-serif`;
        ctx.fillText("❄️", cx + radius * 0.9, cy - radius * 0.9);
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
