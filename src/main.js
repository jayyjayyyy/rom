import "@fontsource/cinzel/600.css";
import "@fontsource/cinzel/800.css";
import "@fontsource/inter/400.css";
import "@fontsource/inter/600.css";
import "@fontsource/inter/700.css";
import { Game } from "./game/game.js";
import { Hud } from "./ui/hud.js";
import { Menus } from "./ui/menus.js";
import { loadModels } from "./game/models.js";
import { learn, equipItem } from "./game/progression.js";
import { unlockAll } from "./game/feats.js";

const hud = new Hud();
const game = new Game(document.getElementById("view"), hud);
const menus = new Menus(game, hud);
hud.bind(game, menus);

// Pause when the app goes to the background.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game.char && !menus.open && !game.player?.dead) menus.openPause();
  game.sfx.suspend(document.hidden);
});
document.addEventListener("contextmenu", (e) => e.preventDefault());

loadModels().finally(() => menus.openTitle());

// Handy for testing from the browser console.
window.__game = game;
window.__menus = menus;
window.__learn = learn;
window.__equip = equipItem;
window.__unlockAll = unlockAll; // testing: unlock every hero

// Web version: cache the game so it works offline and can be installed to the home screen.
// (The Android app already has everything built in, so it skips this.)
if ("serviceWorker" in navigator && location.protocol === "https:" && !window.Capacitor?.isNativePlatform?.()) {
  window.addEventListener("load", () => navigator.serviceWorker.register("./sw.js").catch(() => {}));
}
