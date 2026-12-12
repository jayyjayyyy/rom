import { ABILITIES } from "../data/abilities.js";
import { CLASSES, CLASS_ORDER, skillTree, STAT_LABEL, PASSIVES } from "../data/classes.js";
import { RARITY, SLOTS, POTIONS, statText, traitText, sellPrice, mythicEmbers, canEquip, gearLabel, itemName, upgradeCost, upgradeItem, tryReforge, reforgeFailChance, REFORGE_REFUND, canAscend, ascendCost, ascendStats, nextRarity, tryAscend, ASCEND_AT, nextUpgradeStats, upgradeLevel, MAX_UPGRADE, setInfo } from "../data/items.js";
import { SHRINES, OFFERINGS, shrineDef } from "../data/shrines.js";
import { RELICS } from "../data/relics.js";
import { LORE } from "../data/lore.js";
import { traderLine } from "../data/trader.js";
import { achievementList, loreFound, trackStat, getFlag } from "../game/feats.js";
import { music } from "../game/music.js";
import { ASCENSION_RULES, ASCENSION_GOAL, unlockedAscension, ascensionMods } from "../data/ascension.js";
import { codexEntries, codexKills, STAT_KILLS, bestFloor } from "../data/codex.js";
import { DIFFICULTIES, DIFFICULTY_ORDER, difficulty } from "../data/difficulty.js";
import { newCharacter, computeStats, canLearn, learn, availableAbilities, equipAbility, equipItem, xpToNext } from "../game/progression.js";
import { loadSave, clearSave } from "../game/save.js";
import { isUnlocked, featProgress } from "../game/feats.js";
import { HeroPreview } from "./preview.js";
import { CURSES, curseText, KINDLINGS, KINDLE_ORDER, kindleCost, activeKindle, kindle, SOUL_WEAPONS, soulForgeCost, forgeSoulWeapon, sigText, SOUL_BOONS, MAX_BOON_STACKS, TRIUMPH_STACKS, boonText, absorbSoul, activeTriumph, breakdownSouls, breakDown, bindLostSouls, LOST_PER_SOUL, dailyKey, dailyBest, dailyScore, recordDaily } from "../game/runmods.js";
import { BOSSES } from "../data/enemies.js";
import { sfx, VOLUME_LEVELS } from "../game/sfx.js";

const $ = (s) => document.querySelector(s);
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

// Full-screen menus: title, class select, pause (character / skills / gear), trader, death.
export class Menus {
  constructor(game, hud) {
    this.game = game; this.hud = hud;
    this.root = $("#screen");
    this.open = false; this.closable = false;
  }

