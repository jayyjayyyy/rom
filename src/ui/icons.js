// Stroke icons for the attack and ability buttons. Menus keep the text glyphs in abilities.js.
const svg = (body) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`;

const ICONS = {
  katana_slash: svg(`<path d="M16.2 3.2c-.6 2.4-3 7-7.4 11.4"/><path d="M8.6 14.4l-2.6 2.2 3 .4 1.4-2z"/><path d="M5.6 17.2L3.4 20.4"/><path d="M14.6 4.4l2.4-.6"/>`),
  riposte: svg(`<path d="M12 4v4"/><path d="M7 7.5l5 2.5 5-2.5"/><path d="M8 13c0 4 8 4 8 0"/><path d="M12 13v7"/>`),
  whirlwind_cut: svg(`<path d="M12 5a7 7 0 1 0 2 13.7"/><path d="M12 9a3 3 0 1 0 1 5.8"/><path d="M14 4.2l-2 2.2 2.4.2"/>`),
  focus_stance: svg(`<circle cx="12" cy="12" r="3"/><path d="M12 3v3M12 18v3M3 12h3M18 12h3"/><path d="M6 6l2 2M16 16l2 2M18 6l-2 2M8 16l-2 2"/>`),
  wind_blade: svg(`<path d="M4 15c4-1 6-6 10-9"/><path d="M12 6h3.5V9"/><path d="M3 18c5 0 7-2 10-2s4 1.5 8 1"/>`),
  thousand_cuts: svg(`<path d="M5 7l14 3M5 12l14-2M5 17l14 2"/>`),
  crescent_moon: svg(`<path d="M16 4a8 8 0 1 0 0 16 6.5 6.5 0 0 1 0-16z"/>`),

  arcane_bolt: svg(`<path d="M13 3L6 13h5l-1 8 8-12h-5l0-6z"/>`),
  fireball: svg(`<path d="M12 20c4 0 6-3 6-6 0-2-1-3-2-4 0 2-1 3-2 3 1-3-1-6-3-8-1 3-3 4-3 7 0 4 2 8 4 8z"/>`),
  frost_nova: svg(`<path d="M12 3v18M5 6.5l14 11M19 6.5L5 17.5"/><circle cx="12" cy="12" r="2"/>`),
  blink: svg(`<path d="M4 12h10"/><path d="M11 7l5 5-5 5"/><path d="M16 8l4 4-4 4" opacity="0.7"/>`),
  chain_lightning: svg(`<path d="M14 3L7 12h4l-1 9 8-11h-4l0-7z"/>`),
  meteor: svg(`<circle cx="9" cy="15" r="4"/><path d="M11 12l8-8"/><path d="M14 4h5v5"/>`),
  arcane_shield: svg(`<path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6l7-3z"/><path d="M12 8v6"/>`),
  astral_aegis: svg(`<circle cx="12" cy="12" r="3"/><circle cx="12" cy="12" r="7"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>`),

  greatsword_cleave: svg(`<path d="M13 2.5l2.2 1.6L8.2 16.5H5.2L13 2.5z"/><path d="M6 16.2h5.2"/><path d="M8.2 16.6l-1.4 4.2"/>`),
  shield_bash: svg(`<path d="M12 3l6 2.5v5.5c0 4-2.6 6.6-6 8-3.4-1.4-6-4-6-8V5.5L12 3z"/><path d="M9 11h6"/>`),
  iron_wall: svg(`<path d="M5 19V8l7-4 7 4v11"/><path d="M5 12h14M9 12v7M15 12v7"/>`),
  ground_slam: svg(`<path d="M12 3v8"/><path d="M8 8l4 4 4-4"/><path d="M4 18c2-2 4-2 6 0s4 2 6 0 4-2 4 0"/>`),
  juggernaut_charge: svg(`<path d="M3 12h12"/><path d="M12 7l6 5-6 5"/><path d="M5 8v8"/>`),
  war_cry: svg(`<path d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4"/>`),
  earthsplitter: svg(`<path d="M12 3v10"/><path d="M8 20l4-7 4 7"/><path d="M4 20h16"/>`),

  arrow_shot: svg(`<path d="M4 20L18 6"/><path d="M13 5h6v6"/><path d="M7 14l3 3"/>`),
  multishot: svg(`<path d="M5 19L12 5M5 19l14-7M5 19l9 2"/><path d="M12 5h3M16 10h3M13 16h3"/>`),
  rain_of_arrows: svg(`<path d="M8 4l-2 6M12 3v7M16 4l2 6"/><path d="M6 14h12M7 18h10"/>`),
  evasive_roll: svg(`<circle cx="12" cy="12" r="7"/><path d="M16 8l2-3"/><path d="M9 15l-2 3"/>`),
  piercing_shot: svg(`<path d="M3 12h14"/><path d="M14 7l5 5-5 5"/><path d="M7 9v6"/>`),
  explosive_arrow: svg(`<path d="M5 19L14 10"/><circle cx="16.5" cy="7.5" r="2.5"/><path d="M16.5 3v1.5M16.5 11v1.5M12 7.5h1.5M19.5 7.5H21"/>`),
  eagle_eye: svg(`<ellipse cx="12" cy="12" rx="8" ry="5"/><circle cx="12" cy="12" r="2"/><path d="M4 12h2M18 12h2"/>`),

  juggled_dagger: svg(`<path d="M14 3l2 2-8 10-3 1 1-3 8-10z"/><path d="M8 16l-2 5"/>`),
  knife_fan: svg(`<path d="M12 20L8 6M12 20l0-14M12 20l4-14"/><path d="M8 6h2M11 6h2M14 6h2"/>`),
  smoke_and_mirrors: svg(`<path d="M6 16c-2-1-2-4 0-5 0-3 4-4 6-2 2-2 5-1 5 2 2 0 3 3 1 5"/><path d="M9 19h6"/>`),
  jack_in_the_box: svg(`<path d="M5 10h14v9H5z"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><circle cx="12" cy="14" r="1.2" fill="currentColor" stroke="none"/>`),
  wild_card: svg(`<rect x="6" y="4" width="12" height="16" rx="2"/><path d="M12 8l1.2 2.4L16 11l-2 1.8.6 2.7L12 14.2 9.4 15.5 10 12.8 8 11l2.8-.6z"/>`),
  confetti_cannon: svg(`<path d="M4 18l6-6"/><path d="M10 12l2-5 5 2-5 2"/><path d="M15 5l1-2M18 8l2-1M17 12l2 1"/>`),
  grand_finale: svg(`<path d="M12 13v8"/><path d="M12 13l-5-2 2-5 3 3 3-3 2 5-5 2z"/><path d="M5 6l1 1M19 6l-1 1M4 11l2 .5M20 11l-2 .5"/>`),

  runeblade_strike: svg(`<path d="M14 2.8l1.6 2.2L7.4 16.2H4.8L14 2.8z"/><path d="M6.2 16h4.4"/><path d="M8 16.4l-1.2 4"/><path d="M9.2 8.2l1.6 1.6M10.4 11l1.6 1.6"/>`),
  death_grip: svg(`<path d="M8 14c0-4 8-4 8 0"/><path d="M9 14v3M12 13v4M15 14v3"/><path d="M12 4v5"/><path d="M9 6l3 3 3-3"/>`),
  blood_boil: svg(`<path d="M12 20c3.5 0 6-2.5 6-6 0-4-6-10-6-10S6 10 6 14c0 3.5 2.5 6 6 6z"/>`),
  bone_armor: svg(`<path d="M8 7c0-2 2-3 4-3s4 1 4 3c2 0 3 2 3 3s-1 3-3 3c0 2-2 3-4 3s-4-1-4-3c-2 0-3-2-3-3s1-3 3-3z"/>`),
  soul_reaper: svg(`<path d="M5 19c4-1 6-6 6-14"/><path d="M11 5c4 2 7 2 8 0"/><circle cx="8" cy="16" r="1.3" fill="currentColor" stroke="none"/>`),
  army_of_the_dead: svg(`<circle cx="8" cy="8" r="2"/><circle cx="16" cy="8" r="2"/><path d="M5 19c.5-3 2-4 3-4s2.5 1 3 4M13 19c.5-3 2-4 3-4s2.5 1 3 4"/>`),
  death_coil: svg(`<path d="M5 14c2-4 4-4 6 0s4 4 6 0"/><path d="M17 10l3 2-3 2"/>`),

  twin_blades: svg(`<path d="M9 3.2L7.2 15.2"/><path d="M15 3.2l1.8 12"/><path d="M5.6 15.2h3.6M14.6 15.2h3.6"/><path d="M7.2 15.6l-.6 3.6M16.6 15.6l.6 3.6"/>`),
  snare_trap: svg(`<circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="3"/><path d="M12 5v2M12 17v2M5 12h2M17 12h2"/>`),
  call_wolf: svg(`<path d="M5 16c1-4 3-6 5-6 1 2 3 2 4 0 2 0 4 2 5 6"/><path d="M8 10L6 5M16 10l2-5"/><path d="M9 16h.5M14 16h.5"/>`),
  healing_herbs: svg(`<path d="M12 20V10"/><path d="M12 14c-4-1-5-5-4-8 3 1 4 4 4 8z"/><path d="M12 12c4-1 6-4 5-7-3 0-5 3-5 7z"/>`),
  venom_blades: svg(`<path d="M7 4l-1 8M17 4l1 8"/><path d="M12 14c2 2 2 4 0 6-2-2-2-4 0-6z"/><path d="M6 12h4M14 12h4"/>`),
  hunters_volley: svg(`<path d="M4 16l12-8M4 12l14-3M4 8l12 2"/><path d="M16 8l2-1M18 9l2 .5M16 10l2 1"/>`),
  alpha_pack: svg(`<path d="M3 17c1-3 2-4 3.5-4 1 1.5 2 1.5 3 0"/><path d="M10 17c1-3.5 3-5.5 5-5.5 1.2 2 3 2 4.2 0 1.6 0 3 1.4 3.8 5"/><path d="M6 11L5 8M16 9l1.2-3"/>`),
};

export function abilitySvg(id) {
  return ICONS[id] || ICONS.katana_slash;
}
