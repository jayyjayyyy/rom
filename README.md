# Ashen Depths

A 3D dungeon crawler for Android. Pick a class, fight down through randomly built floors, level up, spend skill points, and rest at the bonfire every 5th floor.

It runs two ways from the same code:

- **Android app:** a standalone APK. Everything is built in, so it plays offline. Every push to `main` builds a fresh APK automatically.
- **Web version:** plays in any browser on phone or computer, and can be installed to the home screen (it works offline after the first visit).

Built with Three.js (3D), Vite (bundling) and Capacitor (Android app).

## Get the Android app

1. On your phone, open **github.com/jayyjayyyy/rom/releases** (or the repo's new name if you renamed it) and open **Latest Android build**.
2. Tap **AshenDepths.apk** to download it, then open the download.
3. If Android asks, allow your browser to **install unknown apps**, then tap **Install**.

New builds install over the old one and keep your save. The build takes about 5 minutes after each push; you can watch it under the repo's **Actions** tab.

## Play the web version

One-time setup: on GitHub, open the repo's **Settings → Pages**, and under **Source** pick **GitHub Actions**. After the next push (or re-running the "Web version" workflow under **Actions**), the game is live at **https://jayyjayyyy.github.io/rom/** (the last part follows the repo name).

On a phone, open it and choose **Add to Home screen** (Chrome menu ⋮, or Share in Safari). It then opens full screen like an app. Saves live in that browser, separate from the Android app.

## How the game works

- **Classes:** Samurai, Mage, Heavy Knight, Death Knight, Archer, Jester, Ranger. Each has a basic attack plus 3 abilities.
- **Class passives:**
  - **Death Knight, Raise the Fallen:** enemies you kill leave a soul for 5 seconds. Walk over it to raise a ghoul for 20 seconds (2 at once, 3 after learning Army of the Dead).
  - **Jester, Chaos Deck:** draws a card every 6 seconds (up to 3). Tap the card button (or R) to play the oldest one: **Swap** (trade places with an enemy and stun it), **Wild Card** (usually a 6-second buff, sometimes a curse), **Joker** (nearby enemies fight each other) or **Fool's Luck** (for 20 seconds a killing blow leaves you at 25% health).
  - **Ranger, Hunter's Mark:** wolf bites and trap hits mark enemies; marked enemies take 20% more damage for 4 seconds.
  - **Archer, Steady Aim & Weak Points:** stand still for a moment and the next arrow is a heavy piercing shot. Bosses and mini-bosses show a glowing weak point for 3 seconds every 9; arrows that land then always crit for extra damage.
- **Mastery extras:** the Ranger's Trapper and Wayfinder masteries also unlock **Spike Trap** and **Smoke Bomb**. Each Jester mastery adds a card to the deck: **Ace of Blades**, **Mirror Image** (a decoy) and **Encore** (draw 2).
- **Unlockable heroes:** Death Knight, Jester and Ranger start locked and open up through feats, kept even if you start a new game. Death Knight: die in a boss fight 10 times. Jester: defeat a golden enemy. Ranger: beat a floor boss without taking a hit in the fight.
- **Leveling:** kill enemies for XP. Every level gives **1 skill point**.
- **Skill trees:** each class has 3 branches with 5 skills each. Every skill raises one stat (health, MP, crit chance, defense or speed). Each branch also unlocks a **new attack** you can swap into any of your 3 ability slots, and can empower one of your starting abilities.
- **Enemies:** skeletons, goblins, blast imps (they explode, so kill them before they reach you), cave spiders (floor 3+) and liches (ranged; they raise skeletons). Enemies get stronger every floor. From deeper floors:
  - **Husk Archer** (floor 2+): keeps its distance and fires one fast arrow down a yellow aim line. Step out of the line.
  - **Chained Ogre** (floor 3+): slow and tough, with a big wind-up ground slam.
  - **Shadow Stalker** (floor 4+): nearly invisible until it's close or hurt, then lunges at you along a purple line.
- **Every floor:** a mini-boss in a random room, plus a boss in a random dead-end room. Walk into the boss room and the doors **lock** until the boss dies. Then the **teleporter** in the boss room takes you to the next floor.
- **Bosses** (in this order, then they loop, stronger each time). Red shapes on the ground are incoming attacks, so get out of them. Below half health, bosses enrage.
  - **The Iron Warden:** ground slams and charges; the ceiling drops rubble during the fight, and below half health its armor shatters. If you keep your distance, every 30 seconds it throws a chain and drags you in for a slam. Dodge (roll, blink or dash) as the chain fires to slip it.
  - **Grukk the Goblin King:** charges and calls goblins
  - **Lich Lord Morvane:** rings of bolts, a magic nova, raises skeletons
  - **Ugrath the Gaoler:** throws a chain hook; if it catches you, you're dragged in and slammed. Calls a Chained Ogre.
  - **Cindermaw the Ashen Drake:** fire breath cone and meteor showers
  - **Vexira, Queen of Webs:** webs that slow you, spiderlings
  - **The Plague Mother:** poison pools that keep hurting while you stand in them, toxic spit, blast imps
  - **Sir Malgrave the Fallen:** teleports behind you, spinning blade storm
  - **Kael the Frost Revenant:** frost lines shooting out in every direction, a freezing nova that slows you, teleports behind you
  - **The Hollow Colossus:** huge slams, falling rocks, shockwave
- **Summon gear:** rare and better **armor and accessories** can roll a **Summons** trait (shown in teal on the item). While it's equipped, that companion fights beside you; if it dies it comes back after 12 seconds, and unequipping the item sends it away. Wear a summon armor and a summon accessory to have two. Epic and legendary items make stronger companions.
  - **Bone Hound:** fast melee biter
  - **Ember Wisp:** floats behind you and shoots fire
  - **Stone Sentinel:** very tough; nearby enemies attack it instead of you
  - **Grave Moth:** weak bites, but heals you a little every few seconds
- **Golden enemies:** 35% chance per floor. Killing one gives either an **epic or legendary** item, or **1–2 skill points**.
- **Every 5th floor:** a rest area with a **trader** (equipment, armor, accessories, health and MP potions; you can also sell gear) and a **bonfire**. Resting at the bonfire restores you and **saves**. If you quit or die, Continue brings you back to the last bonfire you rested at.
- **Elite enemies:** some regular enemies spawn glowing with a trait: **Vampiric** (heals when it hits you), **Shielded** (a shield soaks damage until it breaks), **Explosive** (blows up when it dies) or **Swift**. More health, more loot, 3x embers.
- **Ash Corruption ☁:** every floor you go down without resting raises your ash level. Every 2 levels adds a floor modifier (Thick Ash, Ember Rot, Restless Dead, Hardened, Volatile), each worth +25% embers. Resting at a bonfire clears it.
- **Shrines:** one-time deals in some rooms. Blood (health for a skill point), Greed (half your gold for a rare+ item), Ember (a potion for embers) and Wrath (fight 2 elites for epic items).
- **Chests:** 1-2 per floor with gold, embers and sometimes gear or a potion. Some are **Mimics**.
- **Relics:** after every floor boss, choose 1 of 3 relics (11 in all), like Glass Crown, Phoenix Ash or Storm Sigil. See yours in the Character tab.
- **Gear sets:** epic and legendary gear can belong to a set (Warden's Iron, Ashen Pyre, Gravebound, Windwalker). Wear 2 or 3 pieces for bonuses.
- **Boss arenas:** most boss rooms have a hazard: falling rubble, spike rows across the room, or burning ash that closes in from the walls. The Warden, Colossus, Brood Tyrant and Ember King shatter their armor at half health.
- **The trader** talks, and remembers. Hit him three times and find out what he really is.
- **Lore notes:** scrolls on some floors tell what happened to the kingdom. Read them again in the Journal (Character tab).
- **The end, and New Game+:** the Ember King guards floor 16. Beat him to start New Game+ with your level, gear, skills and relics against much stronger enemies, or keep descending.
- **Daily Dungeon:** one map and one hero for everyone each day, with a score and your best for the day. It never touches your saved run.
- **Achievements:** 18 to earn, listed on the title screen.
- **Sound:** sound effects and music are made in code (no files), with vibration on Android. Toggle each in the Character tab.
- **Embers ✹:** dropped by enemies (a few from regular enemies, more from mini-bosses, bosses and golden enemies). Spend them at the trader's **Reforge** tab: each reforge adds 8% to a weapon, armor or accessory's stats, up to +10, and costs more each level (rarer and deeper gear costs more too). If you die, the embers you picked up since your last rest stay near the start of the floor you died on. Get back there to collect them; die again first and they're gone.

### Controls

| Phone | Keyboard |
| --- | --- |
| Left side of the screen: move (the joystick appears where you touch) | WASD / arrow keys |
| ⚔ big button: attack (hold to keep attacking; it auto-aims at the nearest enemy) | Space or J |
| 3 round buttons around it: abilities | 1, 2, 3 |
| ❤ / ◆: health / MP potion | Q / E |
| Card button (Jester only): play a card | R |
| Button at the bottom centre: talk, rest, descend | F |
| ☰: skills, gear, character | Tab / Esc |
| Map (top-left): tap to enlarge the whole floor | N |

### Graphics

Menu (☰) → **Character** → **Graphics**: **High** adds a glow effect to fire, magic and eyes; **Low** turns it off and renders at lower resolution, for smoother play on older phones.

## Run it on your computer

Needs Node.js 20 or newer.

```bash
npm install
npm run dev
```

Open the address it prints (also works from your phone's browser on the same Wi-Fi).

`npm test` checks floor generation (every room reachable, boss room sealed by its gates) and the leveling/skill rules.

## Build the Android app yourself

Only needed if you want to build it on your own computer (GitHub already does this for you). Needs Android Studio.

```bash
npm install
npm run android
```

That builds the game, copies it into `android/` and opens Android Studio. Press **Run** with your phone plugged in (USB debugging on) or an emulator. The app runs full screen in landscape.

For a file you can install or upload: **Build → Generate Signed App Bundle / APK** in Android Studio.

## Adding your Meshy models

Every character and enemy uses a built-in stand-in shape until you give it a real model.

1. Export the model from Meshy as **GLB** (rigged, with animations if you have them).
2. Put the file in `public/models/`.
3. List it in `public/models/manifest.json`:

```json
{
  "models": {
    "player_knight": "heavy_knight.glb",
    "boss_warden": "iron_warden.glb"
  }
}
```

Model keys: `player_samurai`, `player_mage`, `player_knight`, `player_deathknight`, `player_archer`, `player_jester`, `player_ranger`, `skeleton`, `goblin`, `imp`, `spider`, `lich`, `wolf`, `ghoul`, `trader`, `miniboss_brute`, `miniboss_warchief`, `miniboss_matriarch`, `boss_warden`, `boss_goblinking`, `boss_lichlord`, `boss_drake`, `boss_spiderqueen`, `boss_fallen`, `boss_colossus`.

To see every model side by side, run `npm run dev` and open `/gallery.html` (add `?walk` to watch the walk cycle, or `?only=player_knight,boss_drake` to pick a few).

Models are scaled to the right height automatically. Animation clips with **idle**, **run**/**walk** and **attack** in their names are played at the right times.

## Where things are

```
src/data/abilities.js     every attack: damage, cooldown, MP, effects
src/data/classes.js       classes, base stats, skill tree branches
src/data/enemies.js       mobs, mini-bosses, bosses, per-floor scaling
src/data/items.js         gear, rarities, trader stock, potion prices
src/world/dungeon.js      floor layout: rooms, corridors, boss room, rest floors
src/game/game.js          combat, enemy AI, boss patterns, loot, floors
src/game/progression.js   XP, levels, stats, skill points, equipping
src/game/models.js        stand-in models + GLB loading
src/game/world.js         3D level, collision, pathfinding, gates, teleporter, bonfire
src/ui/hud.js             on-screen controls, bars, minimap
src/ui/menus.js           title, class select, skills, gear, trader, death screens
```

Balance numbers (damage, health, prices, drop chances) live in `src/data/`.

## Signing

APKs are signed with a shared test key (`android/app/ashen-debug.keystore`), so every build installs over the last one. That's fine for playing and sharing the APK, but before uploading to Google Play, create your own private release key in Android Studio (**Build → Generate Signed App Bundle**) and keep it out of the repo.
