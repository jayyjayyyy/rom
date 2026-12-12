import { ABILITIES } from "./abilities.js";

// Stats: hp, mp, atk, def, crit (%), speed (units/sec).
// Every class: one basic attack + 3 starting abilities. Each skill tree branch
// boosts one stat and unlocks one new attack that can be swapped into an ability slot.

export const STAT_LABEL = { hp: "Health", mp: "MP", atk: "Attack", def: "Defense", crit: "Crit chance", speed: "Speed" };
const STAT_STEP = { hp: 14, mp: 12, atk: 1.5, def: 3, crit: 3, speed: 0.3 };

export const CLASSES = {
  samurai: {
    name: "Samurai", color: 0xb8312f, accent: 0xe8e2d0,
    blurb: "Fast blade-dancer. Big crits and dashing cuts.",
    base: { hp: 130, mp: 60, atk: 13, def: 6, crit: 15, speed: 6.2 },
    basic: "katana_slash", abilities: ["riposte", "whirlwind_cut", "focus_stance"],
    branches: [
      { name: "Way of the Blade", stat: "crit", upgrade: "whirlwind_cut", unlock: "crescent_moon" },
      { name: "Way of the Wind", stat: "speed", upgrade: "riposte", unlock: "wind_blade" },
      { name: "Way of the Spirit", stat: "hp", upgrade: "focus_stance", unlock: "thousand_cuts" },
    ],
    legendary: "heavenly_severance",
  },
  mage: {
    name: "Mage", color: 0x4a3aa8, accent: 0xa98bff,
    blurb: "Fragile but deadly at range. Fire, frost and teleports.",
    base: { hp: 95, mp: 130, atk: 18.5, def: 1, crit: 8, speed: 5.7 },
    mpRegen: 0.95, // spellcasters live on their MP: slower regen, so potions and timing matter
    basic: "arcane_bolt", abilities: ["fireball", "frost_nova", "blink"],
    branches: [
      { name: "Pyromancy", stat: "crit", upgrade: "fireball", unlock: "meteor" },
      { name: "Stormcalling", stat: "def", upgrade: "frost_nova", unlock: "chain_lightning" },
      { name: "Arcana", stat: "mp", upgrade: "blink", unlock: "arcane_shield" },
    ],
    legendary: "cataclysm",
  },
  knight: {
    name: "Heavy Knight", color: 0x5a6270, accent: 0xc0c8d8,
    blurb: "Walking fortress. Huge health, stuns and cleaves.",
    base: { hp: 165, mp: 50, atk: 13, def: 10, crit: 5, speed: 5.0 },
    basic: "greatsword_cleave", abilities: ["shield_bash", "iron_wall", "ground_slam"],
    branches: [
      { name: "Bulwark", stat: "def", upgrade: "iron_wall", unlock: "war_cry" },
      { name: "Vanguard", stat: "hp", upgrade: "shield_bash", unlock: "juggernaut_charge" },
      { name: "Ruin", stat: "crit", upgrade: "ground_slam", unlock: "earthsplitter" },
    ],
    legendary: "titans_wrath",
  },
  archer: {
    name: "Archer", color: 0x3f6b3a, accent: 0xf2e3b5,
    blurb: "Long-range sharpshooter. Keep moving, keep shooting.",
    base: { hp: 130, mp: 70, atk: 14, def: 6, crit: 12, speed: 6.0 },
    basic: "arrow_shot", abilities: ["multishot", "rain_of_arrows", "evasive_roll"],
    branches: [
      { name: "Marksman", stat: "crit", upgrade: "multishot", unlock: "piercing_shot" },
      { name: "Skirmisher", stat: "def", upgrade: "evasive_roll", unlock: "eagle_eye" },
      { name: "Demolition", stat: "mp", upgrade: "rain_of_arrows", unlock: "explosive_arrow" },
    ],
    legendary: "starfall_barrage",
  },
  jester: {
    name: "Jester", color: 0x9a2a7a, accent: 0xffe14a,
    blurb: "Chaotic trickster. Knives, traps and vanishing acts.",
    base: { hp: 116, mp: 80, atk: 12.5, def: 4, crit: 18, speed: 6.4 },
    basic: "juggled_dagger", abilities: ["knife_fan", "smoke_and_mirrors", "jack_in_the_box"],
    branches: [
      { name: "Sleight of Hand", stat: "crit", upgrade: "knife_fan", unlock: "wild_card", card: "ace" },
      { name: "Acrobatics", stat: "speed", upgrade: "smoke_and_mirrors", unlock: "confetti_cannon", card: "mirror" },
      { name: "Showstopper", stat: "hp", upgrade: "jack_in_the_box", unlock: "grand_finale", card: "encore" },
    ],
    legendary: "curtain_call",
  },
  deathknight: {
    name: "Death Knight", color: 0x1e2a3a, accent: 0x6ad8ff,
    blurb: "Armored necromancer. Drains life, drags enemies in, raises the dead.",
    base: { hp: 115, mp: 70, atk: 13, def: 5, crit: 8, speed: 5.3 },
    basic: "runeblade_strike", abilities: ["death_grip", "blood_boil", "bone_armor"],
    branches: [
      { name: "Blood", stat: "hp", upgrade: "blood_boil", unlock: "soul_reaper" },
      { name: "Unholy", stat: "crit", upgrade: "death_grip", unlock: "army_of_the_dead" },
      { name: "Bone", stat: "def", upgrade: "bone_armor", unlock: "death_coil" },
    ],
    legendary: "lichs_dominion",
  },
  ranger: {
    name: "Ranger", color: 0x5a4a2a, accent: 0x9fd88a,
    blurb: "Wilderness fighter. Twin blades, traps and a wolf companion.",
    base: { hp: 105, mp: 75, atk: 12, def: 5, crit: 10, speed: 6.0 },
    basic: "twin_blades", abilities: ["snare_trap", "call_wolf", "healing_herbs"],
    branches: [
      { name: "Beastmaster", stat: "hp", upgrade: "call_wolf", unlock: "alpha_pack" },
      { name: "Trapper", stat: "def", upgrade: "snare_trap", unlock: "venom_blades", mastery: "spike_trap" },
      { name: "Wayfinder", stat: "speed", upgrade: "healing_herbs", unlock: "hunters_volley", mastery: "smoke_bomb" },
    ],
    legendary: "call_of_the_wild",
  },
};

