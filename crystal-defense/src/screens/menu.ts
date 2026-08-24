import { MetaSave } from "../engine/types";
import type { Screen } from "../main";

export function renderMenu(
  meta: MetaSave,
  goto: (s: Screen) => void,
  hasSavedRun: boolean,
  onResume: () => void
): HTMLElement {
  const root = document.createElement("div");
  root.className = "screen";
  root.innerHTML = `
    <div class="title">💎 Crystal Defense</div>
    <p class="subtitle">Стройте лабиринт из башен и защищайте кристалл от волн врагов. Собирайте сундуки с рогалик-предметами и качайте башни между забегами.</p>
    <div class="menu-stats">
      <div class="stat-pill">💎 <span>${meta.gems}</span></div>
      <div class="stat-pill">🌊 Рекорд: <span>${meta.bestWave}</span></div>
      <div class="stat-pill">🎁 Найдено: <span>${meta.itemsFound}</span></div>
    </div>
    <div class="menu-buttons">
      ${hasSavedRun ? `<button class="btn btn-primary" id="btn-resume">▶ Продолжить забег</button>` : ""}
      <button class="btn ${hasSavedRun ? "btn-secondary" : "btn-primary"}" id="btn-play">${hasSavedRun ? "🔁 Новый забег" : "▶ В бой"}</button>
      <button class="btn btn-secondary" id="btn-meta">💎 Прокачка башен</button>
      <button class="btn btn-ghost" id="btn-howto">❓ Как играть</button>
    </div>
  `;
  root.querySelector("#btn-resume")?.addEventListener("click", () => onResume());
  root.querySelector("#btn-play")?.addEventListener("click", () => goto("game"));
  root.querySelector("#btn-meta")?.addEventListener("click", () => goto("meta"));
  root.querySelector("#btn-howto")?.addEventListener("click", () => goto("howto"));
  return root;
}
