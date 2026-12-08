# Ashen Depth – HD attack sounds: sources, coverage and how to hook them in

## Coverage (2 per type, 28 files)
| Type | Files | Sources | Quality notes |
|---|---|---|---|
| sword_slash | sword_slash_1, sword_slash_2 | Still North Media katana; Sonniss sword slice | 1 is a real katana swing (192 kHz source); 2 is a designed, layered slash |
| heavy_chop | heavy_chop_1, heavy_chop_2 | Still North Media axe; Sonniss heavy swing + thud | both are swings; 2 ends in a thud |
| fist_smash | fist_smash_1, fist_smash_2 | BigSoundBank punches; Kenney punch | 2 is low and heavy |
| bow_shot | bow_shot_1, bow_shot_2 | Still North Media longbow; crossbow | real bow releases, short (about 0.25 s) |
| spell_cast | spell_cast_1, spell_cast_2 | Sonniss magic light spell; Kronbits retro charge magic | 1 is bright and shimmering |
| fire_breath | fire_breath_1, fire_breath_2 | Sonniss fire whoosh; Kenney thruster fire | 2 is a steady jet roar, faded at the end |
| bite | bite_1, bite_2 | OGA 80 CC0 creature SFX (eat_01/02) | stylised creature chomps |
| claw | claw_1, claw_2 | Still North Media dagger swing; Kenney knife slice | quick, sharp swishes |
| stab | stab_1, stab_2 | BigSoundBank sword that cuts; Still North Media spear swing | |
| wing_buffet | wing_buffet_1, wing_buffet_2 | BigSoundBank flight bird 2 / pigeon | real bird wingbeats (several flaps) |
| magic_nova | magic_nova_1, magic_nova_2 | Sonniss freeze whoosh + shatter; lentikula lightning spell impact | big burst sounds |
| shield_bash | shield_bash_1, shield_bash_2 | Sonniss metal swing hit; StarNinjas sword clash | 2 is a metallic clang |
| hit_impact | hit_impact_1, hit_impact_2 | Sonniss gore smash; Kenney soft heavy impact | for when a hit lands |
| whoosh | whoosh_1, whoosh_2 | BigSoundBank whoosh 3; artisticdude swish-7 | 2 is very short (0.18 s) |

There are no empty types. Weak spots to listen for:
- bite: stylised creature "eat" sounds, not a realistic jaw snap.
- wing_buffet: bird-sized wings. For the dragon or gravemoth, pitch them down in code (`playbackRate` about 0.6–0.7).
- bow_shot: very short. That's normal for a bow release.
- claw_1 and wing_buffet_2 measure quieter (about -27/-28 LUFS active) because their peaks hit the -1 dBFS cap. Boost them in the LEVEL table if needed.

## Processing
`build_sfx.py` does the work. For each sound it cuts the chosen take out of the source, auto-trims
the silence around the loud part (10 ms frames, threshold relative to the peak), converts to
48 kHz mono, matches loudness (target -18 LUFS, peaks capped at -1 dBFS), adds 4 ms fade-in and
40 ms fade-out, and encodes Ogg Vorbis q5. Output: `sfx/<type>_<n>.ogg`.

## Does the game already have audio?
Yes. `src/game/sfx.js` is a full **procedural Web Audio** engine (`export class Sfx`, singleton `sfx`).
Its own header says: "Every sound is synthesized on the fly with the Web Audio API, so there are no
audio files to download." It has no file loading or `decodeAudioData` today. Features:
- `sfx.play(name, pos, {vol, pitch, gap})`, where `pos` makes a sound positional (distance, pan, reverb)
- a recipes table `R` with one synth recipe per sound name (e.g. `swing`, `slash`, `bow`, `fire_breath`, `shield_bash`, `nova`, `hit`)
- `LEVEL` loudness trims per sound, and `GAP` / `MAX_VOICES` to stop sounds stacking
- `ABILITY_SFX` (ability id → sound), `DEFAULT_SFX` (effect type → sound), `IMPACT_SFX` (on landing)
- `sfx.mob(type, what, pos, fallback)` for monster voices such as `goblin_attack` or `skeleton_attack`

## Where attack sounds would hook in
- **Player attacks and abilities:** `src/game/game.js` around lines 685–713. `p.avatar.attack(basic ? "attack" : "skill", …, id)` starts the animation, and `castSound` plays `ABILITY_SFX[id] || DEFAULT_SFX[type]`.
- **Enemy melee:** `game.js` lines ~1450–1564: `e.avatar.attack("attack", 0.35); sfx.mob(e.type, "attack", e.pos, "swing")`.
- **Boss attacks:** `bossSound(name, e)` → `sfx.play(name, e.pos, …)`, e.g. `boss_swing`, `swing_heavy`, `slam`, `fire_breath`, `nova` (game.js ~1617–1855).
- **Hits landing:** `game.js` ~1069: `sfx.play(crit ? "crit" : "hit", e.pos, …)`.
- **Animation side:** `Avatar.attack()` in `src/game/models.js` (~line 1256). It picks the attack clip (or `Attack_Alt` at random) and times the strike to `hitIn`. It plays no sound itself, so sounds should be triggered from the game.js call sites above, not from models.js.

Suggested integration (not done, nothing committed):
1. Put the files in `public/sfx/`. Vite serves `public/` as the site root, and the Android APK bundles it.
2. In `sfx.js`, add a small sample loader: `fetch(url)` → `ctx.decodeAudioData` → cache in `this.samples[name]`, loaded lazily on first play or preloaded on unlock.
3. In `play()`, if `this.samples[name]` exists, play it with an `AudioBufferSourceNode` (with `playbackRate = pitch`) through the same dry/positional/reverb routing. Otherwise fall back to the synth recipe `R[name]`. That keeps the game working if a file fails to load.
4. Map characters to types by their held weapon (`public/models/manifest.json` → `held`):
   - katana / blades / swords (samurai, ranger blades, death knight runeblade, fallen, revenant, skeleton sword) → sword_slash
   - warden warhammer, brute hammer, warchief axe, ogre weapon, goblin club/cleaver → heavy_chop
   - archer / longbow → bow_shot
   - mage / lich / plague staffs → spell_cast
   - skeleton shield / sentinel tower shield → shield_bash
   - wolf, bonehound, cerberus → bite
   - spider, spider queen → claw or bite
   - dragon, drake → fire_breath
   - gravemoth → wing_buffet
   - gaoler hook, jester daggers → stab