  // `key` names the screen + tab. Re-rendering the same key (e.g. tapping a skill
  // node or an item) keeps the list where it was instead of jumping to the top.
  render(html, cls = "dim", closable = false, key = null) {
    const oldBody = this.root.querySelector(".panel-body");
    const keep = key && key === this.screenKey && oldBody ? oldBody.scrollTop : 0;
    this.screenKey = key;
    this.root.className = cls;
    this.root.innerHTML = html;
    if (keep) { const b = this.root.querySelector(".panel-body"); if (b) b.scrollTop = keep; }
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
      ${c ? `<button class="btn primary" data-act="continue">Continue<span class="sub">${CLASSES[c.classId].name} · Level ${c.level} · Floor ${c.floor} bonfire</span></button>` : ""}
      <button class="btn ${c ? "" : "primary"}" data-act="new">New game</button>
      <button class="btn" data-act="codex">Codex</button>
      <button class="btn" data-act="daily">Daily Dungeon<span class="sub">${(() => { const b = dailyBest(); return b ? `Today's best: ${b.score.toLocaleString()} (floor ${b.floor})` : "Same dungeon for everyone today"; })()}</span></button>
      ${c ? `<div class="empty-note" style="margin-top:10px">Starting a new game replaces your saved run. The daily dungeon doesn't touch it.</div>` : ""}
    `, "title-screen");
    this.on("[data-act=continue]", () => this.startGame(structuredClone(save.char)));
    this.on("[data-act=new]", () => this.openClassSelect(undefined, false));
    this.on("[data-act=daily]", () => this.openClassSelect(undefined, true));
    this.on("[data-act=codex]", () => this.openCodex(() => this.openTitle()));
  }

  // Hero select: pick from a dropdown, then see that one hero's model, stats and abilities.
  openClassSelect(selected = this.lastHero || "samurai", daily = this.dailyPick || false) {
    this.lastHero = selected; this.dailyPick = daily;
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
    this.diffPick ||= (() => { try { return localStorage.getItem("ashen-depths-difficulty") || "normal"; } catch { return "normal"; } })();
    const ascMax = unlockedAscension();
    this.ascPick = Math.min(this.ascPick ?? ascMax, ascMax);
    const ascOpts = Array.from({ length: ascMax + 1 }, (_, i) => `<option value="${i}" ${i === this.ascPick ? "selected" : ""}>${i ? `Ascension ${i}` : "No ascension"}</option>`).join("");
    const best = bestFloor(selected, this.diffPick || "normal");
    const diffOpts = DIFFICULTY_ORDER.map((id) => `<option value="${id}" ${id === this.diffPick ? "selected" : ""}>${DIFFICULTIES[id].name}</option>`).join("");
    const passive = PASSIVES[selected] ? `<li class="passive"><span class="ai">★</span><span><b>${PASSIVES[selected].name}</b> <small>passive</small><br><small>${esc(PASSIVES[selected].desc)}</small></span></li>` : "";
    const lockNote = open ? "" : `<div class="lock-note">🔒 Locked. ${esc(fp.text)} (${fp.have}/${fp.need}).</div>`;
    this.render(`<div class="panel hero-panel">
      <div class="panel-head"><button class="x" data-act="back">←</button><h2>${daily ? "Daily Dungeon" : "Choose your hero"}</h2>
        <label class="hero-select"><select id="hero-pick" aria-label="Hero">${options}</select></label>
        ${daily ? "" : `<label class="hero-select"><select id="diff-pick" aria-label="Difficulty">${diffOpts}</select></label>`}
        ${ascMax && !daily ? `<label class="hero-select"><select id="asc-pick" aria-label="Ascension">${ascOpts}</select></label>` : ""}
        <div class="spacer"></div>
        <button class="btn primary small" data-act="go" ${open ? "" : "disabled"}>${open ? "Begin" : "Locked"}</button></div>
      <div class="panel-body hero-body">
        <div class="hero-view" id="hero-view"><div class="hint">Drag to turn</div></div>
        <div class="hero-info">
          <p class="blurb">${c.blurb}</p>${lockNote}
          ${daily ? "" : `<p class="diff-note"><b>${difficulty(this.diffPick).name}:</b> ${esc(difficulty(this.diffPick).desc)}</p>`}
          ${this.ascPick && !daily ? `<ul class="asc-rules">${ASCENSION_RULES.slice(0, this.ascPick).map((r, i) => `<li><b>A${i + 1}</b> ${esc(r.text)}</li>`).join("")}</ul>` : ""}
          ${daily ? "" : `<p class="best-note">${best ? `Deepest floor with this hero on ${difficulty(this.diffPick).name}: <b>${best}</b>` : "No runs with this hero on this difficulty yet."}${ascMax ? "" : ` Reach floor ${ASCENSION_GOAL} to unlock Ascension.`}</p>`}
          <div class="mini-stats">${bars}</div>
          <ul class="abilities">${passive}${abl}</ul>
        </div>
      </div></div>`);
    // Hook up the controls first so a problem with the 3D preview can never block starting the game.
    this.root.querySelector("#hero-pick").addEventListener("change", (e) => this.openClassSelect(e.target.value, daily));
    this.on("[data-act=back]", () => this.openTitle());
    this.root.querySelector("#diff-pick")?.addEventListener("change", (e) => {
      this.diffPick = e.target.value;
      try { localStorage.setItem("ashen-depths-difficulty", this.diffPick); } catch { /* ignore */ }
      this.openClassSelect(selected, daily);
    });
    this.on("[data-act=go]", () => {
      if (!isUnlocked(selected)) return;
      if (daily) { this.startGame(newDaily(selected)); return; } // the daily is the same for everyone: always Normal
      clearSave(); this.startGame(newCharacter(selected, this.diffPick, this.ascPick || 0));
    });
    this.root.querySelector("#asc-pick")?.addEventListener("change", (e) => { this.ascPick = +e.target.value; this.openClassSelect(selected, daily); });
    try { (this.preview ||= new HeroPreview()).show(document.getElementById("hero-view"), selected); }
    catch (err) { console.warn("Hero preview failed", err); }
  }

  startGame(char) {
    this.close();
    this.hud.show(true);
    this.hud.fade(() => this.game.startRun(char));
  }

  // ---------------- pause menu ----------------
  openPause(tab = this.lastTab || "skills") {
    if (!this.game.char || this.game.player?.dead) return;
    this.lastTab = tab;
    const tabs = [["skills", "Skills"], ["gear", "Gear"], ["char", "Character"], ["codex", "Codex"]];
    const ch = this.game.char;
    const body = tab === "skills" ? this.skillsHtml() : tab === "gear" ? this.gearHtml(false) : tab === "codex" ? this.codexHtml() : this.charHtml();
    this.render(`<div class="panel">
      <div class="panel-head">
        <div class="tabs">${tabs.map(([k, n]) => `<button class="tab ${k === tab ? "on" : ""}" data-tab="${k}">${n}${k === "skills" && ch.skillPoints ? ` (${ch.skillPoints})` : ""}</button>`).join("")}</div>
        <div class="spacer"></div><button class="btn small" data-act="quit">Quit to title</button><button class="x" data-act="close">✕</button>
      </div>
      <div class="panel-body">${body}</div></div>`, "dim", true, `pause:${tab}`);
    this.on("[data-tab]", (el) => this.openPause(el.dataset.tab));
    this.on("[data-act=close]", () => this.close());
    this.on("[data-act=quit]", () => this.confirmQuit());
    this.on("[data-gfx]", (el) => { this.game.setQuality(el.dataset.gfx); this.openPause("char"); });
    this.on("[data-vol]", (el) => { sfx.setVolume(+el.dataset.vol); this.openPause("char"); });
    this.on("[data-music]", (el) => { const k = el.dataset.music; music.set(k, !music.settings[k]); this.openPause("char"); });
    if (tab === "skills") this.bindSkills();
    if (tab === "codex") this.bindCodex(() => this.openPause("codex"));
    if (tab === "gear") this.bindGear(false);
  }

  confirmQuit() {
    const g = this.game;
    if (g.daily) {
      const score = dailyScore({ floor: g.floor, bossKills: g.char.bossKills || 0, kills: g.char.kills });
      this.render(`<div class="panel" style="max-width:420px"><div class="panel-body" style="text-align:center">
        <p>End today's daily run? Your score so far is <b>${score.toLocaleString()}</b> and counts toward today's best.</p>
        <button class="btn" data-act="no">Keep playing</button><button class="btn primary" data-act="yes">End run</button></div></div>`, "dim", true);
      this.on("[data-act=no]", () => this.openPause());
      this.on("[data-act=yes]", () => { recordDaily(g.daily, { floor: g.floor, bossKills: g.char.bossKills || 0, kills: g.char.kills }, g.char.classId); g.clearFloor(); g.char = null; this.openTitle(); });
      return;
    }
    const save = loadSave();
    this.render(`<div class="panel" style="max-width:420px"><div class="panel-body" style="text-align:center">
      <p>${save ? `You'll return to your last bonfire (floor ${save.char.floor}). Progress since then is lost.` : "You haven't rested at a bonfire yet, so this run will be lost."}</p>
      <button class="btn" data-act="no">Keep playing</button><button class="btn primary" data-act="yes">Quit to title</button></div></div>`, "dim", true);
    this.on("[data-act=no]", () => this.openPause());
    this.on("[data-act=yes]", () => { this.game.clearFloor(); this.game.char = null; this.openTitle(); });
  }

  charHtml() {
    const ch = this.game.char, st = computeStats(ch, this.game.player.buffs);
    const rows = [["Class", CLASSES[ch.classId].name], ["Level", `${ch.level} (${ch.xp} / ${xpToNext(ch.level)} XP)`], ["Health", `${Math.ceil(ch.hp)} / ${st.hp}`], ["MP", `${Math.floor(ch.mp)} / ${st.mp}`],
      ["Attack", st.atk.toFixed(1)], ["Defense", st.def.toFixed(1)], ["Crit chance", `${st.crit.toFixed(1)}%`], ["Speed", st.speed.toFixed(2)],
      ["Gold", ch.gold], ["Embers", ch.embers || 0], ["Floor", this.game.floor], ["Enemies defeated", ch.kills],
      ["Floor curse", CURSES[this.game.curse] ? `${CURSES[this.game.curse].icon} ${CURSES[this.game.curse].name}` : "None"],
      ["Bonfire kindling", activeKindle(ch) ? `${KINDLINGS[ch.kindle.id].icon} ${KINDLINGS[ch.kindle.id].name} (until floor ${ch.kindle.until})` : "None"],
      ["Boss souls", Object.values(ch.souls || {}).reduce((a, b) => a + b, 0)], ["Lost souls", ch.lostSouls || 0],
      ["Triumph", activeTriumph(ch) ? `${SOUL_BOONS[ch.triumph.id].icon} ${SOUL_BOONS[ch.triumph.id].name} (until floor ${ch.triumph.until})` : "None"],
      ["Soul boons", Object.entries(ch.boons || {}).filter(([, n]) => n > 0).map(([id, n]) => `${SOUL_BOONS[id].icon}${n}`).join(" ") || "None"],
      ["Difficulty", `${difficulty(ch.difficulty).name}${ch.ascension ? ` · Ascension ${ch.ascension}` : ""}`]];
    const relics = (ch.relics || []).map((id) => RELICS[id]).filter(Boolean);
    const pacts = (ch.pacts || []).map((id) => SHRINES[id]).filter(Boolean);
    const q = this.game.quality;
    return `<div class="stats-list" style="max-width:420px">${rows.map(([a, b]) => `<span>${a}</span><span>${b}</span>`).join("")}</div>
      ${relics.length ? `<div class="slot-label">Relics</div><ul class="asc-rules">${relics.map((r) => `<li><b>${r.icon} ${esc(r.name)}</b> ${esc(r.desc)}</li>`).join("")}</ul>` : ""}
      ${pacts.length ? `<div class="slot-label">Shrine pacts (until you rest)</div><ul class="asc-rules">${pacts.map((p) => `<li><b>${p.icon} ${esc(p.name)}</b> ${esc(p.deal)}</li>`).join("")}</ul>` : ""}
      <div class="slot-label">Graphics</div>
      <div class="potion-row"><button class="btn small ${q === "ultra" ? "primary" : ""}" data-gfx="ultra">Ultra (real shadows, sharpest)</button><button class="btn small ${q === "high" ? "primary" : ""}" data-gfx="high">High (glow effects)</button><button class="btn small ${q === "low" ? "primary" : ""}" data-gfx="low">Low (smoother on older phones)</button></div>
      <div class="slot-label">Sound effects</div>
      <div class="potion-row">${VOLUME_LEVELS.map(([n, v]) => `<button class="btn small ${Math.abs(sfx.vol - v) < 0.01 ? "primary" : ""}" data-vol="${v}">${n}</button>`).join("")}</div>
      <div class="slot-label">Music & vibration</div>
      <div class="potion-row"><button class="btn small ${music.settings.music ? "primary" : ""}" data-music="music">Music: ${music.settings.music ? "On" : "Off"}</button><button class="btn small ${music.settings.vibrate ? "primary" : ""}" data-music="vibrate">Vibration: ${music.settings.vibrate ? "On" : "Off"}</button></div>
      <p class="empty-note">Controls: left side of the screen to move, ⚔ to attack (hold), the three round buttons for abilities. Keyboard: WASD, Space, 1-3, Q/E potions, F interact, Tab menu${ch.classId === "jester" ? ", R play card" : ""}.</p>
      <p class="empty-note">Embers ✹ drop from enemies. Spend them at the trader's Reforge tab to upgrade your gear. If you die, the embers you picked up since your last rest stay on that floor until you get back to it.</p>
      ${CURSES[this.game.curse] ? `<p class="empty-note"><b>${esc(CURSES[this.game.curse].name)}:</b> ${esc(curseText(this.game.curse))}</p>` : ""}
      <p class="empty-note">The ash meter under your bars fills while you explore. When it's full an Ash Hunter comes for you. It pauses once you're in the boss room.</p>`;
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
        const cls = [r ? "learned" : "", r >= n.maxRank ? "max" : "", prevOk && r < n.maxRank ? "open" : "", !prevOk ? "locked" : "", n.unlock ? "attack" : "", n.talent ? "talent" : "", sel === n.id ? "sel" : ""].join(" ");
        const mark = n.unlock ? ABILITIES[n.unlock].icon + " " : n.talent ? (n.tier === 7 ? "✦ " : "★ ") : "";
        return `<button class="node ${cls}" data-node="${n.id}"><span class="r">${r}/${n.maxRank}</span>${mark}${esc(n.name)}</button>`;
      }).join("");
      return `<div class="branch"><h4>${b.name}<small>${STAT_LABEL[b.stat]}</small></h4>${nodes}</div>`;
    }).join("");
    // Legendary skill: its own node under the three branches.
    const L = tree.find((n) => n.legendary);
    const legend = L ? (() => {
      const r = ch.ranks[L.id] || 0, open = canLearn({ ...ch, skillPoints: 99 }, L).ok;
      const cls = ["legendary", r ? "learned max" : "", !r && open ? "open" : "", !r && !open ? "locked" : "", sel === L.id ? "sel" : ""].join(" ");
      return `<button class="node ${cls}" data-node="${L.id}"><span class="r">${r ? "Learned" : `${L.cost} pts`}</span>${ABILITIES[L.unlock].icon} ${esc(L.name)} <small>· Legendary</small></button>`;
    })() : "";
    let detail = "";
    if (sel) {
      const n = tree.find((x) => x.id === sel), r = ch.ranks[n.id] || 0, can = canLearn(ch, n);
      detail = `<div class="detail"><div class="grow"><b>${esc(n.name)}</b> <span style="color:var(--muted)">(${r}/${n.maxRank})</span><br>${esc(n.desc)}</div>
        <button class="btn primary small" data-act="learn" ${can.ok ? "" : "disabled"}>${can.ok ? `Learn (${n.cost || 1} point${(n.cost || 1) > 1 ? "s" : ""})` : can.why}</button></div>`;
    }
    return `<div class="slots">${slots}<span class="pts">${ch.skillPoints} skill point${ch.skillPoints === 1 ? "" : "s"}</span></div>
      ${this.pickSlot !== undefined ? `<div class="empty-note">Choose an attack for slot ${this.pickSlot + 1}:</div>${picker}` : `<div class="empty-note" style="margin-top:-6px">Tap a slot to swap in an attack you've unlocked. You earn 1 point every level.</div>`}
      <div class="tree">${branches}</div>${legend}${detail}`;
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
    return `<button class="item ${this.selItem === it.id ? "sel" : ""}" style="--c:${R.color}" ${attrs}><div class="grow"><div class="n">${esc(itemName(it))}</div><div class="s">${R.name} ${gearLabel(it)} · ${statText(it.stats)}</div>${canEquip(this.game.char.classId, it) ? "" : `<div class="s worse">✖ Your class can’t use this</div>`}${it.summon ? `<div class="s trait">✦ ${esc(traitText(it))}</div>` : ""}${it.sig ? `<div class="s sig">⚔ ${esc(sigText(it))}</div>` : ""}${it.mythic ? `<div class="s mythic">✶ Surges to new stats every floor down · ${it.attuned ? `attuned to the ${esc(CLASSES[it.attuned]?.name || it.attuned)}: always boosts its strengths` : "any class"} · sells for ${mythicEmbers(it)} ✹</div>` : ""}${this.setLine(it)}</div>${extra}</button>`;
  }

  // "◈ Ashen Knight set 2/3" on an item, and the full bonus list for the detail box.
  setLine(it) {
    const S = setInfo(it, this.game.char?.equipment);
    return S ? `<div class="s" style="color:${S.color}">◈ ${esc(S.name)} set · ${S.have}/3 worn</div>` : "";
  }
  setDetail(it) {
    const S = setInfo(it, this.game.char?.equipment);
    if (!S) return "";
    return `<div class="set-bonus" style="--c:${S.color}"><b>◈ ${esc(S.name)} set</b>${S.lines.map((l) => `<div class="${l.on ? "on" : ""}">(${l.need}) ${esc(l.text)}</div>`).join("")}</div>`;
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
    const eq = Object.keys(SLOTS).map((s) => `<div class="slot-label">${SLOTS[s]}</div>${ch.equipment[s] ? this.itemHtml(ch.equipment[s]) + (ch.equipment[s].set ? this.setDetail(ch.equipment[s]) : "") : `<div class="empty-note">Nothing equipped</div>`}`).join("");
    const bag = ch.inventory.length
      ? ch.inventory.map((it) => this.itemHtml(it, trading ? (it.mythic ? `<span class="price ember">${mythicEmbers(it)} ✹</span>` : `<span class="price">${sellPrice(it)}g</span>`) : "", `data-item="${it.id}"`)).join("")
      : `<div class="empty-note">Your bag is empty. Enemies, mini-bosses, bosses and golden enemies drop gear.</div>`;
    const sel = ch.inventory.find((i) => i.id === this.selItem);
    const detail = sel ? `<div class="detail"><div class="grow"><b style="color:${RARITY[sel.rarity].color}">${esc(itemName(sel))}</b><br>${statText(sel.stats)}<br>${sel.summon ? `<span class="trait">✦ ${esc(traitText(sel))}</span><br>` : ""}${this.setDetail(sel)}<small>vs equipped: ${this.compareText(sel) || "same"}</small></div>
      ${trading ? `<button class="btn small" data-act="sell">Sell ${sel.mythic ? `${mythicEmbers(sel)} ✹` : `${sellPrice(sel)}g`}</button>` : `<button class="btn small" data-act="drop">Drop</button>`}
      ${trading && breakdownSouls(sel) ? `<button class="btn small" data-act="breakdown">Break down · ${breakdownSouls(sel)} ◈</button>` : ""}
      <button class="btn primary small" data-act="equip" ${canEquip(ch.classId, sel) ? "" : "disabled"}>${canEquip(ch.classId, sel) ? "Equip" : "Can’t use"}</button></div>` : "";
    const stats = ["hp", "mp", "atk", "def", "crit", "speed"].map((k) => `<span>${STAT_LABEL[k]}</span><span>${k === "crit" ? st[k].toFixed(1) + "%" : k === "speed" ? st[k].toFixed(2) : Math.round(st[k])}</span>`).join("");
    return `<div class="gear-grid"><div><div class="slot-label" style="margin-top:0">Equipped</div>${eq}<div class="slot-label">Stats</div><div class="stats-list">${stats}</div></div>
      <div><div class="slot-label" style="margin-top:0">Bag (${ch.inventory.length}/30)</div><div class="items">${bag}</div>${detail}</div></div>`;
  }

  bindGear(trading, reopen = () => this.openPause("gear")) {
    const ch = this.game.char;
    this.on("[data-item]", (el) => { this.selItem = el.dataset.item; reopen(); });
    this.on("[data-act=equip]", () => { equipItem(ch, this.selItem); this.selItem = null; reopen(); });
    this.on("[data-act=drop]", () => { ch.inventory = ch.inventory.filter((i) => i.id !== this.selItem); this.selItem = null; reopen(); });
    this.on("[data-act=breakdown]", () => {
      const n = breakDown(ch, this.selItem);
      if (n) this.hud.toast(`+${n} lost soul${n > 1 ? "s" : ""} ◈ (${ch.lostSouls}). Bind them in the Souls tab.`, "#c8b8ff");
      this.selItem = null; reopen();
    });
    this.on("[data-act=sell]", () => {
      const it = ch.inventory.find((i) => i.id === this.selItem);
      // Mythics sell for embers, everything else for gold.
      if (it) { if (it.mythic) ch.embers = (ch.embers || 0) + mythicEmbers(it); else ch.gold += sellPrice(it); ch.inventory = ch.inventory.filter((i) => i !== it); }
      this.selItem = null; reopen();
    });
  }

  // ---------------- trader ----------------
  // shady: the Ashmonger (rarer stock, no potions or reforging, sells embers for gold).
  openTrader(game, tab = "buy", shady = false) {
    const ch = game.char, T = shady ? game.shady : game.trader, stock = T.stock;
    const pp = (p) => Math.round(p.price * difficulty(ch.difficulty).potionPrice * ascensionMods(ch.ascension).tradePrice);
    const potions = Object.entries(POTIONS).map(([k, p]) => `<button class="btn small" data-potion="${k}" ${ch.gold < pp(p) ? "disabled" : ""}>${p.icon} ${p.name} · <span style="color:var(--gold)">${pp(p)}g</span> (have ${ch.potions[k]})</button>`).join("");
    const deal = shady && T.deal;
    if (!shady && tab === "buy" && this.lastTraderOpen !== T) { this.lastTraderOpen = T; T.line = traderLine({ secretSeen: getFlag("secretSeen"), lowHp: ch.hp < computeStats(ch).hp * 0.3, embers: ch.embers || 0, floor: game.floor, relics: (ch.relics || []).length, gold: ch.gold, ngPlus: false }); }
    const top = shady
      ? `<div class="empty-note" style="margin-top:0">"You walked past the fire. Brave... or foolish. I have things the old man won't sell."</div>
        <div class="slot-label">Embers</div><div class="potion-row"><button class="btn small" data-act="deal" ${T.dealDone || ch.gold < deal.price ? "disabled" : ""}>${T.dealDone ? "Sold out" : `✹ ${deal.embers} embers · <span style="color:var(--gold)">${deal.price}g</span>`}</button></div>`
      : `${T.line ? `<div class="empty-note trader-line" style="margin-top:0">"${esc(T.line)}"</div>` : ""}<div class="slot-label" style="margin-top:0">Potions</div><div class="potion-row">${potions}</div>`;
    const buy = `${top}
      <div class="slot-label">Equipment, armor & accessories</div><div class="items">${stock.length ? stock.map((it) => this.itemHtml(it, `<span class="price">${it.price}g</span>`, `data-buy="${it.id}"`)).join("") : `<div class="empty-note">Sold out.</div>`}</div>
      ${(() => { const it = stock.find((i) => i.id === this.selBuy); return it ? `<div class="detail"><div class="grow"><b style="color:${RARITY[it.rarity].color}">${esc(it.name)}</b><br>${statText(it.stats)}<br>${it.summon ? `<span class="trait">✦ ${esc(traitText(it))}</span><br>` : ""}${this.setDetail(it)}<small>vs equipped: ${this.compareText(it) || "same"}</small></div>
        <button class="btn primary small" data-act="buy" ${ch.gold < it.price || ch.inventory.length >= 30 ? "disabled" : ""}>${ch.inventory.length >= 30 ? "Bag full" : `Buy ${it.price}g`}</button></div>` : ""; })()}`;
    const body = tab === "buy" ? buy : tab === "forge" ? this.forgeHtml() : tab === "souls" ? this.soulsHtml() : this.gearHtml(true);
    const tabs = shady ? [["buy", "Buy"], ["sell", "Sell & equip"]] : [["buy", "Buy"], ["sell", "Sell & equip"], ["forge", "Reforge"], ["souls", "Souls"]];
    this.render(`<div class="panel"><div class="panel-head"><h2>${shady ? "The Ashmonger" : "Trader"}</h2>
      <div class="tabs">${tabs.map(([k, n]) => `<button class="tab ${tab === k ? "on" : ""}" data-tab="${k}">${n}</button>`).join("")}</div>
      <div class="spacer"></div><span class="gold" style="font-weight:700;margin-right:8px">● ${ch.gold}g</span><span class="ember" style="font-weight:700;margin-right:8px">✹ ${ch.embers || 0}</span><button class="x" data-act="close">✕</button></div>
      <div class="panel-body">${body}</div></div>`, "dim", true, `trader:${shady}:${tab}`);
    const reopen = (t = tab) => this.openTrader(game, t, shady);
    this.on("[data-tab]", (el) => reopen(el.dataset.tab));
    this.on("[data-act=deal]", () => { if (deal && !T.dealDone && ch.gold >= deal.price) { ch.gold -= deal.price; ch.embers = (ch.embers || 0) + deal.embers; T.dealDone = true; this.hud.toast(`+${deal.embers} ✹`, "#ff8a3a"); } reopen("buy"); });
    this.on("[data-act=close]", () => this.close());
    this.on("[data-potion]", (el) => { const p = POTIONS[el.dataset.potion], cost = pp(p); if (ch.gold >= cost) { ch.gold -= cost; ch.potions[el.dataset.potion]++; } reopen("buy"); });
    this.on("[data-buy]", (el) => { this.selBuy = el.dataset.buy; reopen("buy"); });
    this.on("[data-act=buy]", () => {
      const it = stock.find((i) => i.id === this.selBuy);
      if (it && ch.gold >= it.price && ch.inventory.length < 30) { ch.gold -= it.price; stock.splice(stock.indexOf(it), 1); delete it.price; ch.inventory.push(it); this.hud.itemToast(it); }
      this.selBuy = null; reopen("buy");
    });
    if (tab === "sell") this.bindGear(true, () => reopen("sell"));
    if (tab === "forge") this.bindForge(game);
    if (tab === "souls") this.bindSouls(game);
  }

  // ---------------- boss souls ----------------
  // Each soul can forge its boss's weapon, or be absorbed for a permanent stack of its boon.
  // Lost souls (from breaking down legendaries) bind three at a time into a random boss soul.
  soulsHtml() {
    const ch = this.game.char, souls = Object.entries(ch.souls || {}).filter(([, n]) => n > 0);
    const cost = soulForgeCost(this.game.floor), boons = ch.boons || {}, lost = ch.lostSouls || 0;
    const intro = `<div class="empty-note" style="margin-top:0">Every floor boss drops its soul. <b>Forge</b>: a soul and ${cost} ✹ make that boss's own legendary weapon for your class. <b>Absorb</b>: take in the soul for a permanent boon (up to ${MAX_BOON_STACKS} stacks per boss).</div>`;
    const full = ch.inventory.length >= 30;
    const list = souls.map(([id, n]) => {
      const S = SOUL_WEAPONS[id], B = SOUL_BOONS[id], have = boons[id] || 0, maxed = have >= MAX_BOON_STACKS;
      return `<div class="item soul"><div class="grow"><div class="n">${esc(BOSSES[id]?.name || id)} <small style="color:var(--muted)">×${n}</small></div>
        <div class="s">Forges a <b>${esc(S.title)}</b> weapon</div><div class="s sig">⚔ ${esc(S.sig)}: ${esc(S.desc)}</div>
        <div class="s boon">${B.icon} Absorb: ${esc(B.name)}, ${esc(boonText(id))} per stack (${have}/${MAX_BOON_STACKS})</div></div>
        <div class="soul-btns"><button class="btn primary small" data-soul="${id}" ${full || (ch.embers || 0) < cost ? "disabled" : ""}>${full ? "Bag full" : (ch.embers || 0) < cost ? `Need ${cost} ✹` : `Forge · ${cost} ✹`}</button>
        <button class="btn small" data-absorb="${id}" ${maxed ? "disabled" : ""}>${maxed ? "Boon maxed" : "Absorb"}</button></div></div>`;
    }).join("");
    const lostRow = `<div class="item soul"><div class="grow"><div class="n">Lost souls ◈ ${lost}</div><div class="s">Break down legendary gear in Sell &amp; equip to free them. ${LOST_PER_SOUL} bind into a random boss soul.</div></div>
      <button class="btn small" data-bind ${lost < LOST_PER_SOUL ? "disabled" : ""}>Bind · ${LOST_PER_SOUL} ◈</button></div>`;
    const owned = Object.entries(boons).filter(([, n]) => n > 0);
    const t = activeTriumph(ch);
    const boonList = (t ? `<div class="s boon">★ Triumph: ${SOUL_BOONS[t.id].icon} ${esc(SOUL_BOONS[t.id].name)}, ${esc(boonText(t.id, TRIUMPH_STACKS))} (until floor ${t.until})</div>` : "")
      + owned.map(([id, n]) => `<div class="s boon">${SOUL_BOONS[id].icon} ${esc(SOUL_BOONS[id].name)} ×${n}: ${esc(boonText(id, n))}</div>`).join("");
    return intro + `<div class="items">${list || `<div class="empty-note">You have no boss souls yet. Beat a floor boss.</div>`}${lostRow}</div>`
      + `<div class="slot-label">Your boons</div>${boonList || `<div class="empty-note">None yet.</div>`}`;
  }

