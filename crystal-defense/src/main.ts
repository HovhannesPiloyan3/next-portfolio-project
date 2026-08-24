import "./style.css";
import { loadMetaSave, saveMetaSave } from "./engine/metaSave";
import { clearRun, loadRun } from "./engine/runSave";
import { MetaSave } from "./engine/types";
import { renderMenu } from "./screens/menu";
import { renderMetaUpgrades } from "./screens/metaUpgrades";
import { renderHowTo } from "./screens/howto";
import { renderGame } from "./screens/game";
import { renderGameOver, RunResult } from "./screens/gameOver";

export type Screen = "menu" | "meta" | "howto" | "game" | "gameover";

const app = document.getElementById("app")!;

const state: { meta: MetaSave; lastResult: RunResult | null } = {
  meta: loadMetaSave(),
  lastResult: null,
};

let resumeRequested = false;

function goto(screen: Screen) {
  app.innerHTML = "";
  switch (screen) {
    case "menu":
      app.appendChild(
        renderMenu(state.meta, goto, loadRun() !== null, () => {
          resumeRequested = true;
          goto("game");
        })
      );
      break;
    case "meta":
      app.appendChild(renderMetaUpgrades(state.meta, () => saveMetaSave(state.meta), goto));
      break;
    case "howto":
      app.appendChild(renderHowTo(goto));
      break;
    case "game": {
      const resumeData = resumeRequested ? (loadRun() ?? undefined) : undefined;
      resumeRequested = false;
      if (!resumeData) clearRun();
      app.appendChild(
        renderGame(
          state.meta,
          {
            onGemsEarned: (n) => {
              state.meta.gems += n;
              saveMetaSave(state.meta);
            },
            onRunEnded: (result) => {
              state.meta.totalRuns += 1;
              state.meta.bestWave = Math.max(state.meta.bestWave, result.wave);
              state.meta.bossesDefeated += result.bossesDefeated;
              state.meta.itemsFound += result.itemsFound;
              saveMetaSave(state.meta);
              state.lastResult = result;
              goto("gameover");
            },
          },
          goto,
          resumeData
        )
      );
      break;
    }
    case "gameover":
      app.appendChild(renderGameOver(state.meta, state.lastResult!, goto));
      break;
  }
}

goto("menu");
