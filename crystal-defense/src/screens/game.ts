import { GameEngine } from "../engine/GameEngine";
import { GRID_COLS, GRID_ROWS } from "../engine/grid";
import { TOWER_DEFS, TOWER_ORDER, runUpgradeCost, sellRefund, MAX_RUN_LEVEL } from "../engine/towerDefs";
import { findChoice, getChoices } from "../engine/towerUpgradeTree";
import { describeStack, relicById } from "../engine/relics";
import { RunSaveData, clearRun, saveRun } from "../engine/runSave";
import { GameEvent, MetaSave, RelicDef, RunSnapshot, TowerId } from "../engine/types";
import * as sound from "../sound";
import type { Screen } from "../main";

interface GameCallbacks {
  onGemsEarned: (n: number) => void;
  onRunEnded: (result: { wave: number; bossesDefeated: number; itemsFound: number; gemsEarned: number }) => void;
}

export function renderGame(
  meta: MetaSave,
  callbacks: GameCallbacks,
  goto: (s: Screen) => void,
  resumeData?: RunSaveData
): HTMLElement {
  sound.unlockAudio();
  const root = document.createElement("div");
  root.className = "game-screen";
  root.innerHTML = `
    <div class="hud-top">
      <div class="hud-badge" id="wave-badge">🌊 <span id="wave-label">0</span></div>
      <div class="hud-crystal">
        <div class="hp-bar-track"><div class="hp-bar-fill" id="hp-fill" style="width:100%"></div></div>
        <span id="hp-label" style="font-size:.72rem;color:var(--muted);white-space:nowrap;">100/100</span>
      </div>
      <div class="hud-badge">💰 <span id="gold-label">0</span></div>
      <button class="pause-btn" id="mute-btn" aria-label="Звук">🔊</button>
      <button class="pause-btn" id="speed-btn" aria-label="Скорость игры">1x</button>
      <button class="pause-btn" id="pause-btn" aria-label="Пауза">⏸</button>
    </div>
    <div class="toast" id="toast"></div>
    <div class="relic-tray" id="relic-tray"></div>
    <div class="canvas-wrap" id="canvas-wrap">
      <canvas id="game-canvas"></canvas>
      <div class="tower-panel hidden" id="tower-panel"></div>
      <div class="modal-backdrop hidden" id="pause-overlay">
        <div class="modal-sheet" style="text-align:center;max-width:280px;margin:auto;border-radius:16px;">
          <h3>⏸ Пауза</h3>
          <div class="menu-buttons" style="margin-top:10px;">
            <button class="btn btn-primary" id="resume-btn">▶ Продолжить</button>
            <button class="btn btn-secondary" id="quit-btn">🚪 Выйти в меню</button>
          </div>
        </div>
      </div>
    </div>
    <div class="bottom-bar">
      <div class="bottom-bar-row">
        <div class="tower-shop" id="tower-shop"></div>
        <button class="shop-btn" id="open-shop" title="Лавка">🛒</button>
      </div>
      <button class="wave-btn" id="wave-btn">▶ Начать волну 1</button>
    </div>
  `;

  const waveBadge = root.querySelector<HTMLDivElement>("#wave-badge")!;
  const waveLabel = root.querySelector<HTMLSpanElement>("#wave-label")!;
  const hpFill = root.querySelector<HTMLDivElement>("#hp-fill")!;
  const hpLabel = root.querySelector<HTMLSpanElement>("#hp-label")!;
  const goldLabel = root.querySelector<HTMLSpanElement>("#gold-label")!;
  const toast = root.querySelector<HTMLDivElement>("#toast")!;
  const relicTray = root.querySelector<HTMLDivElement>("#relic-tray")!;
  const wrap = root.querySelector<HTMLDivElement>("#canvas-wrap")!;
  const canvas = root.querySelector<HTMLCanvasElement>("#game-canvas")!;
  const towerPanel = root.querySelector<HTMLDivElement>("#tower-panel")!;
  const towerShop = root.querySelector<HTMLDivElement>("#tower-shop")!;
  const waveBtn = root.querySelector<HTMLButtonElement>("#wave-btn")!;
  const openShopBtn = root.querySelector<HTMLButtonElement>("#open-shop")!;
  const pauseBtn = root.querySelector<HTMLButtonElement>("#pause-btn")!;
  const speedBtn = root.querySelector<HTMLButtonElement>("#speed-btn")!;
  const muteBtn = root.querySelector<HTMLButtonElement>("#mute-btn")!;
  const pauseOverlay = root.querySelector<HTMLDivElement>("#pause-overlay")!;
  const resumeBtn = root.querySelector<HTMLButtonElement>("#resume-btn")!;
  const quitBtn = root.querySelector<HTMLButtonElement>("#quit-btn")!;

  const ctx = canvas.getContext("2d")!;

  let cellSize = 32;
  let pendingTowerId: TowerId | null = null;
  let paused = false;
  const SPEED_STEPS = [1, 2, 3];
  let speedIndex = 0;
  let lastToastText: string | null = null;
  let toastHideTimer: number | undefined;
  let lastTowerPanelSignature: string | null = null;
  let lastRelicSignature: string | null = null;

  const towerButtons = new Map<TowerId, HTMLButtonElement>();
  function clearPendingTower() {
    pendingTowerId = null;
    for (const b of towerButtons.values()) b.classList.remove("selected");
  }
  for (const id of TOWER_ORDER) {
    const def = TOWER_DEFS[id];
    const btn = document.createElement("button");
    btn.className = "tower-btn";
    btn.innerHTML = `<span class="icon">${def.icon}</span><span class="cost">${def.cost}</span>`;
    btn.title = `${def.name} — ${def.description}`;
    btn.addEventListener("click", () => {
      if (pendingTowerId === id) {
        pendingTowerId = null;
      } else {
        pendingTowerId = id;
        engine.selectTower(null);
      }
      for (const [tid, b] of towerButtons) b.classList.toggle("selected", tid === pendingTowerId);
    });
    towerShop.appendChild(btn);
    towerButtons.set(id, btn);
  }

  function handleGameEvent(event: GameEvent) {
    switch (event.type) {
      case "shoot":
        sound.sfxShoot(event.towerId);
        break;
      case "explosion":
        sound.sfxExplosion();
        break;
      case "kill":
        sound.sfxKill(event.isElite, event.isBoss);
        break;
      case "crystalHit":
        sound.sfxCrystalHit();
        break;
      case "waveStart":
        sound.sfxWaveStart(event.isBoss);
        break;
      case "waveClear":
        sound.sfxWaveClear();
        break;
      case "relic":
        sound.sfxRelic(event.rarity);
        break;
      case "gold":
        sound.sfxGold();
        break;
      case "bossSpawn":
        sound.sfxBossSpawn();
        break;
      case "gameOver":
        sound.sfxGameOver();
        break;
    }
  }

  let engineReady = false;
  let lastAutosaveAt = 0;
  function autosaveThrottled() {
    if (!engineReady) return;
    const now = performance.now();
    if (now - lastAutosaveAt < 2000) return;
    lastAutosaveAt = now;
    saveRun(engine.serialize());
  }

  const engine = new GameEngine(meta, {
    onSnapshot: (snap) => {
      updateHud(snap);
      autosaveThrottled();
    },
    onGemsEarned: (n) => callbacks.onGemsEarned(n),
    onRunEnded: (result) => {
      clearRun();
      setTimeout(() => callbacks.onRunEnded(result), 400);
    },
    onEvent: handleGameEvent,
  });
  engineReady = true;

  if (resumeData) engine.loadSnapshot(resumeData);

  function resize() {
    const rect = wrap.getBoundingClientRect();
    const availW = Math.max(80, rect.width - 8);
    const availH = Math.max(80, rect.height - 8);
    cellSize = Math.max(18, Math.floor(Math.min(availW / GRID_COLS, availH / GRID_ROWS)));
    const cssW = cellSize * GRID_COLS;
    const cssH = cellSize * GRID_ROWS;
    const dpr = Math.min(window.devicePixelRatio || 1, 2.5);
    canvas.width = Math.round(cssW * dpr);
    canvas.height = Math.round(cssH * dpr);
    canvas.style.width = cssW + "px";
    canvas.style.height = cssH + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  }

  const ro = new ResizeObserver(() => resize());
  ro.observe(wrap);
  resize();

  function showToast(msg: string | null) {
    if (!msg) {
      toast.classList.remove("show");
      lastToastText = null;
      return;
    }
    if (msg === lastToastText) return;
    lastToastText = msg;
    toast.textContent = msg;
    toast.classList.add("show");
    if (toastHideTimer) window.clearTimeout(toastHideTimer);
    toastHideTimer = window.setTimeout(() => toast.classList.remove("show"), 2600);
  }

  function showRelicPopup(relic: RelicDef, count: number) {
    const overlay = document.createElement("div");
    overlay.className = "info-popover";
    const stackLine = count > 1 ? describeStack(relic.id, count) : "";
    overlay.innerHTML = `
      <div class="info-card">
        <div class="icon">${relic.icon}${count > 1 ? ` ×${count}` : ""}</div>
        <div class="name">${relic.name}</div>
        <div class="desc">${relic.description}</div>
        ${stackLine ? `<div class="desc" style="margin-top:6px;color:var(--gem);font-weight:700;">Суммарно: ${stackLine}</div>` : ""}
      </div>
    `;
    overlay.addEventListener("click", () => overlay.remove());
    wrap.appendChild(overlay);
  }

  function renderRelicTray(relicIds: string[]) {
    const signature = relicIds.join(",");
    if (signature === lastRelicSignature) return;
    lastRelicSignature = signature;
    const counts = new Map<string, number>();
    for (const id of relicIds) counts.set(id, (counts.get(id) ?? 0) + 1);
    relicTray.innerHTML = "";
    for (const [id, count] of counts) {
      const relic = relicById(id);
      if (!relic) continue;
      const chip = document.createElement("div");
      chip.className = "relic-chip";
      chip.textContent = count > 1 ? `${relic.icon}×${count}` : relic.icon;
      chip.addEventListener("click", () => showRelicPopup(relic, count));
      relicTray.appendChild(chip);
    }
  }

  function renderTowerPanel(uid: number) {
    const tower = engine.towers.find((t) => t.uid === uid);
    if (!tower) {
      towerPanel.classList.add("hidden");
      lastTowerPanelSignature = null;
      return;
    }
    const signature = `${uid}|${tower.runLevel}|${tower.tier1Choice ?? ""}|${tower.tier2Choice ?? ""}|${engine.gold}`;
    if (signature === lastTowerPanelSignature) return;
    lastTowerPanelSignature = signature;
    const def = TOWER_DEFS[tower.defId];
    const maxed = tower.runLevel >= MAX_RUN_LEVEL;
    const nextLevel = tower.runLevel + 1;
    const upgradeCost = runUpgradeCost(tower.defId, nextLevel);
    const refund = sellRefund(tower.defId, tower.runLevel);
    const choices = maxed ? null : getChoices(tower.defId, nextLevel);
    const activeBadges = [tower.tier1Choice, tower.tier2Choice]
      .filter((id): id is string => !!id)
      .map((id) => findChoice(tower.defId, id))
      .filter((c): c is NonNullable<typeof c> => !!c);

    const stats = engine.getTowerStats(tower);
    const statParts = [
      `⚔️ ${stats.damage.toFixed(1)}`,
      `🎯 ${stats.range.toFixed(1)}`,
      `⏱️ ${stats.fireRate.toFixed(2)}/с`,
    ];
    if (stats.splashRadius) statParts.push(`💥 ${stats.splashRadius.toFixed(1)}`);
    if (stats.slowFactor) statParts.push(`❄️ ${Math.round(stats.slowFactor * 100)}%`);
    if (stats.critChance > 0) statParts.push(`✨ крит ${Math.round(stats.critChance * 100)}%`);

    towerPanel.classList.remove("hidden");
    towerPanel.innerHTML = `
      <div class="row">
        <span class="name">${def.icon} ${def.name} · ур.${tower.runLevel}${
          activeBadges.length ? " " + activeBadges.map((c) => c.icon).join(" ") : ""
        }</span>
        <button class="mini-btn sell" style="flex:none;padding:6px 8px;" id="tp-close">✕</button>
      </div>
      <div class="tower-stats-row">${statParts.join(" &nbsp;·&nbsp; ")}</div>
      ${
        choices
          ? `
        <div class="choice-prompt">✨ Выберите специализацию (${upgradeCost}💰)</div>
        <div class="choice-grid" id="tp-choices">
          ${choices
            .map(
              (c) => `
            <button class="choice-card" data-choice="${c.id}" ${engine.gold < upgradeCost ? "disabled" : ""}>
              <span class="choice-icon">${c.icon}</span>
              <span class="choice-name">${c.name}</span>
              <span class="choice-desc">${c.description}</span>
            </button>
          `
            )
            .join("")}
        </div>
        <button class="mini-btn sell" id="tp-sell">💀 Продать (${refund}💰)</button>
      `
          : `
        <div class="row actions">
          <button class="mini-btn upgrade" id="tp-upgrade" ${maxed || engine.gold < upgradeCost ? "disabled" : ""}>
            ${maxed ? "Макс. уровень" : `⬆ Улучшить (${upgradeCost}💰)`}
          </button>
          <button class="mini-btn sell" id="tp-sell">💀 Продать (${refund}💰)</button>
        </div>
      `
      }
    `;
    towerPanel.querySelector("#tp-upgrade")?.addEventListener("click", () => engine.upgradeTower(uid));
    towerPanel.querySelector("#tp-sell")?.addEventListener("click", () => engine.sellTower(uid));
    towerPanel.querySelector("#tp-close")?.addEventListener("click", () => engine.selectTower(null));
    towerPanel.querySelectorAll<HTMLButtonElement>(".choice-card").forEach((btn) => {
      btn.addEventListener("click", () => engine.upgradeTower(uid, btn.dataset.choice));
    });
  }

  function updateHud(snap: RunSnapshot) {
    waveLabel.textContent = String(snap.wave) + (snap.isBossWave && snap.bossActive ? " 👑" : "");
    waveBadge.style.borderColor = snap.tierColor;
    waveBadge.style.color = snap.tierColor;
    waveBadge.title = `Тир: ${snap.tierName}`;
    const ratio = snap.crystalMaxHp > 0 ? snap.crystalHp / snap.crystalMaxHp : 0;
    hpFill.style.width = `${Math.max(0, ratio * 100)}%`;
    hpLabel.textContent = `${snap.crystalHp}/${snap.crystalMaxHp}${snap.crystalShields > 0 ? " 🛡️×" + snap.crystalShields : ""}`;
    goldLabel.textContent = String(snap.gold);
    showToast(snap.lastMessage);
    renderRelicTray(snap.relics);

    for (const [id, btn] of towerButtons) {
      btn.classList.toggle("unaffordable", snap.gold < TOWER_DEFS[id].cost);
    }

    if (snap.phase === "building" || snap.phase === "wave-clear") {
      waveBtn.classList.remove("hidden");
      waveBtn.textContent = snap.wave === 0 ? "▶ Начать волну 1" : `▶ Волна ${snap.wave + 1}`;
    } else {
      waveBtn.classList.add("hidden");
    }

    if (snap.selectedTowerUid != null) {
      renderTowerPanel(snap.selectedTowerUid);
    } else {
      towerPanel.classList.add("hidden");
      lastTowerPanelSignature = null;
    }
  }

  waveBtn.addEventListener("click", () => engine.startNextWave());

  canvas.addEventListener("pointerdown", (e) => {
    if (paused) return;
    const rect = canvas.getBoundingClientRect();
    const px = e.clientX - rect.left;
    const py = e.clientY - rect.top;
    const col = Math.floor((px / rect.width) * GRID_COLS);
    const row = Math.floor((py / rect.height) * GRID_ROWS);
    if (col < 0 || row < 0 || col >= GRID_COLS || row >= GRID_ROWS) return;

    const tower = engine.towers.find((t) => t.col === col && t.row === row);
    if (tower) {
      if (pendingTowerId) clearPendingTower();
      engine.selectTower(tower.uid);
      return;
    }
    if (pendingTowerId) {
      engine.placeTower(col, row, pendingTowerId);
      return;
    }
    engine.selectTower(null);
  });

  function setPaused(v: boolean) {
    paused = v;
    pauseBtn.textContent = paused ? "▶" : "⏸";
    pauseOverlay.classList.toggle("hidden", !paused);
  }
  pauseBtn.addEventListener("click", () => setPaused(!paused));
  resumeBtn.addEventListener("click", () => setPaused(false));
  quitBtn.addEventListener("click", () => {
    saveRun(engine.serialize());
    goto("menu");
  });

  speedBtn.addEventListener("click", () => {
    speedIndex = (speedIndex + 1) % SPEED_STEPS.length;
    speedBtn.textContent = `${SPEED_STEPS[speedIndex]}x`;
  });

  muteBtn.textContent = sound.isMuted() ? "🔇" : "🔊";
  muteBtn.addEventListener("click", () => {
    sound.setMuted(!sound.isMuted());
    muteBtn.textContent = sound.isMuted() ? "🔇" : "🔊";
  });

  openShopBtn.addEventListener("click", () => openShopModal());

  function openShopModal() {
    if (wrap.querySelector(".shop-backdrop")) return;
    const backdrop = document.createElement("div");
    backdrop.className = "modal-backdrop shop-backdrop";
    const sheet = document.createElement("div");
    sheet.className = "modal-sheet";
    backdrop.appendChild(sheet);

    const items: { id: string; name: string; icon: string; desc: string }[] = [
      { id: "repair", name: "Ремонт кристалла", icon: "🔧", desc: "Восстановить 30 HP кристалла" },
      { id: "icewave", name: "Ледяная волна", icon: "🌨️", desc: "Заморозить всех врагов на поле на 3 сек." },
      ...engine.getShopItems().map((s) => {
        const relic = relicById(s.id)!;
        return { id: s.id, name: relic.name, icon: relic.icon, desc: relic.description };
      }),
    ];

    function rebuild() {
      sheet.innerHTML = `<h3>🛒 Временные усиления (за золото, до конца забега)</h3>`;
      for (const item of items) {
        const cost = engine.shopItemCost(item.id);
        const row = document.createElement("div");
        row.className = "shop-item";
        row.innerHTML = `
          <span class="icon">${item.icon}</span>
          <div class="info"><div class="name">${item.name}</div><div class="desc">${item.desc}</div></div>
          <button class="upgrade-buy" ${engine.gold < cost ? "disabled" : ""}>${cost}💰</button>
        `;
        row.querySelector("button")?.addEventListener("click", () => {
          if (engine.buyShopItem(item.id)) rebuild();
        });
        sheet.appendChild(row);
      }
      const closeBtn = document.createElement("button");
      closeBtn.className = "modal-close";
      closeBtn.textContent = "Закрыть";
      closeBtn.addEventListener("click", () => backdrop.remove());
      sheet.appendChild(closeBtn);
    }
    rebuild();
    backdrop.addEventListener("click", (e) => {
      if (e.target === backdrop) backdrop.remove();
    });
    wrap.appendChild(backdrop);
  }

  let lastTime = performance.now();
  function loop(now: number) {
    if (!canvas.isConnected) {
      ro.disconnect();
      return;
    }
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    if (!paused) {
      const steps = SPEED_STEPS[speedIndex];
      for (let i = 0; i < steps; i++) engine.tick(dt);
    }
    engine.render(ctx, cellSize);
    requestAnimationFrame(loop);
  }
  requestAnimationFrame(loop);

  document.addEventListener("visibilitychange", () => {
    if (!canvas.isConnected) return;
    if (document.hidden) saveRun(engine.serialize());
  });
  window.addEventListener("pagehide", () => {
    if (!canvas.isConnected) return;
    saveRun(engine.serialize());
  });

  if (import.meta.env.DEV) (window as any).__engine = engine;

  return root;
}
