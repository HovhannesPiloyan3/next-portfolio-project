import { META_UPGRADE_DEFS, metaLevel, metaUpgradeCost } from "../engine/metaUpgrades";
import { MetaSave } from "../engine/types";
import type { Screen } from "../main";

export function renderMetaUpgrades(meta: MetaSave, onChange: () => void, goto: (s: Screen) => void): HTMLElement {
  const root = document.createElement("div");
  root.className = "screen";

  const header = document.createElement("div");
  header.innerHTML = `
    <div class="title" style="font-size:1.5rem;">💎 Прокачка башен</div>
    <p class="subtitle">Постоянные улучшения за гемы. Гемы даются за пройденные волны и убитых боссов и сохраняются между забегами.</p>
    <div class="menu-stats"><div class="stat-pill">💎 <span id="gems-count">${meta.gems}</span></div></div>
  `;
  root.appendChild(header);

  const list = document.createElement("div");
  list.className = "upgrade-list";
  root.appendChild(list);

  function rebuildList() {
    list.innerHTML = "";
    header.querySelector("#gems-count")!.textContent = String(meta.gems);
    for (const def of META_UPGRADE_DEFS) {
      const level = metaLevel(meta, def.id);
      const maxed = level >= def.maxLevel;
      const cost = metaUpgradeCost(def, level);
      const row = document.createElement("div");
      row.className = "upgrade-row";
      row.innerHTML = `
        <div class="upgrade-icon">${def.icon}</div>
        <div class="upgrade-info">
          <div class="name">${def.name}</div>
          <div class="desc">${def.description}</div>
          <div class="level">Уровень ${level}/${def.maxLevel}</div>
        </div>
        <button class="upgrade-buy" ${maxed || meta.gems < cost ? "disabled" : ""}>
          ${maxed ? "Макс" : `${cost} 💎`}
        </button>
      `;
      row.querySelector("button")?.addEventListener("click", () => {
        if (maxed || meta.gems < cost) return;
        meta.gems -= cost;
        meta.upgrades[def.id] = level + 1;
        onChange();
        rebuildList();
      });
      list.appendChild(row);
    }
  }
  rebuildList();

  const backBtn = document.createElement("button");
  backBtn.id = "btn-back";
  backBtn.className = "btn btn-primary";
  backBtn.textContent = "Назад";
  backBtn.style.marginTop = "22px";
  backBtn.style.maxWidth = "260px";
  backBtn.addEventListener("click", () => goto("menu"));
  root.appendChild(backBtn);

  return root;
}