export const CLASS_ORDER = ["samurai", "mage", "knight", "deathknight", "archer", "jester", "ranger"];

// Each class's built-in passive, shown on the hero screen.
export const PASSIVES = {
  deathknight: { name: "Raise the Fallen", desc: "Enemies you kill leave a soul for 5s. Walk over it to raise a ghoul for 20s (2 at once, 3 with Army of the Dead)." },
  jester: { name: "Chaos Deck", desc: "Draw a card every 6s (hold up to 3) and tap the card button to play it: Swap, Wild Card, Joker or Fool's Luck." },
  ranger: { name: "Hunter's Mark", desc: "Your wolf's bites and your traps mark enemies. Marked enemies take 20% more damage for 4s." },
  archer: { name: "Steady Aim & Weak Points", desc: "Stand still for a moment and your next arrow is a heavy piercing shot. Bosses show a glowing weak point; arrows that land then always crit hard." },
};

// Jester cards. The deck draws these at random.
export const JESTER_CARDS = {
  swap: { name: "Swap", icon: "⇄", desc: "Trade places with the nearest enemy and stun it." },
  wild: { name: "Wild Card", icon: "🃏", desc: "Usually a strong buff for 6s. Sometimes a curse." },
  joker: { name: "Joker", icon: "🤡", desc: "Nearby enemies attack each other for a few seconds." },
  luck: { name: "Fool's Luck", icon: "🍀", desc: "For 20s, a killing blow leaves you at 25% health instead." },
  // Added to the deck by Jester skill-tree masteries.
  ace: { name: "Ace of Blades", icon: "♠", desc: "Throw 12 piercing knives in every direction." },
  mirror: { name: "Mirror Image", icon: "🪞", desc: "A decoy of you draws enemies for 6s." },
  encore: { name: "Encore", icon: "🎭", desc: "Draw 2 more cards right away." },
};
export const CARD_ORDER = ["swap", "wild", "joker", "luck"];

