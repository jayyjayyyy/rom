# Ashen Depths

A 3D dungeon crawler for Android and iPhone. Pick a class, fight down through randomly built floors, level up, spend skill points, and rest at the bonfire every 5th floor.

It runs three ways from the same code:

- **Android app:** a standalone APK. Everything is built in, so it plays offline. Every push to `main` builds a fresh APK automatically.
- **iPhone / iPad app:** the same game as a native iOS app, built on a GitHub-hosted Mac on every push to `main`. Download the `.ipa` from Releases to sideload, or get it through TestFlight once your Apple account is hooked up.
- **Web version:** plays in any browser on phone or computer, and can be installed to the home screen (it works offline after the first visit).

Built with Three.js (3D), Vite (bundling) and Capacitor (Android and iOS apps).

## Get the Android app

1. On your phone, open **github.com/jayyjayyyy/rom/releases** (or the repo's new name if you renamed it) and open **Latest Android build**.
2. Tap **AshenDepths.apk** to download it, then open the download.
3. If Android asks, allow your browser to **install unknown apps**, then tap **Install**.

New builds install over the old one and keep your save. The build takes about 5 minutes after each push; you can watch it under the repo's **Actions** tab.

## Get the iPhone app

Every push to `main` builds the iPhone app on one of GitHub's Macs (no Mac needed) and posts it on the same Releases page as the Android APK. There are two ways onto an iPhone:

**Option A: download and sideload (free)**

1. Open **github.com/jayyjayyyy/rom/releases**, open **Latest iOS build** and download **AshenDepths.ipa** (on a computer).
2. Install it with **AltStore** (altstore.io) or **Sideloadly** (sideloadly.io): plug in your iPhone, drop in the `.ipa`, sign in with your Apple ID.
3. On the iPhone, trust it under **Settings → General → VPN & Device Management**, and turn on **Developer Mode** if iOS asks (Settings → Privacy & Security).

Apple doesn't let iPhones install a downloaded app directly the way Android does, so a sideloading tool has to sign it with your Apple ID. With a free Apple ID the install lasts 7 days, then you re-install (AltStore can refresh it automatically); saves are kept as long as you install over the old one.

**Option B: TestFlight (paid Apple Developer account)**

Installs from Apple's TestFlight app, updates automatically after each push, and lasts 90 days per build. Until the setup below is done, the TestFlight step is skipped.

**One-time setup for TestFlight**

1. **Join the Apple Developer Program** at developer.apple.com/programs (paid yearly). Then note your **Team ID** under **Account → Membership details**.
2. **Create the app record.** In appstoreconnect.apple.com go to **Apps → + → New App**: platform iOS, name **Ashen Depths**, bundle ID **com.jayyjayyyy.ashendepths** (if it isn't in the list, add it under developer.apple.com → **Identifiers → +** first), any SKU such as `ashendepths`.
3. **Make an API key.** In App Store Connect open **Users and Access → Integrations → App Store Connect API**, create a key with the **Admin** role (it needs that to create the signing certificate), and download the `.p8` file. You can only download it once. Note the **Key ID** and the **Issuer ID** shown above the list.
4. **Add four secrets** in the GitHub repo under **Settings → Secrets and variables → Actions → New repository secret**:
   - `APPLE_TEAM_ID`: your Team ID
   - `APP_STORE_CONNECT_KEY_ID`: the Key ID
   - `APP_STORE_CONNECT_ISSUER_ID`: the Issuer ID
   - `APP_STORE_CONNECT_KEY`: open the `.p8` file in a text editor and paste all of it, including the `BEGIN`/`END` lines
5. Under **Actions**, open **iOS** and press **Run workflow** (or just push to `main`).

**Installing on your iPhone**

After a build uploads, Apple takes about 10–30 minutes to process it. Then in App Store Connect open the app → **TestFlight**, add yourself under **Internal Testing**, and install Apple's **TestFlight** app on your iPhone. Ashen Depths shows up there; tap **Install**. Every later push to `main` arrives as an update in TestFlight, and saves carry over. TestFlight builds expire after 90 days, so a fresh push now and then keeps it playable.

To put it on the App Store later, pick a TestFlight build in App Store Connect, fill in the store listing (screenshots, description, privacy) and submit it for review.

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
- **Unlockable heroes:** Death Knight, Jester and Ranger start locked and open up through feats, kept even if you start a new game. Death Knight: die in a boss fight 10 times. Jester: defeat a golden enemy. Ranger: beat a floor boss without taking a hit in the fight.
- **Leveling:** kill enemies for XP. Every level gives **1 skill point**.
- **Skill trees:** each class has 3 branches with 5 skills each. Every skill raises one stat (health, MP, crit chance, defense or speed). Each branch also unlocks a **new attack** you can swap into any of your 3 ability slots, and can empower one of your starting abilities.
- **Enemies:** skeletons, goblins, blast imps (they explode, so kill them before they reach you), cave spiders (floor 3+) and liches (ranged; they raise skeletons). Enemies get stronger every floor. From deeper floors:
  - **Husk Archer** (floor 2+): keeps its distance and fires one fast arrow down a yellow aim line. Step out of the line.
  - **Chained Ogre** (floor 3+): slow and tough, with a big wind-up ground slam.
  - **Shadow Stalker** (floor 4+): nearly invisible until it's close or hurt, then lunges at you along a purple line.
- **Every floor:** a mini-boss in a random room, plus a boss in a random dead-end room. Walk into the boss room and the doors **lock** until the boss dies. Then the **teleporter** in the boss room takes you to the next floor.
- **Bosses** (in this order, then they loop, stronger each time). Red shapes on the ground are incoming attacks, so get out of them. Below half health, bosses enrage.
  - **The Iron Warden:** ground slams and charges. If you keep your distance, every 30 seconds it throws a chain and drags you in for a slam. Dodge (roll, blink or dash) as the chain fires to slip it. At half health its chains snap: no more pulls, but it leaps onto where you stand (watch for the red circle) and lands with a big blast.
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
- **Embers ✹:** dropped by enemies (a few from regular enemies, more from mini-bosses, bosses and golden enemies). Spend them at the trader's **Reforge** tab: each reforge adds 8% to a weapon, armor or accessory's stats, up to +10, and costs more each level (rarer and deeper gear costs more too). A reforge can fail: 5% going to +1, 4% more each level after (41% for the last step to +10). A failed try leaves the item as it was and gives back 30% of the embers. At **+5 or higher**, gear can be reforged up a rarity tier (common → rare → epic → legendary): it keeps its gains, scaled up to the new rarity, picks up one extra stat, and its reforge level starts again at +0 so it can climb again. Ascending costs more embers and has the same fail chance and 30% refund. Mythics and boss-soul weapons can't ascend. If you die, the embers you picked up since your last rest stay near the start of the floor you died on. Get back there to collect them; die again first and they're gone.
- **Kindling the bonfire:** at a bonfire you can also burn embers for one blessing that lasts until the next bonfire: **Blaze** (+20% attack), **Hearthfire** (+25% max health), **Keen Flame** (+12% crit) or **Warding Fire** (+30% defense). It costs more the deeper you are, and picking another replaces it.
- **Floor curses:** every regular floor after the first has one: **Pitch Dark** (your light barely reaches), **Bloodless** (no natural healing, potions heal half), **Volatile Dead** (enemies burst a moment after dying), **Frenzied** (faster enemies), **Brittle** (everyone takes 25% more damage) or **Ember Tide** (double embers, tougher enemies). Each pays extra embers. The curse shows under your health bars.
- **The ash meter:** a thin bar under your health fills while you explore a floor (it pauses once you're in the boss room). When it's full an **Ash Hunter** comes for you: tough, fast, and it never stops chasing, not even if you go invisible. Another follows every 75 seconds. Killing one pays a big pile of embers.
- **Boss souls:** every floor boss drops its soul. At the trader's **Souls** tab, a soul plus embers forges that boss's own legendary weapon (a type your class can use) with a special effect, e.g. the **Wardenchain** drags enemies to you, **Cindermaw** crits explode, **Malgrave's** heals you as you hit, **Hollowstone** sends out a shockwave every 6th hit.
- **The Ashmonger:** walk past a bonfire without resting and a shady trader waits somewhere on the next floor (purple on the map). Rarer gear than the old trader, at a steep price, and a pile of embers for gold. Skipping the rest means no heal and no save, so it's a gamble.
- **Bosses get harder with depth:** on top of normal enemy scaling, every floor boss has about 3% more health and 1.5% more damage per floor, attacks a little faster, and gets enraged sooner (at 50% health on floor 1, up to 65% deep down).
- **Mythic weapons:** a rare drop from floor bosses (about 2.5% on floor 1, rising to 9% by floor 30), golden enemies (3.75%) and Ash Hunters (6%). The quarter cut from those chances drops an epic instead, so a bonus item is just as common. Any class can use a mythic. Each has three huge boosts (attack is always one) and two painful drawbacks, and all of it rerolls every time you go down a floor. They can't be reforged, but the trader buys them for embers instead of gold.
- **Daily Dungeon:** on the title screen. Everyone gets the same layouts, enemies, bosses, curses and traps for the day (loot drops are still random). Score is mostly how deep you get, plus bosses and kills; your best each day is kept on the device. Daily runs never touch your saved game.
- **Difficulty:** Normal, Hard or Nightmare, picked on the hero screen. Hard and Nightmare bring tougher, faster enemies, weaker healing and fewer potions, and pay more XP and gold.
- **Ascension:** reach floor 25 to unlock Ascension 1, then the next level each time. Each level adds a rule (regenerating enemies, tougher bosses, pricier trader, weaker healing…) on top of the ones before it.
- **Cracked walls:** about half of floors hide a small room behind a wall with glowing cracks. Hit it three times to get in.
- **Shrines:** some floors have one. Pacts (e.g. less health for more damage) last until your next rest; offerings are one-time trades (blood for a skill point, gold for an item, a potion for embers, or two elite enemies that each drop an epic).
- **Trials:** from floor 2, light the purple brazier in a trial room: the doors lock and three waves attack. Survive for an epic or legendary item.
- **Elite enemies:** Vampiric (heals when it hits you), Shielded (a shield soaks damage, breaking it stuns), Explosive (blows up when it dies) or Swift. More common deeper down, and they drop 3x embers.
- **Relics:** after every floor boss, pick 1 of 3 run-long relics, e.g. Phoenix Ash (survive one killing blow per floor), Storm Sigil (every 8th basic attack fires lightning) or Glass Crown (+30% damage dealt and +20% taken).
- **Boss arenas and armor:** boss rooms fight back (falling rubble, spike rows, a closing ring of burning ash), and armored bosses shatter at enrage: weaker defense, much faster.
- **More bosses:** after the Hollow Colossus come the Ashen Hierophant, Gorvash the Brood Tyrant and the Ember King. And don't hit the trader three times.
- **Gear sets:** Ashen Knight, Ember Seer, Shadowstep and Gravewarden pieces give bonuses for 2 and 3 worn.
- **Codex:** every enemy you've killed (lore, then stats and a tip), the **Journal** of 12 lore notes found on floors, and **Achievements**. All kept across runs.
- **Jester and Ranger masteries:** the Jester's tier-5 masteries add Ace of Blades, Mirror Image and Encore to the deck; the Ranger's unlock Spike Trap and Smoke Bomb.
- **Music and vibration:** an ambient score with a boss-fight drum, and phone vibration on big hits (both can be turned off in the Character tab).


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

## Build the iOS app yourself

Only needed if you have a Mac and want to run it from Xcode (GitHub already builds it for you). Needs Xcode 16 or newer.

```bash
npm install
npm run ios
```

That builds the game, copies it into `ios/` and opens Xcode. Pick your team under **Signing & Capabilities**, plug in your iPhone (or pick a simulator) and press **Run**. The app runs full screen in landscape.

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

Models are scaled to the right height automatically. Animation clips are picked by name:

- **idle**: standing still (without one, the first frame of the walk is held)
- **run** / **walk**: moving
- **attack**: basic hits (also matches slash, cast, shoot, bite, pounce, breath and similar)
- a clip named after an ability or boss attack (for example `whirlwind_cut`, `slam`, `charge`, `pull`) plays for that move; anything without its own clip uses the attack clip

Attack clips are sped up or slowed down so the blow lands exactly when the hit happens in the game (or when a boss's red warning ends), and they play in place. Attacking while running plays the attack on the upper body and keeps the legs running.

### Adding attack animations from Meshy

Animate your rigged character in Meshy (Animation library or Text to Motion), download the GLB, then copy the clips into the game's model with:

```bash
node tools/merge-clips.mjs --base public/models/player_knight.glb --out public/models/player_knight.glb \
  --keep Walking,Running --add "knight_anim.glb#0=Attack" --add "knight_slam.glb#0=ground_slam" --retarget
```

`#0` is the first clip in the file (or use its name). `--retarget` is for clips made on a different Meshy rig of the same character: it copies the bone rotations and keeps this model's mesh, textures and file size. `tools/meshy-motions.json` has a custom motion prompt for every ability and boss move of the characters that don't have attack clips yet. Check the result in `/gallery.html?attack` (add `&walk` to see attacks on the move, `&hit=1` for a slow wind-up).

## Where things are

```
src/data/abilities.js     every attack: damage, cooldown, MP, effects
src/data/classes.js       classes, base stats, skill tree branches
src/data/enemies.js       mobs, mini-bosses, bosses, per-floor scaling
src/data/items.js         gear, rarities, trader stock, potion prices
src/world/dungeon.js      floor layout: rooms, corridors, boss room, rest floors
src/game/game.js          combat, enemy AI, boss patterns, loot, floors
src/game/progression.js   XP, levels, stats, skill points, equipping
src/game/runmods.js       floor curses, bonfire kindling, ash meter, boss souls, Ashmonger, daily dungeon
src/game/models.js        stand-in models + GLB loading
src/game/world.js         3D level, collision, pathfinding, gates, teleporter, bonfire
src/ui/hud.js             on-screen controls, bars, minimap
src/ui/menus.js           title, class select, skills, gear, trader, death screens
```

Balance numbers (damage, health, prices, drop chances) live in `src/data/`.

## Signing

APKs are signed with a shared test key (`android/app/ashen-debug.keystore`), so every build installs over the last one. That's fine for playing and sharing the APK, but before uploading to Google Play, create your own private release key in Android Studio (**Build → Generate Signed App Bundle**) and keep it out of the repo.
