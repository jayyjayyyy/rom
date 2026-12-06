import { ABILITIES } from "../data/abilities.js";
import { CLASSES, CLASS_ORDER, skillTree, STAT_LABEL, PASSIVES } from "../data/classes.js";
import { RARITY, SLOTS, POTIONS, statText, traitText, sellPrice, itemName, upgradeCost, upgradeItem, nextUpgradeStats, upgradeLevel, MAX_UPGRADE } from "../data/items.js";
import { newCharacter, computeStats, canLearn, learn, availableAbilities, equipAbility, equipItem, xpToNext } from "../game/progression.js";
import { loadSave, clearSave } from "../game/save.js";
import { isUnlocked, featProgress } from "../game/feats.js";
import { ASH_MODS } from "../data/floor.js";
import { RELICS } from "../data/relics.js";
import { LORE } from "../data/lore.js";
import { traderLine } from "../data/trader.js";
import { loreFound, getFlag, achievementList, todayKey, dailySeed, dailyBest, dailyScore, saveDailyScore, countDailyTry } from "../game/feats.js";
import { SETS, setCounts, setText } from "../data/items.js";
import { HeroPreview } from "./preview.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Full-screen menus: title, class select, pause (character / skills / gear), trader, death.
export class Menus {
  constructor(game, hud) {
    this.game = game; this.hud = hud;
    this.root = $("#screen");
    this.open = false; this.closable = false;
  }

  render(html, cls = "dim", closable = false) {
    this.root.className = cls;
    this.root.innerHTML = html;
    this.open = true; this.closable = closable;
    this.game.paused = true;
  }

  close() {
    this.root.innerHTML = ""; this.root.className = "";
    this.open = false;
    if (this.game.char && !this.game.player?.dead) this.game.paused = false;
  }

  on(sel, fn) { this.root.querySelectorAll(sel).forEach((el) => el.addEventListener("click", (e) => fn(el, e))); }