// Talents (tiers 6 and 7 of each branch) depend on the branch's stat. Tier 6 is a 2-rank talent
// whose strength comes from the class's own base stat (a high-crit class gets more crit damage
// from it, a high-defense class reflects more, and so on). Tier 7 is a 1-rank keystone.
export const TALENTS = {
  crit: {
    t6: { key: "critDmg", per: (b) => +(0.08 + b.crit / 300).toFixed(3), desc: (v) => `Critical hits deal +${Math.round(v * 100)}% more damage per rank` },
    t7: { key: "critHeal", value: 0.01, desc: () => "Critical hits heal you for 1% of your max health" },
  },
  speed: {
    t6: { key: "dodge", per: (b) => +(0.03 + Math.max(0, b.speed - 5) * 0.02).toFixed(3), desc: (v) => `${(v * 100).toFixed(1)}% chance per rank to dodge a hit completely` },
    t7: { key: "moveDmg", value: 0.2, desc: () => "+20% damage while you're moving" },
  },
  hp: {
    t6: { key: "regen", per: (b) => +(0.0008 + b.hp * 0.000008).toFixed(5), desc: (v) => `Regenerate ${(v * 100).toFixed(2)}% of your max health every second per rank` },
    t7: { key: "lastStand", value: 1, desc: () => "Below 35% health: take 30% less damage and deal 20% more" },
  },
  def: {
    t6: { key: "thorns", per: (b) => +(0.15 + b.def * 0.02).toFixed(3), desc: (v) => `Melee attackers take ${Math.round(v * 100)}% of the damage they deal back, per rank` },
    t7: { key: "bulwark", value: 1, desc: () => "Every 6s, the next hit you take is halved" },
  },
  mp: {
    t6: { key: "mpRegen", per: (b) => +(0.15 + b.mp * 0.001).toFixed(2), desc: (v) => `+${Math.round(v * 100)}% MP regeneration per rank` },
    t7: { key: "echo", value: 0.2, desc: () => "Abilities have a 20% chance to refund their MP and come back twice as fast" },
  },
};

// Each class names its talents its own way: [tier 6, tier 7] for each branch stat.
const TALENT_NAMES = {
  samurai: { crit: ["Keen Edge", "Bloodletting"], speed: ["Wind Step", "Momentum"], hp: ["Second Wind", "Last Stand"] },
  mage: { crit: ["Searing Focus", "Soul Siphon"], def: ["Frost Armor", "Ward"], mp: ["Mana Flow", "Arcane Echo"] },
  knight: { def: ["Spiked Plate", "Unbreakable"], hp: ["Iron Constitution", "Last Stand"], crit: ["Crushing Blows", "Battle Thirst"] },
  archer: { crit: ["Deadeye", "Predator's Instinct"], def: ["Barbed Leathers", "Hunter's Guard"], mp: ["Steady Breath", "Echoing Shot"] },
  jester: { crit: ["Sharp Wit", "Encore"], speed: ["Pratfall", "Showtime"], hp: ["Bounce Back", "Final Act"] },
  deathknight: { hp: ["Dark Vitality", "Undying Will"], crit: ["Runic Edge", "Soul Feast"], def: ["Bone Spikes", "Frozen Bulwark"] },
  ranger: { hp: ["Forager", "Wild Resilience"], def: ["Thorned Hide", "Ironbark"], speed: ["Light Feet", "Hunt's Rhythm"] },
};

