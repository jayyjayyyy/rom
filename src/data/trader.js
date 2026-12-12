// What the trader says when you open the shop. The first line that fits is picked from;
// each entry's `when` gets a small summary of your situation.
const LINES = [
  { when: (s) => s.secretSeen, say: ["You again. Don't try anything this time.", "I've got a long memory, friend. Longer than your blade."] },
  { when: (s) => s.lowHp, say: ["You're bleeding on my floor. Buy a potion before you drop.", "You look half dead. The fire's right there, you know."] },
  { when: (s) => s.ngPlus, say: ["Back again? The deep remembers you. So do I.", "Second time down. Prices went up. Not personal."] },
  { when: (s) => s.embers > 400, say: ["That's a lot of embers. Pieces of a lot of people. Reforge something.", "Your pockets are glowing. Spend those before the deep takes them back."] },
  { when: (s) => s.floor >= 15, say: ["This deep, even I get nervous. And I don't get nervous.", "Few make it this far. Fewer leave."] },
  { when: (s) => s.relics >= 4, say: ["Collecting relics, are we? Careful. Some of them collect you back.", "Nice trinkets. I'd buy them off you if they'd let go of you."] },
  { when: (s) => s.gold < 20, say: ["Empty pockets. Sell me something then.", "Gold's tight? Go hit something and come back."] },
  { when: (s) => s.floor <= 5, say: ["Fresh from the surface? Buy a potion. Trust me.", "First rest stop. Everybody's optimistic at first."] },
  { when: () => true, say: ["Look, don't touch. Unless you're buying.", "Everything's for sale. Almost everything.", "Keep your weapons sheathed in my shop. I mean it."] },
];

export function traderLine(s) {
  const pool = LINES.find((l) => l.when(s)).say;
  return pool[Math.floor(Math.random() * pool.length)];
}

export const POKE_LINES = ["Hey. Watch where you swing that.", "I'm warning you, friend. Once more."];