  bindSouls(game) {
    this.on("[data-soul]", (el) => {
      const it = forgeSoulWeapon(game.char, el.dataset.soul, game.floor);
      if (it) { game.char.inventory.push(it); this.hud.banner(`${it.name} forged!`, "It's in your bag. Equip it from Sell & equip."); }
      this.openTrader(game, "souls");
    });
    this.on("[data-absorb]", (el) => {
      const id = el.dataset.absorb;
      if (absorbSoul(game.char, id)) this.hud.toast(`${SOUL_BOONS[id].icon} ${SOUL_BOONS[id].name} absorbed: ${boonText(id, game.char.boons[id])}`, "#c8b8ff");
      this.openTrader(game, "souls");
    });
    this.on("[data-bind]", () => {
      const id = bindLostSouls(game.char);
      if (id) this.hud.toast(`The lost souls bind into a soul of ${BOSSES[id]?.name || id}.`, "#c8b8ff");
      this.openTrader(game, "souls");
    });
  }

  // ---------------- bonfire ----------------
  openBonfire(game) {
    const ch = game.char, cost = kindleCost(game.floor), cur = activeKindle(ch);
    const opts = KINDLE_ORDER.map((id) => {
      const K = KINDLINGS[id], on = cur?.id === id;
      return `<button class="item kindle ${on ? "sel" : ""}" data-kindle="${id}" ${on || (ch.embers || 0) < cost ? "disabled" : ""}><div class="grow"><div class="n">${K.icon} ${esc(K.name)}</div><div class="s">${esc(K.desc)} until the next bonfire</div></div><span class="price ember">${on ? "Burning" : `${cost} ✹`}</span></button>`;
    }).join("");
    this.render(`<div class="panel" style="max-width:560px"><div class="panel-head"><h2>Bonfire</h2><div class="spacer"></div><span class="ember" style="font-weight:700;margin-right:8px">✹ ${ch.embers || 0}</span><button class="x" data-act="close">✕</button></div>
      <div class="panel-body">
        <button class="btn primary" data-act="rest" ${game.restedHere ? "disabled" : ""}>${game.restedHere ? "Rested ✓" : game.daily ? "Rest (heal)" : "Rest & save"}<span class="sub">${game.daily ? "Daily runs aren't saved" : "Restore health and MP, and save your progress"}</span></button>
        <div class="slot-label">Kindle the fire</div>
        <div class="empty-note" style="margin-top:0">Burn embers for one blessing that lasts until the next bonfire (floor ${game.floor + 5}). Embers spent here can't reforge your gear.${cur ? ` Burning now: <b>${esc(KINDLINGS[cur.id].name)}</b>. Picking another replaces it.` : ""}</div>
        <div class="items">${opts}</div>
        <div class="empty-note">Walk past without resting and someone else may be waiting for you deeper down.</div>
      </div></div>`, "dim", true, "bonfire");
    this.on("[data-act=close]", () => this.close());
    this.on("[data-act=rest]", () => { game.rest(); this.openBonfire(game); });
    this.on("[data-kindle]", (el) => {
      const before = computeStats(ch);
      if (kindle(ch, el.dataset.kindle, game.floor)) {
        const after = computeStats(ch);
        ch.hp = Math.min(after.hp, ch.hp + Math.max(0, after.hp - before.hp));
        game.fx.ring(game.level.bonfire.pos, 4, 0xff7a2a, 0.8);
        this.hud.toast(`${KINDLINGS[el.dataset.kindle].name} kindled`, "#ff8a3a");
      }
      this.openBonfire(game);
    });
  }

