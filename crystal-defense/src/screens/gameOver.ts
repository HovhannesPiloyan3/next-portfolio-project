import { MetaSave } from "../engine/types";
import type { Screen } from "../main";

export interface RunResult {
  wave: number;
  bossesDefeated: number;
  itemsFound: number;
  gemsEarned: number;
}

export function renderGameOver(meta: MetaSave, result: RunResult, goto: (s: Screen) => void): HTMLElement {
  const root = document.createElement("div");
  root.className = "screen";
  root.innerHTML = `
    <div class="title" style="font-size:1.6rem;">💥 Кристалл разрушен</div>
    <p class="subtitle">Забег окончен. Вот что вы принесли из подземелья:</p>
    <div class="gameover-result">
      <div class="result-stat"><div class="num">${result.wave}</div><div class="label">Волна</div></div>
      <div class="result-stat"><div class="num">👑 ${result.bossesDefeated}</div><div class="label">Боссов</div></div>
      <div class="result-stat"><div class="num">🎁 ${result.itemsFound}</div><div class="label">Предметов</div></div>
      <div class="result-stat"><div class="num">💎 +${result.gemsEarned}</div><div class="label">Гемов</div></div>
    </div>
    <div class="menu-stats"><div class="stat-pill">💎 Всего гемов: <span>${meta.gems}</span></div></div>
    <div class="menu-buttons">
      <button class="btn btn-primary" id="btn-again">▶ Ещё раз</button>
      <button class="btn btn-secondary" id="btn-meta">💎 Прокачка башен</button>
      <button class="btn btn-ghost" id="btn-menu">🏠 В меню</button>
    </div>
  `;
  root.querySelector("#btn-again")?.addEventListener("click", () => goto("game"));
  root.querySelector("#btn-meta")?.addEventListener("click", () => goto("meta"));
  root.querySelector("#btn-menu")?.addEventListener("click", () => goto("menu"));
  return root;
}