// Builds the tree (3 branches x 7 tiers) for a class.
// Tier 1: stat (3 ranks) · Tier 2: empower a starting ability (2 ranks)
// Tier 3: stat (3 ranks) · Tier 4: unlock a new attack · Tier 5: capstone (big stat + 10% attack)
// Tier 6: talent (2 ranks, scales with the class's base stat) · Tier 7: keystone talent
// Mage only: tier 8 of Arcana unlocks Astral Aegis.
export const LEGENDARY_COST = 3;
const treeCache = {};
export function skillTree(classId) {
  return (treeCache[classId] ||= buildTree(classId));
}

function buildTree(classId) {
  const c = CLASSES[classId];
  const nodes = [];
  c.branches.forEach((b, bi) => {
    const step = STAT_STEP[b.stat];
    const label = STAT_LABEL[b.stat];
    const add = (tier, node) => nodes.push({ id: `${bi}-${tier}`, branch: bi, tier, ...node });
    add(1, { name: `${label} I`, maxRank: 3, stats: { [b.stat]: step }, desc: `+${fmt(b.stat, step)} ${label} per rank` });
    add(2, { name: `Empowered ${ABILITIES[b.upgrade].name}`, maxRank: 2, stats: { [b.stat]: step / 2 },
      upgrade: b.upgrade, desc: `${ABILITIES[b.upgrade].name}: +30% damage and -12% cooldown per rank. +${fmt(b.stat, step / 2)} ${label}` });
    add(3, { name: `${label} II`, maxRank: 3, stats: { [b.stat]: step * 1.5 }, desc: `+${fmt(b.stat, step * 1.5)} ${label} per rank` });
    add(4, { name: ABILITIES[b.unlock].name, maxRank: 1, stats: { [b.stat]: step }, unlock: b.unlock,
      desc: `New attack: ${ABILITIES[b.unlock].desc} Equip it in an ability slot. +${fmt(b.stat, step)} ${label}` });
    const extra = b.mastery ? ` Also unlocks ${ABILITIES[b.mastery].name}: ${ABILITIES[b.mastery].desc}` : b.card ? ` Also adds the ${JESTER_CARDS[b.card].name} card to your deck: ${JESTER_CARDS[b.card].desc}` : "";
    add(5, { name: `${b.name} Mastery`, maxRank: 1, stats: { [b.stat]: step * 3 }, atkPct: 10, unlock2: b.mastery, card: b.card,
      desc: `+${fmt(b.stat, step * 3)} ${label} and +10% attack.${extra}` });
    const T = TALENTS[b.stat], [n6, n7] = TALENT_NAMES[classId][b.stat], per = T.t6.per(c.base);
    add(6, { name: n6, maxRank: 2, stats: {}, talent: { key: T.t6.key, value: per }, desc: `Talent: ${T.t6.desc(per)}.` });
    add(7, { name: n7, maxRank: 1, stats: {}, talent: { key: T.t7.key, value: T.t7.value }, desc: `Keystone: ${T.t7.desc()}.` });
  });
  // Legendary skill: one per class, below the tree. Costs 3 points and needs any branch's Mastery.
  if (c.legendary) {
    const a = ABILITIES[c.legendary];
    nodes.push({ id: "L", branch: -1, tier: 0, legendary: true, cost: LEGENDARY_COST, name: a.name, maxRank: 1, stats: {}, unlock: c.legendary,
      desc: `Legendary skill: ${a.desc} Equip it in an ability slot. Costs ${LEGENDARY_COST} skill points and needs any branch's Mastery.` });
  }
  // Late Arcana spell. Other classes stay at seven tiers.
  if (classId === "mage") {
    const step = STAT_STEP.mp;
    const a = ABILITIES.astral_aegis;
    nodes.push({
      id: "2-8", branch: 2, tier: 8, name: a.name, maxRank: 1, stats: { mp: step }, unlock: "astral_aegis",
      desc: `New attack: ${a.desc} Equip it in an ability slot. +${fmt("mp", step)} MP`,
    });
  }
  return nodes;
}

function fmt(stat, v) {
  if (stat === "crit") return `${+v.toFixed(1)}%`;
  return `${+v.toFixed(1)}`;
}
