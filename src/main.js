import { Game } from "./game/game.js";
import { Hud } from "./ui/hud.js";
import { Menus } from "./ui/menus.js";
import { loadModels } from "./game/models.js";

const hud = new Hud();
const game = new Game(document.getElementById("view"), hud);
const menus = new Menus(game, hud);
hud.bind(game, menus);

// Pause when the app goes to the background.
document.addEventListener("visibilitychange", () => {
  if (document.hidden && game.char && !menus.open && !game.player?.dead) menus.openPause();
});
document.addEventListener("contextmenu", (e) => e.preventDefault());

loadModels().finally(() => menus.openTitle());

// Handy for testing from the browser console.
window.__game = game;
window.__menus = menus;
