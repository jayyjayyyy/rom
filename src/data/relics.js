// Relics: run-changing passives. Beat a floor boss and pick 1 of 3.
export const RELICS = {
  cinder_heart: { name: "Cinder Heart", icon: "🔥", desc: "Dashes, rolls and blinks leave a trail of fire." },
  vampire_tooth: { name: "Vampire's Tooth", icon: "🦷", desc: "Critical hits heal you for 2% of your max health." },
  echo_stone: { name: "Echo Stone", icon: "🔁", desc: "Abilities have a 15% chance to come off cooldown instantly." },
  iron_will: { name: "Iron Will", icon: "🛡", desc: "Below 30% health you take 25% less damage." },
  executioner: { name: "Executioner's Mark", icon: "🪓", desc: "+40% damage to enemies below 25% health." },
  storm_sigil: { name: "Storm Sigil", icon: "⚡", desc: "Every 8th basic attack also fires 3 bolts of lightning." },
  ember_magnet: { name: "Ember Magnet", icon: "🧲", desc: "+30% embers from enemies." },
  glass_crown: { name: "Glass Crown", icon: "👑", desc: "+30% damage dealt, but +20% damage taken." },
  wraith_cloak: { name: "Wraith Cloak", icon: "👻", desc: "After you're hit, you can't be hurt for 0.8s (every 6s)." },
  bone_charm: { name: "Bone Charm", icon: "🦴", desc: "Kills have a 12% chance to heal you for 5%." },
  phoenix_ash: { name: "Phoenix Ash", icon: "🐦", desc: "Once per floor, a killing blow leaves you at 30% health." },
};
export const RELIC_IDS = Object.keys(RELICS);

// Three random relics you don't have yet (fewer if you have almost all of them).
export function relicChoices(owned, rand = Math.random, n = 3) {
  const pool = RELIC_IDS.filter((id) => !owned.includes(id));
  const out = [];
  while (out.length < n && pool.length) out.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  return out;
}
