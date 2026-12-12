// Every attack in the game. Classes reference these by id.
//
// Effect types (run in order when the ability fires):
//   melee  { range, arc (degrees), mult, hits, interval, stun, slow, poison, knock, drain (heal % of damage), color }
//   proj   { speed, mult, count, spread, pierce, range, radius (explodes), size, color, stun, slow, poison }
//   aoe    { at: "self" | "target", radius, mult, delay, ticks, interval, stun, slow, root, poison, pull, drain, color }
//   dash   { dist, back, mult (hits along the path), invuln, teleport, stun }
//   buff   { duration, mods: { crit, def, atkMul, speed, hpRegen }, invisible, aura }
//          hpRegen is a fraction of max health each second. aura is a color: a ward that follows the caster.
//   heal   { pct }
//   summon { kind: "wolf" | "ghoul", count, duration }
//   trap   { radius, mult, arm, life, root, stun }
//   random { pool: [ability ids] }
//   counter { window, range, mult, stun } — block the next hit within `window` seconds and strike back
//   chain  { mult, jumps, range, jump, falloff, stun } — lightning that leaps between enemies
// `mult` multiplies the player's attack stat. `cd` is seconds, `mp` is mana cost.

export const ABILITIES = {
  // ---------------- Samurai ----------------
  katana_slash: { name: "Katana Slash", icon: "⚔", cd: 0.45, mp: 0,
    effects: [{ type: "melee", range: 2.6, arc: 120, mult: 1.1, color: 0xe8e2d0 }] },
  riposte: { name: "Riposte", icon: "⟲", cd: 6, mp: 12, desc: "Raise your guard for 1s. The next hit is blocked completely and you strike back all around you, stunning. Half the cooldown back if nothing comes.",
    effects: [{ type: "counter", window: 1.0, range: 3.6, mult: 2.2, stun: 1.2, color: 0xfff1b0 }] },
  whirlwind_cut: { name: "Whirlwind Cut", icon: "🌀", cd: 8, mp: 22, desc: "Spin twice, hitting all around you.",
    effects: [{ type: "melee", range: 3.4, arc: 360, mult: 0.9, hits: 2, interval: 0.22, color: 0xc9d6ff }] },
  focus_stance: { name: "Focus Stance", icon: "◎", cd: 14, mp: 20, desc: "+35% crit and +20% damage for 7s.",
    effects: [{ type: "buff", duration: 7, mods: { crit: 35, atkMul: 1.2 } }] },
  wind_blade: { name: "Wind Blade", icon: "≋", cd: 4, mp: 12, desc: "Fire a piercing crescent of wind.",
    effects: [{ type: "proj", speed: 20, mult: 1.5, pierce: true, range: 16, size: 0.5, color: 0xbfe6ff }] },
  thousand_cuts: { name: "Thousand Cuts", icon: "✸", cd: 9, mp: 24, desc: "Six rapid slashes in front of you.",
    effects: [{ type: "melee", range: 2.9, arc: 140, mult: 0.5, hits: 6, interval: 0.09, color: 0xffd0d0 }] },
  crescent_moon: { name: "Crescent Moon", icon: "☾", cd: 12, mp: 30, desc: "A huge, slow cut that stuns.",
    effects: [{ type: "melee", range: 4.2, arc: 170, mult: 3.2, stun: 1.0, knock: 3, color: 0xfff1b0 }] },

  // ---------------- Mage ----------------
  arcane_bolt: { name: "Arcane Bolt", icon: "✦", cd: 0.55, mp: 0,
    effects: [{ type: "proj", speed: 17, mult: 1.35, range: 15, size: 0.3, color: 0xa98bff }] },
  fireball: { name: "Fireball", icon: "🔥", cd: 3.5, mp: 20, desc: "Explodes on impact.",
    effects: [{ type: "proj", speed: 14, mult: 2.5, range: 15, radius: 2.8, size: 0.5, color: 0xff7a2a }] },
  frost_nova: { name: "Frost Nova", icon: "❄", cd: 7, mp: 24, desc: "Freeze nearby enemies, slowing them 50%.",
    effects: [{ type: "aoe", at: "self", radius: 4.5, mult: 1.1, slow: 3, color: 0x8fdcff }] },
  blink: { name: "Blink", icon: "⇢", cd: 5, mp: 15, desc: "Teleport forward.",
    effects: [{ type: "dash", dist: 7, teleport: true, invuln: true }] },
  chain_lightning: { name: "Chain Lightning", icon: "ϟ", cd: 6, mp: 28, desc: "A heavy bolt that leaps between up to five enemies and stuns each one.",
    effects: [{ type: "chain", mult: 2.75, jumps: 4, range: 14, jump: 7.5, falloff: 0.88, stun: 0.5, color: 0xb7e6ff }] },
  meteor: { name: "Meteor", icon: "☄", cd: 12, mp: 42, desc: "Call down a meteor after 1s. The blast stuns, then the crater burns.",
    effects: [
      { type: "aoe", at: "target", radius: 4.4, mult: 4.6, delay: 1.0, stun: 1.1, crater: true, color: 0xff4a12 },
      { type: "aoe", at: "target", radius: 3.4, mult: 0.35, delay: 1.15, ticks: 3, interval: 0.4, linger: true, noImpact: true, color: 0xff7a2a },
    ] },
  arcane_shield: { name: "Arcane Shield", icon: "⛨", cd: 14, mp: 28, desc: "+25 defense for 6s and heal 15%.",
    effects: [{ type: "buff", duration: 6, mods: { def: 25 } }, { type: "heal", pct: 0.15 }] },
  astral_aegis: { name: "Astral Aegis", icon: "💠", cd: 24, mp: 34, desc: "For 7s, an arcane ward grants +36 defense and regenerates 3.2% of your health each second.",
    effects: [{ type: "buff", duration: 7, mods: { def: 36, hpRegen: 0.032 }, aura: 0xa98bff }] },

  // ---------------- Heavy Knight ----------------
  greatsword_cleave: { name: "Greatsword Cleave", icon: "⚔", cd: 0.75, mp: 0,
    effects: [{ type: "melee", range: 3.0, arc: 150, mult: 1.3, knock: 1.2, color: 0xd8d8d8 }] },
  shield_bash: { name: "Shield Bash", icon: "⛉", cd: 5, mp: 10, desc: "Stun enemies in front of you.",
    effects: [{ type: "melee", range: 2.6, arc: 80, mult: 1.2, stun: 1.1, knock: 2.5, color: 0x9fb4ff }] },
  iron_wall: { name: "Iron Wall", icon: "▣", cd: 14, mp: 15, desc: "+30 defense for 6s.",
    effects: [{ type: "buff", duration: 6, mods: { def: 30 } }] },
  ground_slam: { name: "Ground Slam", icon: "⬣", cd: 8, mp: 18, desc: "Slam the ground, stunning around you.",
    effects: [{ type: "aoe", at: "self", radius: 4, mult: 1.7, stun: 0.7, color: 0xc8a070 }] },
  juggernaut_charge: { name: "Juggernaut Charge", icon: "➤", cd: 7, mp: 18, desc: "Charge forward, stunning what you hit.",
    effects: [{ type: "dash", dist: 8, mult: 1.4, stun: 1.0, invuln: true }] },
  war_cry: { name: "War Cry", icon: "♛", cd: 15, mp: 20, desc: "+35% damage for 6s and heal 10%.",
    effects: [{ type: "buff", duration: 6, mods: { atkMul: 1.35 } }, { type: "heal", pct: 0.1 }] },
  earthsplitter: { name: "Earthsplitter", icon: "⟰", cd: 11, mp: 28, desc: "Split the ground under your target.",
    effects: [{ type: "aoe", at: "target", radius: 3.2, mult: 3.0, delay: 0.45, stun: 1.0, color: 0xd08040 }] },

  // ---------------- Archer ----------------
  arrow_shot: { name: "Arrow", icon: "➳", cd: 0.5, mp: 0,
    effects: [{ type: "proj", speed: 24, mult: 1.25, range: 17, size: 0.22, color: 0xf2e3b5 }] },
  multishot: { name: "Multishot", icon: "⋔", cd: 5, mp: 14, desc: "Five arrows in a spread.",
    effects: [{ type: "proj", speed: 24, mult: 1.05, count: 5, spread: 40, range: 15, size: 0.22, color: 0xf2e3b5 }] },
  rain_of_arrows: { name: "Rain of Arrows", icon: "⇊", cd: 8, mp: 22, desc: "Arrows pour onto an area five times.",
    effects: [{ type: "aoe", at: "target", radius: 3.6, mult: 0.8, ticks: 5, interval: 0.3, color: 0xf2e3b5 }] },
  evasive_roll: { name: "Evasive Roll", icon: "↶", cd: 4, mp: 8, desc: "Roll backward out of danger.",
    effects: [{ type: "dash", dist: 5.5, back: true, invuln: true }] },
  piercing_shot: { name: "Piercing Shot", icon: "➹", cd: 5, mp: 16, desc: "A heavy arrow that goes through enemies.",
    effects: [{ type: "proj", speed: 34, mult: 2.6, pierce: true, range: 22, size: 0.3, color: 0xffffff }] },
  explosive_arrow: { name: "Explosive Arrow", icon: "✺", cd: 6, mp: 18, desc: "Explodes on impact.",
    effects: [{ type: "proj", speed: 22, mult: 2.2, range: 16, radius: 2.8, size: 0.3, color: 0xff8a3a }] },
  eagle_eye: { name: "Eagle Eye", icon: "◉", cd: 15, mp: 20, desc: "+40% crit and faster movement for 8s.",
    effects: [{ type: "buff", duration: 8, mods: { crit: 40, speed: 1.5 } }] },

  // ---------------- Jester ----------------
  juggled_dagger: { name: "Juggled Dagger", icon: "🗡", cd: 0.4, mp: 0,
    effects: [{ type: "proj", speed: 19, mult: 1.05, range: 11, size: 0.25, color: 0xff6ad5 }] },
  knife_fan: { name: "Knife Fan", icon: "✣", cd: 4.5, mp: 14, desc: "Throw seven knives in a wide fan.",
    effects: [{ type: "proj", speed: 19, mult: 0.85, count: 7, spread: 120, range: 11, size: 0.25, color: 0xff6ad5 }] },
  smoke_and_mirrors: { name: "Smoke & Mirrors", icon: "☁", cd: 8, mp: 18, desc: "Vanish forward. Enemies lose you for 2.5s.",
    effects: [{ type: "dash", dist: 6, invuln: true }, { type: "buff", duration: 2.5, mods: { crit: 50 }, invisible: true }] },
  jack_in_the_box: { name: "Jack-in-the-Box", icon: "🎁", cd: 8, mp: 18, desc: "Drop a box that bursts and stuns enemies.",
    effects: [{ type: "trap", radius: 3, mult: 3.0, arm: 0.5, life: 12, stun: 1.2 }] },
  wild_card: { name: "Wild Card", icon: "🃏", cd: 7, mp: 16, desc: "Random trick: fireball, meteor, heal or a stun burst.",
    effects: [{ type: "random", pool: ["fireball", "meteor", "healing_herbs", "confetti_cannon", "frost_nova"] }] },
  confetti_cannon: { name: "Confetti Cannon", icon: "🎉", cd: 8, mp: 18, desc: "Blast a cone of confetti that stuns.",
    effects: [{ type: "melee", range: 5.5, arc: 60, mult: 1.6, stun: 0.9, knock: 2, color: 0xffe14a }] },
  grand_finale: { name: "Grand Finale", icon: "🎆", cd: 14, mp: 32, desc: "A huge explosion around you after a short fuse.",
    effects: [{ type: "aoe", at: "self", radius: 5.5, mult: 2.8, delay: 0.6, stun: 1.0, color: 0xff4ad0 }] },

  // ---------------- Death Knight ----------------
  runeblade_strike: { name: "Runeblade Strike", icon: "⚔", cd: 0.6, mp: 0,
    effects: [{ type: "melee", range: 2.8, arc: 130, mult: 1.15, drain: 0.025, color: 0x6ad8ff }] },
  death_grip: { name: "Death Grip", icon: "☋", cd: 7, mp: 15, desc: "Drag enemies around your target to you and stun them.",
    effects: [{ type: "aoe", at: "target", radius: 3.2, mult: 0.8, pull: true, stun: 0.7, color: 0x6ad8ff }] },
  blood_boil: { name: "Blood Boil", icon: "♨", cd: 8, mp: 18, desc: "Boil the blood of all nearby enemies. Heals you for part of the damage.",
    effects: [{ type: "aoe", at: "self", radius: 4.2, mult: 0.9, poison: 2, drain: 0.04, color: 0xd8202a }] },
  bone_armor: { name: "Bone Armor", icon: "☗", cd: 15, mp: 18, desc: "+12 defense for 6s and heal 5%.",
    effects: [{ type: "buff", duration: 6, mods: { def: 12 } }, { type: "heal", pct: 0.05 }] },
  soul_reaper: { name: "Soul Reaper", icon: "☠", cd: 9, mp: 24, desc: "A huge reaping cut that steals life.",
    effects: [{ type: "melee", range: 3.6, arc: 150, mult: 2.4, drain: 0.08, knock: 1.5, color: 0x9a5aff }] },
  army_of_the_dead: { name: "Army of the Dead", icon: "☥", cd: 34, mp: 35, desc: "Raise three ghouls to fight for you for 14s.",
    effects: [{ type: "summon", kind: "ghoul", count: 3, duration: 14 }] },
  death_coil: { name: "Death Coil", icon: "◍", cd: 5, mp: 16, desc: "A bolt of death that heals you for a quarter of its damage.",
    effects: [{ type: "proj", speed: 18, mult: 1.9, range: 15, size: 0.4, drain: 0.15, color: 0x7aff6a }] },

  // ---------------- Ranger ----------------
  twin_blades: { name: "Twin Blades", icon: "⚔", cd: 0.4, mp: 0,
    effects: [{ type: "melee", range: 2.4, arc: 110, mult: 0.62, hits: 2, interval: 0.1, color: 0xb8ffb0 }] },
  snare_trap: { name: "Snare Trap", icon: "⊗", cd: 8, mp: 12, desc: "A trap that roots enemies in place.",
    effects: [{ type: "trap", radius: 2.6, mult: 0.8, arm: 0.4, life: 15, root: 1.5 }] },
  call_wolf: { name: "Call Wolf", icon: "🐺", cd: 22, mp: 25, desc: "A wolf fights beside you for 14s.",
    effects: [{ type: "summon", kind: "wolf", count: 1, duration: 14 }] },
  healing_herbs: { name: "Healing Herbs", icon: "✚", cd: 16, mp: 22, desc: "Heal 10% of your health.",
    effects: [{ type: "heal", pct: 0.1 }] },
  venom_blades: { name: "Venom Blades", icon: "☠", cd: 7, mp: 18, desc: "Spin with poisoned blades.",
    effects: [{ type: "melee", range: 3.0, arc: 360, mult: 1.15, poison: 4, color: 0x7dff5a }] },
  hunters_volley: { name: "Hunter's Volley", icon: "⋙", cd: 5, mp: 15, desc: "Three heavy bolts in a tight spread.",
    effects: [{ type: "proj", speed: 26, mult: 1.15, count: 3, spread: 18, range: 16, size: 0.25, color: 0xd9f7c0 }] },
  spike_trap: { name: "Spike Trap", icon: "⩚", cd: 8, mp: 16, desc: "A trap of iron spikes that hits hard and makes enemies bleed.",
    effects: [{ type: "trap", radius: 2.4, mult: 2.6, arm: 0.4, life: 15, poison: 3 }] },
  smoke_bomb: { name: "Smoke Bomb", icon: "💨", cd: 12, mp: 18, desc: "Slow everything around you and vanish for 2s.",
    effects: [{ type: "aoe", at: "self", radius: 4, mult: 0.3, slow: 2.5, color: 0x9a9a9a }, { type: "buff", duration: 2, mods: { speed: 1 }, invisible: true }] },
  alpha_pack: { name: "Alpha Pack", icon: "🐾", cd: 32, mp: 35, desc: "Two wolves fight beside you for 15s.",
    effects: [{ type: "summon", kind: "wolf", count: 2, duration: 15 }] },

  // ---------------- Legendary skills (one per class, 3 skill points) ----------------
  heavenly_severance: { name: "Heavenly Severance", icon: "⛩", cd: 20, mp: 45, legendary: true, desc: "Vanish through everything in a line, untouchable, then unleash four sweeping cuts all around you.",
    effects: [
      { type: "dash", dist: 8, mult: 3.0, invuln: true, stun: 0.6 },
      { type: "melee", range: 4.6, arc: 360, mult: 1.6, hits: 4, interval: 0.12, color: 0xff6a5a },
    ] },
  cataclysm: { name: "Cataclysm", icon: "🌋", cd: 26, mp: 60, legendary: true, desc: "Rip open the sky: a colossal meteor lands on your target after 1.2s, stuns everything, and leaves a huge burning crater.",
    effects: [
      { type: "aoe", at: "target", radius: 6.5, mult: 6.5, delay: 1.2, stun: 1.6, crater: true, color: 0xff3a0a },
      { type: "aoe", at: "target", radius: 5.2, mult: 0.5, delay: 1.35, ticks: 5, interval: 0.4, linger: true, noImpact: true, color: 0xff7a2a },
    ] },
  titans_wrath: { name: "Titan's Wrath", icon: "🗿", cd: 28, mp: 40, legendary: true, desc: "Slam the earth so hard everything around you is stunned, then fight as a titan for 8s: +30 defense and +30% damage.",
    effects: [
      { type: "aoe", at: "self", radius: 6, mult: 3.6, stun: 1.8, color: 0xc8a070 },
      { type: "buff", duration: 8, mods: { def: 30, atkMul: 1.3 }, aura: 0xc8a070 },
    ] },
  starfall_barrage: { name: "Starfall Barrage", icon: "🌠", cd: 18, mp: 45, legendary: true, desc: "Loose nine piercing star arrows in a wide arc, then starlight rains down on your target.",
    effects: [
      { type: "proj", speed: 26, mult: 1.8, count: 9, spread: 50, pierce: true, range: 18, size: 0.3, color: 0xfff0a0 },
      { type: "aoe", at: "target", radius: 5, mult: 1.1, delay: 0.8, ticks: 3, interval: 0.35, color: 0xfff0a0 },
    ] },
  curtain_call: { name: "Curtain Call", icon: "🎭", cd: 24, mp: 45, legendary: true, desc: "Vanish with +50% crit for 3s while a giant firework show erupts around you and stuns the whole crowd.",
    effects: [
      { type: "buff", duration: 3, mods: { crit: 50 }, invisible: true },
      { type: "aoe", at: "self", radius: 7, mult: 4.2, delay: 0.8, stun: 2.0, color: 0xff4ad0 },
    ] },
  lichs_dominion: { name: "Lich's Dominion", icon: "👑", cd: 36, mp: 50, legendary: true, desc: "Drag every nearby enemy to you, drain their life, and raise four ghouls for 18s.",
    effects: [
      { type: "aoe", at: "self", radius: 6.5, mult: 2.2, pull: true, poison: 3, drain: 0.1, color: 0x6ad8ff },
      { type: "summon", kind: "ghoul", count: 4, duration: 18 },
    ] },
  call_of_the_wild: { name: "Call of the Wild", icon: "🌲", cd: 36, mp: 50, legendary: true, desc: "Three wolves join the hunt for 18s and you run wild: faster, +25% damage, and you regenerate health.",
    effects: [
      { type: "summon", kind: "wolf", count: 3, duration: 18 },
      { type: "buff", duration: 10, mods: { speed: 1.5, atkMul: 1.25, hpRegen: 0.012 }, aura: 0x9fd88a },
    ] },
};

export function abilityDamageText(id) {
  const a = ABILITIES[id];
  const parts = [];
  for (const e of a.effects) {
    if (e.mult) {
      const n = e.hits || e.ticks || 1;
      parts.push(`${Math.round(e.mult * 100)}%${n > 1 ? ` x${n}` : ""}${e.count > 1 ? ` x${e.count} shots` : ""} damage`);
    }
  }
  return parts.join(", ");
}