  // ---------------- reforge (ember upgrades) ----------------
  forgeHtml() {
    const ch = this.game.char;
    const gear = [...Object.values(ch.equipment).filter(Boolean), ...ch.inventory].filter((i) => !i.mythic); // mythics can't be reforged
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
        Now: ${statText(sel.stats)}${next ? `<br>Next: <span class="better">${statText(next)}</span><br><small class="worse">${Math.round(reforgeFailChance(sel) * 100)}% chance to fail (you get ${Math.round(cost * REFORGE_REFUND)} ✹ back)</small>` : ""}</div>
        ${cost === null ? `<button class="btn small" disabled>Fully reforged</button>` : `<button class="btn primary small" data-act="reforge" ${ch.embers >= cost ? "" : "disabled"}>${ch.embers >= cost ? `Reforge ${cost} ✹` : `Need ${cost} ✹`}</button>`}</div>`;
      // +5 or higher: can be reforged up to the next rarity tier.
      const nr = nextRarity(sel);
      if (canAscend(sel)) {
        const ac = ascendCost(sel), R2 = RARITY[nr];
        detail += `<div class="detail ascend" style="--c:${R2.color}"><div class="grow"><b style="color:${R2.color}">Ascend to ${R2.name}</b><br>
          Becomes: <span class="better">${statText(ascendStats(sel))}</span><br><small style="color:var(--muted)">Reforge level goes back to +0 so it can climb again.</small><br>
          <small class="worse">${Math.round(reforgeFailChance(sel) * 100)}% chance to fail (you get ${Math.round(ac * REFORGE_REFUND)} ✹ back)</small></div>
          <button class="btn primary small" data-act="ascend" ${ch.embers >= ac ? "" : "disabled"}>${ch.embers >= ac ? `Ascend ${ac} ✹` : `Need ${ac} ✹`}</button></div>`;
      } else if (nr && !sel.sig) detail += `<div class="empty-note">At +${ASCEND_AT} this can be reforged up to <b style="color:${RARITY[nr].color}">${RARITY[nr].name}</b>.</div>`;
    }
    return `<div class="empty-note" style="margin-top:0">Each reforge adds 8% to an item's stats, up to +${MAX_UPGRADE}. The price grows with every level, and rarer or deeper gear costs more. Reforging can fail (more often at higher levels); a failed try keeps the item as it was and gives back ${Math.round(REFORGE_REFUND * 100)}% of the embers. At +${ASCEND_AT} or higher, gear can be reforged up to the next rarity (up to Legendary).</div>
      <div class="items">${list}</div>${detail}`;
  }

  bindForge(game) {
    const ch = game.char;
    this.on("[data-forge]", (el) => { this.selForge = el.dataset.forge; this.openTrader(game, "forge"); });
    this.on("[data-act=reforge]", () => {
      const it = [...Object.values(ch.equipment).filter(Boolean), ...ch.inventory].find((i) => i.id === this.selForge);
      if (!it) return;
      const isEquipped = Object.values(ch.equipment).includes(it);
      const before = isEquipped ? computeStats(ch) : null;
      const r = tryReforge(ch, it);
      if (!r) return;
      if (!r.ok) this.hud.toast(`The reforge failed! ${itemName(it)} is unchanged. ${r.refund} ✹ returned.`, "#ff5a4a");
      else {
        if (before) { const after = computeStats(ch); ch.hp += Math.max(0, after.hp - before.hp); ch.mp += Math.max(0, after.mp - before.mp); }
        this.hud.toast(`${itemName(it)} reforged!`, "#ff8a3a");
        game.trackMax?.("maxReforge", upgradeLevel(it));
      }
      this.openTrader(game, "forge");
    });
    this.on("[data-act=ascend]", () => {
      const it = [...Object.values(ch.equipment).filter(Boolean), ...ch.inventory].find((i) => i.id === this.selForge);
      if (!it) return;
      const before = Object.values(ch.equipment).includes(it) ? computeStats(ch) : null;
      const r = tryAscend(ch, it);
      if (!r) return;
      if (!r.ok) this.hud.toast(`The ascension failed! ${itemName(it)} is unchanged. ${r.refund} ✹ returned.`, "#ff5a4a");
      else {
        if (before) { const after = computeStats(ch); ch.hp += Math.max(0, after.hp - before.hp); ch.mp += Math.max(0, after.mp - before.mp); }
        this.hud.banner(`${it.name} ascended!`, `Now ${RARITY[it.rarity].name}`);
      }
      this.openTrader(game, "forge");
    });
  }

  // ---------------- run summary ----------------
  runSummaryHtml(ch) {
    const r = ch.run;
    if (!r) return "";
    const t = Math.floor(r.time), time = `${Math.floor(t / 3600) ? Math.floor(t / 3600) + "h " : ""}${Math.floor((t % 3600) / 60)}m ${t % 60}s`;
    const fmt = (n) => Math.round(n).toLocaleString();
    const rows = [
      ["Killed by", esc(r.killer || "the Depths")], ["Time", time],
      ["Enemies slain", fmt(r.kills)], ["Mini-bosses / bosses", `${r.minis} / ${r.bosses}`],
      ["Damage dealt", fmt(r.dmgDealt)], ["Damage taken", fmt(r.dmgTaken)], ["Biggest hit", fmt(r.biggestHit)],
      ["Gold earned", fmt(r.gold)], ["Embers earned", fmt(r.embers)], ["Potions drunk", r.potions],
      ["Secrets found", r.secrets], ["Shrines used", r.shrines], ["Trials won", r.trials],
      ["Mode", `${difficulty(ch.difficulty).name}${ch.ascension ? ` · A${ch.ascension}` : ""}`],
    ];
    return `<div class="run-summary">${rows.map(([a, b]) => `<span>${a}</span><b>${b}</b>`).join("")}</div>`;
  }

  // ---------------- relics & lore ----------------
  // After a boss: pick 1 of 3 relics. Closing without picking takes the first one, so it's never lost.
  openRelicPick(game, choices) {
    this.render(`<div class="panel" style="max-width:520px"><div class="panel-head"><h2>Choose a relic</h2></div>
      <div class="panel-body"><p class="empty-note" style="margin-top:0">Relics last for the rest of this run.</p>
      <div class="relic-choices">${choices.map((id) => { const R = RELICS[id]; return `<button class="relic" data-relic="${id}"><span class="ri">${R.icon}</span><b>${esc(R.name)}</b><small>${esc(R.desc)}</small></button>`; }).join("")}</div></div></div>`, "dim", false);
    this.on("[data-relic]", (el) => { this.close(); game.takeRelic(el.dataset.relic); });
  }

  openLore(note, n, total) {
    this.render(`<div class="panel" style="max-width:480px"><div class="panel-head"><h2>${esc(note.title)}</h2><div class="spacer"></div><button class="x" data-act="close">✕</button></div>
      <div class="panel-body"><p class="lore-text">${esc(note.text)}</p><p class="empty-note">Note ${n} of ${total}. Read it again any time in the Codex → Journal.</p>
      <button class="btn primary" data-act="close">Close</button></div></div>`, "dim", true);
    this.on("[data-act=close]", () => this.close());
  }

  // ---------------- shrine ----------------
  openShrine(game) {
    const sh = game.shrine, S = sh && shrineDef(sh.id), offering = sh && !!OFFERINGS[sh.id];
    if (!S || sh.used) return;
    this.render(`<div class="panel" style="max-width:440px"><div class="panel-head"><h2>${S.icon} ${esc(S.name)}</h2><div class="spacer"></div><button class="x" data-act="close">✕</button></div>
      <div class="panel-body" style="text-align:center">
        <p class="shrine-deal">${esc(S.deal)}</p>
        <p class="empty-note">${offering ? "A one-time offering. The shrine goes dark once you pay." : "A pact lasts until you next rest at a bonfire. The shrine goes dark once you accept."}</p>
        <button class="btn" data-act="close">Walk away</button><button class="btn primary" data-act="accept">${offering ? "Make the offering" : "Accept the pact"}</button>
      </div></div>`, "dim", true);
    this.on("[data-act=close]", () => this.close());
    this.on("[data-act=accept]", () => { this.close(); game.acceptShrine(); });
  }

  // ---------------- codex ----------------
  openCodex(back) {
    this.render(`<div class="panel"><div class="panel-head"><button class="x" data-act="back">←</button><h2>Codex</h2><div class="spacer"></div></div>
      <div class="panel-body">${this.codexHtml()}</div></div>`, "dim", false, "codex");
    this.on("[data-act=back]", back);
    this.bindCodex(() => this.openCodex(back));
  }

  codexHtml() {
    const tab = this.codexTab || "beasts";
    const tabs = `<div class="tabs codex-tabs">${[["beasts", "Bestiary"], ["journal", "Journal"], ["ach", "Achievements"]].map(([k, n]) => `<button class="tab ${k === tab ? "on" : ""}" data-ctab="${k}">${n}</button>`).join("")}</div>`;
    if (tab === "journal") return tabs + this.journalHtml();
    if (tab === "ach") return tabs + this.achievementsHtml();
    return tabs + this.bestiaryHtml();
  }

  // Lore notes found on any run.
  journalHtml() {
    const found = loreFound();
    const notes = LORE.map((l, i) => found.includes(l.id)
      ? `<div class="codex-card lore-note"><div class="cn">${i + 1}. ${esc(l.title)}</div><p class="lore">${esc(l.text)}</p></div>`
      : `<div class="codex-card unknown"><div class="cn">${i + 1}. ???</div><div class="s">Not found yet</div></div>`).join("");
    return `<div class="empty-note" style="margin-top:0">${found.length} of ${LORE.length} notes found. Notes turn up on some floors; once found, they stay here for good.</div><div class="journal">${notes}</div>`;
  }

  achievementsHtml() {
    const list = achievementList(), done = list.filter((a) => a.done).length;
    return `<div class="empty-note" style="margin-top:0">${done} of ${list.length} unlocked.</div><div class="codex-grid">${list.map((a) => `
      <div class="codex-card ${a.done ? "ach-done" : ""}"><div class="cn">${a.done ? "🏆 " : ""}${esc(a.name)}</div><div class="s">${esc(a.desc)}</div>
      ${a.done ? "" : `<div class="ach-bar"><i style="width:${Math.round((a.have / a.need) * 100)}%"></i></div><div class="s">${a.have} / ${a.need}</div>`}</div>`).join("")}</div>`;
  }

  bestiaryHtml() {
    const kills = codexKills(), all = codexEntries();
    const groups = [["mob", "Monsters"], ["mini", "Mini-bosses"], ["boss", "Bosses"]];
    const total = Object.values(all).flat(), found = total.filter((e) => kills[e.id]).length;
    const cards = (list) => list.map((e) => {
      const n = kills[e.id] || 0;
      if (!n) return `<div class="codex-card unknown"><div class="cn">???</div><div class="s">Not yet slain</div></div>`;
      const full = n >= STAT_KILLS[e.kind];
      const sel = this.selCodex === e.id;
      return `<button class="codex-card ${sel ? "sel" : ""}" data-codex="${e.id}"><div class="cn">${esc(e.name)}</div><div class="s">${n} slain</div>
        ${sel ? `<p class="lore">${esc(e.lore || "")}</p>${full
          ? `<div class="s">Floor 1: ${e.hp} HP · ${e.atk} ATK · ${e.def} DEF · ${e.speed} SPD</div><div class="s tip">Tip: ${esc(e.tip || "")}</div>`
          : `<div class="s">Slay ${STAT_KILLS[e.kind] - n} more to learn its stats and weakness.</div>`}` : ""}</button>`;
    }).join("");
    return `<div class="empty-note" style="margin-top:0">${found} of ${total.length} discovered. Tap an entry to read it. Kills count across all runs.</div>
      ${groups.map(([k, name]) => `<div class="slot-label">${name}</div><div class="codex-grid">${cards(all[k])}</div>`).join("")}`;
  }

  bindCodex(reopen) {
    this.on("[data-ctab]", (el) => { this.codexTab = el.dataset.ctab; reopen(); });
    this.on("[data-codex]", (el) => { this.selCodex = this.selCodex === el.dataset.codex ? null : el.dataset.codex; reopen(); });
  }

  // ---------------- death ----------------
  openDeath(game) {
    if (game.daily) {
      const r = game.dailyResult || { score: 0, best: 0 };
      const id = game.char.classId;
      this.render(`<h1>You Died</h1><p>Daily Dungeon · Floor ${game.floor} · Level ${game.char.level}</p>
        <p>Score <b>${r.score.toLocaleString()}</b>${r.isBest ? " · new best today!" : ` · today's best ${r.best.toLocaleString()}`}</p>
        ${this.runSummaryHtml(game.char)}
        <button class="btn primary" data-act="again">Try today's dungeon again</button>
        <button class="btn" data-act="title">Title screen</button>`, "death");
      this.on("[data-act=again]", () => this.startGame(newDaily(id)));
      this.on("[data-act=title]", () => { game.clearFloor(); game.char = null; this.openTitle(); });
      return;
    }
    const save = loadSave();
    this.render(`<h1>You Died</h1><p>Floor ${game.floor} · Level ${game.char.level}${game.newBest ? ` · <b class="ember">New best!</b>` : ""}</p>
      ${this.runSummaryHtml(game.char)}
      ${save ? `<button class="btn primary" data-act="load">Return to bonfire<span class="sub">Floor ${save.char.floor} · Level ${save.char.level}</span></button>` : ""}
      <button class="btn ${save ? "" : "primary"}" data-act="retry">New run as ${CLASSES[game.char.classId].name}</button>
      <button class="btn" data-act="title">Title screen</button>`, "death");
    this.on("[data-act=load]", () => this.startGame(structuredClone(loadSave().char)));
    this.on("[data-act=retry]", () => { const id = game.char.classId, dif = game.char.difficulty, asc = game.char.ascension || 0; clearSave(); this.startGame(newCharacter(id, dif, asc)); });
    this.on("[data-act=title]", () => { game.clearFloor(); game.char = null; this.openTitle(); });
  }
}

function newDaily(classId) {
  const c = newCharacter(classId);
  c.daily = dailyKey();
  return c;
}