  // ---------------- title ----------------
  openTitle() {
    this.hud.show(false);
    const save = loadSave();
    const c = save?.char;
    this.render(`
      <div class="logo">ASHEN DEPTHS</div>
      <div class="tag">Descend · Fight · Rest by the fire</div>
      ${c ? `<button class="btn primary" data-act="continue">Continue<span class="sub">${CLASSES[c.classId].name} · Level ${c.level} · Floor ${c.floor} bonfire${c.ngPlus ? ` · NG+${c.ngPlus > 1 ? c.ngPlus : ""}` : ""}</span></button>` : ""}
      <button class="btn ${c ? "" : "primary"}" data-act="new">New game</button>
      <button class="btn" data-act="daily">Daily Dungeon<span class="sub">${this.dailyLabel()}</span></button>
      <button class="btn" data-act="ach">Achievements<span class="sub">${achievementList().filter((a) => a.done).length}/${achievementList().length}</span></button>
      ${c ? `<div class="empty-note" style="margin-top:10px">Starting a new game replaces your saved run. The daily dungeon doesn't.</div>` : ""}
    `, "title-screen");
    this.on("[data-act=continue]", () => this.startGame(structuredClone(save.char)));
    this.on("[data-act=new]", () => this.openClassSelect());
    this.on("[data-act=daily]", () => this.startDaily());
    this.on("[data-act=ach]", () => this.openAchievements());
  }

  // Hero select: pick from a dropdown, then see that one hero's model, stats and abilities.
  openClassSelect(selected = this.lastHero || "samurai") {
    this.lastHero = selected;
    const c = CLASSES[selected];
    // Bars run from the lowest to the highest value among all heroes, so the differences are easy to see.
    const all = CLASS_ORDER.map((id) => CLASSES[id].base);
    const fmt = (k, v) => (k === "crit" ? `${v}%` : k === "speed" ? v.toFixed(1) : `${v}`);
    const bars = ["hp", "mp", "atk", "def", "crit", "speed"].map((k) => {
      const lo = Math.min(...all.map((b) => b[k])), hi = Math.max(...all.map((b) => b[k]));
      const pct = hi > lo ? 15 + ((c.base[k] - lo) / (hi - lo)) * 85 : 100;
      return `<span>${STAT_LABEL[k]}</span><div class="m"><i style="width:${pct}%"></i></div><b class="v">${fmt(k, c.base[k])}</b>`;
    }).join("");
    const abl = [c.basic, ...c.abilities].map((a, i) => {
      const A = ABILITIES[a];
      return `<li><span class="ai">${A.icon}</span><span><b>${A.name}</b>${A.mp ? ` <small>${A.mp} MP</small>` : ""}<br><small>${i === 0 ? "Basic attack (free, hold to repeat)" : esc(A.desc || "")}</small></span></li>`;
    }).join("");
    const options = CLASS_ORDER.map((id) => `<option value="${id}" ${id === selected ? "selected" : ""}>${isUnlocked(id) ? "" : "🔒 "}${CLASSES[id].name}</option>`).join("");
    const open = isUnlocked(selected), fp = featProgress(selected);
    const passive = PASSIVES[selected] ? `<li class="passive"><span class="ai">★</span><span><b>${PASSIVES[selected].name}</b> <small>passive</small><br><small>${esc(PASSIVES[selected].desc)}</small></span></li>` : "";
    const lockNote = open ? "" : `<div class="lock-note">🔒 Locked. ${esc(fp.text)} (${fp.have}/${fp.need}).</div>`;
    this.render(`<div class="panel hero-panel">
      <div class="panel-head"><button class="x" data-act="back">←</button><h2>Choose your hero</h2>
        <label class="hero-select"><select id="hero-pick" aria-label="Hero">${options}</select></label>
        <div class="spacer"></div>
        <button class="btn primary small" data-act="go" ${open ? "" : "disabled"}>${open ? "Begin" : "Locked"}</button></div>
      <div class="panel-body hero-body">
        <div class="hero-view" id="hero-view"><div class="hint">Drag to turn</div></div>
        <div class="hero-info">
          <p class="blurb">${c.blurb}</p>${lockNote}
          <div class="mini-stats">${bars}</div>
          <ul class="abilities">${passive}${abl}</ul>
        </div>
      </div></div>`);
    // Hook up the controls first so a problem with the 3D preview can never block starting the game.
    this.root.querySelector("#hero-pick").addEventListener("change", (e) => this.openClassSelect(e.target.value));
    this.on("[data-act=back]", () => this.openTitle());
    this.on("[data-act=go]", () => { if (!isUnlocked(selected)) return; clearSave(); this.startGame(newCharacter(selected)); });
    try { (this.preview ||= new HeroPreview()).show(document.getElementById("hero-view"), selected); }
    catch (err) { console.warn("Hero preview failed", err); }
  }

  startGame(char, seed = null) {
    this.close();
    this.hud.show(true);
    this.hud.fade(() => this.game.startRun(char, seed));
  }

  // ---------------- daily dungeon ----------------
  // Same map seed and hero for everyone on a given day. Never touches your saved run.
  dailyHero(key = todayKey()) { return CLASS_ORDER[dailySeed(key) % CLASS_ORDER.length]; }
  dailyLabel() {
    const d = dailyBest();
    return `Today: ${CLASSES[this.dailyHero()].name}${d.best ? ` · best ${d.best}` : ""}`;
  }
  startDaily() {
    const key = todayKey(), ch = newCharacter(this.dailyHero(key));
    ch.daily = key;
    countDailyTry(key);
    this.startGame(ch, dailySeed(key));
    this.game.track?.("dailyRuns");
  }

  // ---------------- achievements ----------------
  openAchievements() {
    const list = achievementList();
    this.render(`<div class="panel" style="max-width:560px"><div class="panel-head"><button class="x" data-act="back">←</button><h2>Achievements</h2><div class="spacer"></div><span style="color:var(--gold);font-weight:700">${list.filter((a) => a.done).length}/${list.length}</span></div>
      <div class="panel-body"><ul class="abilities ach">${list.map((a) => `<li class="${a.done ? "done" : ""}"><span class="ai">${a.done ? "🏆" : "🔒"}</span><span><b>${a.name}</b><br><small>${esc(a.desc)}${a.done ? "" : ` (${a.have}/${a.need})`}</small></span></li>`).join("")}</ul></div></div>`, "dim", false);
    this.on("[data-act=back]", () => this.openTitle());
  }

  // ---------------- end of the depths ----------------
  openClear(game) {
    const ng = (game.char.ngPlus || 0) + 1;
    this.render(`<h1>The Depths Are Cleared</h1><p>The Ember King has fallen. Floor ${game.floor} · Level ${game.char.level}</p>
      <button class="btn primary" data-act="ng">Begin New Game+${ng > 1 ? " " + ng : ""}<span class="sub">Back to floor 1 with your level, gear, skills and relics. Enemies are much stronger and loot is better.</span></button>
      <button class="btn" data-act="stay">Keep descending</button>`, "death");
    this.on("[data-act=ng]", () => { this.close(); game.startNewGamePlus(); });
    this.on("[data-act=stay]", () => this.close());
  }

  // ---------------- pause menu ----------------
  openPause(tab = this.lastTab || "skills") {
    if (!this.game.char || this.game.player?.dead) return;
    this.lastTab = tab;
    const tabs = [["skills", "Skills"], ["gear", "Gear"], ["char", "Character"]];
    const ch = this.game.char;
    const body = tab === "skills" ? this.skillsHtml() : tab === "gear" ? this.gearHtml(false) : this.charHtml();
    this.render(`<div class="panel">
      <div class="panel-head">
        <div class="tabs">${tabs.map(([k, n]) => `<button class="tab ${k === tab ? "on" : ""}" data-tab="${k}">${n}${k === "skills" && ch.skillPoints ? ` (${ch.skillPoints})` : ""}</button>`).join("")}</div>
        <div class="spacer"></div><button class="btn small" data-act="quit">Quit to title</button><button class="x" data-act="close">✕</button>
      </div>
      <div class="panel-body">${body}</div></div>`, "dim", true);
    this.on("[data-tab]", (el) => this.openPause(el.dataset.tab));
    this.on("[data-act=close]", () => this.close());
    this.on("[data-act=quit]", () => this.confirmQuit());
    this.on("[data-gfx]", (el) => { this.game.setQuality(el.dataset.gfx); this.openPause("char"); });
    this.on("[data-audio]", (el) => { const k = el.dataset.audio; this.game.sfx.set(k, !this.game.sfx.settings[k]); this.openPause("char"); });
    if (tab === "skills") this.bindSkills();
    if (tab === "gear") this.bindGear(false);
  }

  confirmQuit() {
    const save = loadSave();
    this.render(`<div class="panel" style="max-width:420px"><div class="panel-body" style="text-align:center">
      <p>${this.game.char?.daily ? "Daily runs aren't saved. This run will end." : save ? `You'll return to your last bonfire (floor ${save.char.floor}). Progress since then is lost.` : "You haven't rested at a bonfire yet, so this run will be lost."}</p>
      <button class="btn" data-act="no">Keep playing</button><button class="btn primary" data-act="yes">Quit to title</button></div></div>`, "dim", true);
    this.on("[data-act=no]", () => this.openPause());
    this.on("[data-act=yes]", () => { this.game.clearFloor(); this.game.char = null; this.openTitle(); });
  }

  charHtml() {
    const ch = this.game.char, st = computeStats(ch, this.game.player.buffs);
    const rows = [["Class", CLASSES[ch.classId].name], ["Level", `${ch.level} (${ch.xp} / ${xpToNext(ch.level)} XP)`], ["Health", `${Math.ceil(ch.hp)} / ${st.hp}`], ["MP", `${Math.floor(ch.mp)} / ${st.mp}`],
      ["Attack", st.atk.toFixed(1)], ["Defense", st.def.toFixed(1)], ["Crit chance", `${st.crit.toFixed(1)}%`], ["Speed", st.speed.toFixed(2)],
      ["Gold", ch.gold], ["Embers", ch.embers || 0], ["Floor", this.game.floor], ["Ash level", `${ch.ash || 0}${this.game.ashMods?.length ? ` (${this.game.ashMods.map((m) => `${ASH_MODS[m].name}: ${ASH_MODS[m].desc}`).join("; ")})` : ""}`], ["Enemies defeated", ch.kills]];
    const q = this.game.quality;
    const relics = (ch.relics || []).map((id) => `<li><span class="ai">${RELICS[id].icon}</span><span><b>${RELICS[id].name}</b><br><small>${esc(RELICS[id].desc)}</small></span></li>`).join("");
    const sets = Object.entries(setCounts(ch.equipment)).filter(([, n]) => n >= 2).map(([id, n]) => `<li><span class="ai">◈</span><span><b>${SETS[id].name} (${n}/3)</b><br><small>${SETS[id].two}${n >= 3 ? `; ${SETS[id].three}` : ""}</small></span></li>`).join("");
    return `<div class="stats-list" style="max-width:420px">${rows.map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join("")}</div>
      <div class="slot-label">Relics (${(ch.relics || []).length})</div>${relics ? `<ul class="abilities">${relics}</ul>` : `<div class="empty-note">Beat a floor boss to choose a relic.</div>`}
      ${sets ? `<div class="slot-label">Set bonuses</div><ul class="abilities">${sets}</ul>` : ""}
      ${this.journalHtml()}
      <div class="slot-label">Graphics</div>
      <div class="potion-row"><button class="btn small ${q === "high" ? "primary" : ""}" data-gfx="high">High (glow effects)</button><button class="btn small ${q === "low" ? "primary" : ""}" data-gfx="low">Low (smoother on older phones)</button></div>
      <div class="slot-label">Sound</div>
      <div class="potion-row">${[["sound", "Sound effects"], ["music", "Music"], ["vibrate", "Vibration"]].map(([k, n]) => `<button class="btn small ${this.game.sfx.settings[k] ? "primary" : ""}" data-audio="${k}">${n}: ${this.game.sfx.settings[k] ? "On" : "Off"}</button>`).join("")}</div>
      <p class="empty-note">Controls: left side of the screen to move, ⚔ to attack (hold), the three round buttons for abilities. Keyboard: WASD, Space, 1-3, Q/E potions, F interact, Tab menu${ch.classId === "jester" ? ", R play card" : ""}.</p>
      <p class="empty-note">Embers ✹ drop from enemies. Spend them at the trader's Reforge tab to upgrade your gear. If you die, the embers you picked up since your last rest stay on that floor until you get back to it.</p>`;
  }

  // ---------------- skills ----------------
  skillsHtml() {
    const ch = this.game.char, tree = skillTree(ch.classId), c = CLASSES[ch.classId];
    const sel = this.selNode;
    const slots = ch.slots.map((id, i) => `<button class="slot ${this.pickSlot === i ? "picking" : ""}" data-slot="${i}"><span class="ic">${ABILITIES[id].icon}</span><span><small style="color:var(--muted)">Slot ${i + 1}</small><br>${ABILITIES[id].name}</span></button>`).join("");
    const picker = this.pickSlot !== undefined
      ? `<div class="picker">${availableAbilities(ch).map((id) => `<button class="btn small" data-pick="${id}">${ABILITIES[id].icon} ${ABILITIES[id].name}${ch.slots.includes(id) ? " ✓" : ""}</button>`).join("")}</div>` : "";
    const branches = c.branches.map((b, bi) => {
      const nodes = tree.filter((n) => n.branch === bi).map((n) => {
        const r = ch.ranks[n.id] || 0;
        const prevOk = n.tier === 1 || (ch.ranks[`${bi}-${n.tier - 1}`] || 0) > 0;
        const cls = [r ? "learned" : "", r >= n.maxRank ? "max" : "", prevOk && r < n.maxRank ? "open" : "", !prevOk ? "locked" : "", n.unlock ? "attack" : "", sel === n.id ? "sel" : ""].join(" ");
        return `<button class="node ${cls}" data-node="${n.id}"><span class="r">${r}/${n.maxRank}</span>${n.unlock ? ABILITIES[n.unlock].icon + " " : ""}${esc(n.name)}</button>`;
      }).join("");
      return `<div class="branch"><h4>${b.name}<small>${STAT_LABEL[b.stat]}</small></h4>${nodes}</div>`;
    }).join("");
    let detail = "";
    if (sel) {
      const n = tree.find((x) => x.id === sel), r = ch.ranks[n.id] || 0, can = canLearn(ch, n);
      detail = `<div class="detail"><div class="grow"><b>${esc(n.name)}</b> <span style="color:var(--muted)">(${r}/${n.maxRank})</span><br>${esc(n.desc)}</div>
        <button class="btn primary small" data-act="learn" ${can.ok ? "" : "disabled"}>${can.ok ? "Learn (1 point)" : can.why}</button></div>`;
    }
    return `<div class="slots">${slots}<span class="pts">${ch.skillPoints} skill point${ch.skillPoints === 1 ? "" : "s"}</span></div>
      ${this.pickSlot !== undefined ? `<div class="empty-note">Choose an attack for slot ${this.pickSlot + 1}:</div>${picker}` : `<div class="empty-note" style="margin-top:-6px">Tap a slot to swap in an attack you've unlocked. You earn 1 point every level.</div>`}
      <div class="tree">${branches}</div>${detail}`;
  }

  bindSkills() {
    const ch = this.game.char;
    this.on("[data-node]", (el) => { this.selNode = el.dataset.node; this.openPause("skills"); });
    this.on("[data-act=learn]", () => { learn(ch, this.selNode); this.openPause("skills"); });
    this.on("[data-slot]", (el) => { const i = +el.dataset.slot; this.pickSlot = this.pickSlot === i ? undefined : i; this.openPause("skills"); });
    this.on("[data-pick]", (el) => { equipAbility(ch, this.pickSlot, el.dataset.pick); this.pickSlot = undefined; this.openPause("skills"); });
  }

  // ---------------- gear ----------------
  itemHtml(it, extra = "", attrs = "") {
    const R = RARITY[it.rarity];
    return `<button class="item ${this.selItem === it.id ? "sel" : ""}" style="--c:${R.color}" ${attrs}><div class="grow"><div class="n">${esc(itemName(it))}</div><div class="s">${R.name} ${SLOTS[it.slot]} · ${statText(it.stats)}</div>${it.summon ? `<div class="s trait">✦ ${esc(traitText(it))}</div>` : ""}${it.set ? `<div class="s set">◈ ${esc(setText(it))}</div>` : ""}</div>${extra}</button>`;
  }

  compareText(it) {
    const cur = this.game.char.equipment[it.slot];
    const keys = new Set([...Object.keys(it.stats), ...Object.keys(cur?.stats || {})]);
    return [...keys].map((k) => {
      const d = +((it.stats[k] || 0) - (cur?.stats[k] || 0)).toFixed(2);
      if (!d) return "";
      return `<span class="${d > 0 ? "better" : "worse"}">${d > 0 ? "+" : ""}${d} ${k.toUpperCase()}</span>`;
    }).filter(Boolean).join(" ");
  }

  gearHtml(trading) {
    const ch = this.game.char, st = computeStats(ch, this.game.player.buffs);
    const eq = Object.keys(SLOTS).map((s) => `<div class="slot-label">${SLOTS[s]}</div>${ch.equipment[s] ? this.itemHtml(ch.equipment[s]) : `<div class="empty-note">Nothing equipped</div>`}`).join("");
    const bag = ch.inventory.length
      ? ch.inventory.map((it) => this.itemHtml(it, trading ? `<span class="price">${sellPrice(it)}g</span>` : "", `data-item="${it.id}"`)).join("")
      : `<div class="empty-note">Your bag is empty. Enemies, mini-bosses, bosses and golden enemies drop gear.</div>`;
    const sel = ch.inventory.find((i) => i.id === this.selItem);
    const detail = sel ? `<div class="detail"><div class="grow"><b style="color:${RARITY[sel.rarity].color}">${esc(itemName(sel))}</b><br>${statText(sel.stats)}<br>${sel.summon ? `<span class="trait">✦ ${esc(traitText(sel))}</span><br>` : ""}<small>vs equipped: ${this.compareText(sel) || "same"}</small></div>
      ${trading ? `<button class="btn small" data-act="sell">Sell ${sellPrice(sel)}g</button>` : `<button class="btn small" data-act="drop">Drop</button>`}
      <button class="btn primary small" data-act="equip">Equip</button></div>` : "";
    const stats = ["hp", "mp", "atk", "def", "crit", "speed"].map((k) => `<span>${STAT_LABEL[k]}</span><span>${k === "crit" ? st[k].toFixed(1) + "%" : k === "speed" ? st[k].toFixed(2) : Math.round(st[k])}</span>`).join("");
    return `<div class="gear-grid"><div><div class="slot-label" style="margin-top:0">Equipped</div>${eq}<div class="slot-label">Stats</div><div class="stats-list">${stats}</div></div>
      <div><div class="slot-label" style="margin-top:0">Bag (${ch.inventory.length}/30)</div><div class="items">${bag}</div>${detail}</div></div>`;
  }

  bindGear(trading, reopen = () => this.openPause("gear")) {
    const ch = this.game.char;
    this.on("[data-item]", (el) => { this.selItem = el.dataset.item; reopen(); });
    this.on("[data-act=equip]", () => { equipItem(ch, this.selItem); this.selItem = null; reopen(); });
    this.on("[data-act=drop]", () => { ch.inventory = ch.inventory.filter((i) => i.id !== this.selItem); this.selItem = null; reopen(); });
    this.on("[data-act=sell]", () => {
      const it = ch.inventory.find((i) => i.id === this.selItem);
      if (it) { ch.gold += sellPrice(it); ch.inventory = ch.inventory.filter((i) => i !== it); }
      this.selItem = null; reopen();
    });
  }

  // ---------------- trader ----------------
  openTrader(game, tab = "buy") {
    const ch = game.char, stock = game.trader.stock;
    game.trader.quote ||= traderLine({ secretSeen: getFlag("secretSeen"), lowHp: ch.hp < computeStats(ch).hp * 0.35, ngPlus: ch.ngPlus || 0, embers: ch.embers || 0, floor: game.floor, relics: (ch.relics || []).length, gold: ch.gold });
    const potions = Object.entries(POTIONS).map(([k, p]) => `<button class="btn small" data-potion="${k}" ${ch.gold < p.price ? "disabled" : ""}>${p.icon} ${p.name} · <span style="color:var(--gold)">${p.price}g</span> (have ${ch.potions[k]})</button>`).join("");
    const buy = `<div class="slot-label" style="margin-top:0">Potions</div><div class="potion-row">${potions}</div>
      <div class="slot-label">Equipment, armor & accessories</div><div class="items">${stock.length ? stock.map((it) => this.itemHtml(it, `<span class="price">${it.price}g</span>`, `data-buy="${it.id}"`)).join("") : `<div class="empty-note">Sold out.</div>`}</div>
      ${(() => { const it = stock.find((i) => i.id === this.selBuy); return it ? `<div class="detail"><div class="grow"><b style="color:${RARITY[it.rarity].color}">${esc(it.name)}</b><br>${statText(it.stats)}<br>${it.summon ? `<span class="trait">✦ ${esc(traitText(it))}</span><br>` : ""}<small>vs equipped: ${this.compareText(it) || "same"}</small></div>
        <button class="btn primary small" data-act="buy" ${ch.gold < it.price || ch.inventory.length >= 30 ? "disabled" : ""}>${ch.inventory.length >= 30 ? "Bag full" : `Buy ${it.price}g`}</button></div>` : ""; })()}`;
    const body = tab === "buy" ? buy : tab === "forge" ? this.forgeHtml() : this.gearHtml(true);
    this.render(`<div class="panel"><div class="panel-head"><h2>Trader</h2>
      <div class="tabs"><button class="tab ${tab === "buy" ? "on" : ""}" data-tab="buy">Buy</button><button class="tab ${tab === "sell" ? "on" : ""}" data-tab="sell">Sell & equip</button><button class="tab ${tab === "forge" ? "on" : ""}" data-tab="forge">Reforge</button></div>
      <div class="spacer"></div><span class="gold" style="font-weight:700;margin-right:8px">● ${ch.gold}g</span><span class="ember" style="font-weight:700;margin-right:8px">✹ ${ch.embers || 0}</span><button class="x" data-act="close">✕</button></div>
      <div class="panel-body"><div class="quote">“${esc(game.trader.quote)}”</div>${body}</div></div>`, "dim", true);
    this.on("[data-tab]", (el) => this.openTrader(game, el.dataset.tab));
    this.on("[data-act=close]", () => this.close());
    this.on("[data-potion]", (el) => { const p = POTIONS[el.dataset.potion]; if (ch.gold >= p.price) { ch.gold -= p.price; ch.potions[el.dataset.potion]++; } this.openTrader(game, "buy"); });
    this.on("[data-buy]", (el) => { this.selBuy = el.dataset.buy; this.openTrader(game, "buy"); });
    this.on("[data-act=buy]", () => {
      const it = stock.find((i) => i.id === this.selBuy);
      if (it && ch.gold >= it.price && ch.inventory.length < 30) { ch.gold -= it.price; stock.splice(stock.indexOf(it), 1); delete it.price; ch.inventory.push(it); this.hud.itemToast(it); }
      this.selBuy = null; this.openTrader(game, "buy");
    });
    if (tab === "sell") this.bindGear(true, () => this.openTrader(game, "sell"));
    if (tab === "forge") this.bindForge(game);
  }

  // ---------------- lore ----------------
  journalHtml() {
    const found = loreFound();
    const notes = LORE.filter((l) => found.includes(l.id)).map((l) => `<details class="note"><summary>${esc(l.title)}</summary><p>${esc(l.text)}</p></details>`).join("");
    return `<div class="slot-label">Journal (${found.length}/${LORE.length})</div>${notes || `<div class="empty-note">Notes left by earlier adventurers turn up on some floors.</div>`}`;
  }

  openLore(lore, n, total) {
    this.render(`<div class="panel" style="max-width:520px"><div class="panel-head"><h2>${esc(lore.title)}</h2><div class="spacer"></div><button class="x" data-act="close">✕</button></div>
      <div class="panel-body"><p class="lore-text">${esc(lore.text)}</p><div class="empty-note">Journal: ${n}/${total} notes found. Read them again in the Character tab.</div></div></div>`, "dim", true);
    this.on("[data-act=close]", () => this.close());
  }

  // ---------------- relic choice ----------------
  openRelicPick(game, choices) {
    this.render(`<div class="panel" style="max-width:640px"><div class="panel-head"><h2>Choose a relic</h2></div>
      <div class="panel-body"><div class="relic-pick">${choices.map((id) => `<button class="relic" data-relic="${id}"><span class="ri">${RELICS[id].icon}</span><b>${RELICS[id].name}</b><small>${esc(RELICS[id].desc)}</small></button>`).join("")}</div></div></div>`, "dim", false);
    this.on("[data-relic]", (el) => { game.takeRelic(el.dataset.relic); this.close(); });
  }

  // ---------------- reforge (ember upgrades) ----------------
  forgeHtml() {
    const ch = this.game.char;
    const gear = [...Object.values(ch.equipment).filter(Boolean), ...ch.inventory];
    if (!gear.length) return `<div class="empty-note">You have no gear to reforge yet.</div>`;
    const tag = (it) => {
      const c = upgradeCost(it);
      return c === null ? `<span class="price">MAX</span>` : `<span class="price ember">${c} ✹</span>`;
    };
    const equipped = new Set(Object.values(ch.equipment).filter(Boolean).map((i) => i.id));
    const list = gear.map((it) => this.itemHtml(it, `${equipped.has(it.id) ? `<small style="color:var(--muted)">equipped</small> ` : ""}${tag(it)}`, `data-forge="${it.id}"`)).join("");
    const sel = gear.find((i) => i.id === this.selForge);
    let detail = "";
    if (sel) {
      const cost = upgradeCost(sel), lv = upgradeLevel(sel);
      const next = cost === null ? null : nextUpgradeStats(sel);
      detail = `<div class="detail"><div class="grow"><b style="color:${RARITY[sel.rarity].color}">${esc(itemName(sel))}</b> <span style="color:var(--muted)">(level ${lv}/${MAX_UPGRADE})</span><br>
        Now: ${statText(sel.stats)}${next ? `<br>Next: <span class="better">${statText(next)}</span>` : ""}</div>
        ${cost === null ? `<button class="btn small" disabled>Fully reforged</button>` : `<button class="btn primary small" data-act="reforge" ${ch.embers >= cost ? "" : "disabled"}>${ch.embers >= cost ? `Reforge ${cost} ✹` : `Need ${cost} ✹`}</button>`}</div>`;
    }
    return `<div class="empty-note" style="margin-top:0">Each reforge adds 8% to an item's stats, up to +${MAX_UPGRADE}. The price grows with every level, and rarer or deeper gear costs more.</div>
      <div class="items">${list}</div>${detail}`;
  }

  bindForge(game) {
    const ch = game.char;
    this.on("[data-forge]", (el) => { this.selForge = el.dataset.forge; this.openTrader(game, "forge"); });
    this.on("[data-act=reforge]", () => {
      const it = [...Object.values(ch.equipment).filter(Boolean), ...ch.inventory].find((i) => i.id === this.selForge);
      const cost = it && upgradeCost(it);
      if (!it || cost === null || ch.embers < cost) return;
      const isEquipped = Object.values(ch.equipment).includes(it);
      const before = isEquipped ? computeStats(ch) : null;
      ch.embers -= cost;
      upgradeItem(it);
      game.trackMax("maxReforge", it.plus);
      if (before) { const after = computeStats(ch); ch.hp += Math.max(0, after.hp - before.hp); ch.mp += Math.max(0, after.mp - before.mp); }
      this.hud.toast(`${itemName(it)} reforged!`, "#ff8a3a");
      this.openTrader(game, "forge");
    });
  }

  // ---------------- death ----------------
  openDailyDeath(game) {
    const score = dailyScore(game.char, game.floor), r = saveDailyScore(score, game.char.daily);
    this.render(`<h1>Daily Run Over</h1><p>${CLASSES[game.char.classId].name} · Floor ${game.floor} · Level ${game.char.level} · ${game.char.kills} kills</p>
      <p style="font-size:22px;color:var(--gold);font-weight:700">Score ${score}${r.record ? " · New best!" : ""}</p><p>Today's best: ${r.best}</p>
      <button class="btn primary" data-act="again">Try today's dungeon again</button>
      <button class="btn" data-act="title">Title screen</button>`, "death");
    this.on("[data-act=again]", () => this.startDaily());
    this.on("[data-act=title]", () => { game.clearFloor(); game.char = null; this.openTitle(); });
  }

  openDeath(game) {
    if (game.char.daily) return this.openDailyDeath(game);
    const save = loadSave();
    this.render(`<h1>You Died</h1><p>Floor ${game.floor} · Level ${game.char.level}</p>
      ${save ? `<button class="btn primary" data-act="load">Return to bonfire<span class="sub">Floor ${save.char.floor} · Level ${save.char.level}</span></button>` : ""}
      <button class="btn ${save ? "" : "primary"}" data-act="retry">New run as ${CLASSES[game.char.classId].name}</button>
      <button class="btn" data-act="title">Title screen</button>`, "death");
    this.on("[data-act=load]", () => this.startGame(structuredClone(loadSave().char)));
    this.on("[data-act=retry]", () => { const id = game.char.classId; clearSave(); this.startGame(newCharacter(id)); });
    this.on("[data-act=title]", () => { game.clearFloor(); game.char = null; this.openTitle(); });
  }
}
