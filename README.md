# Catch the Coin

*by ChennyZEN*

A small browser arcade game: move your character, collect coins and dodge the bats. You only have one life, and the better you do, the faster the game gets.

**Play it on Itch.io:** https://chennyzen.itch.io/catch-the-coin 

## Controls
- Arrow keys or A / D: move (mouse / touch also supported)
- P or Esc: pause
- Space or Enter: start or restart
- F or the full screen button (top right): full screen

## Run locally
Open the project folder in VS Code and launch `index.html` with the Live Server extension.

## Balance bot
`npm run balance` lets a robot player play about 880 simulated runs with four skill profiles and writes a report to `balance-reports/` (about 5-10 minutes). `npm run balance:quick` is a shorter version. `node tools/balance/expedition.js` does the same for the Expedition and the boss fight (wins, run and boss length, card choices, same result at 30/60/144 Hz). A report is made before every release and compared with the previous version.

## Code structure (v1.9.4, v2.0.0, v2.1.0, v2.2.0)
The game is split into small plain JavaScript files in `src/` (core, render, audio, game, modes, ui, input), loaded by `index.html` in a fixed order; `game.js` keeps only the game loop and the start-up. Since v2.0.0 the Expedition lives in `src/modes/expedition.js` and the boss in `src/game/boss.js` (rules) and `src/render/boss.js` (drawing). `node tools/trace.js --compare <folder>` plays fixed-seed runs on two copies of the game and tells whether they behave exactly the same (state, drawing and saves, frame by frame).

Since v2.1.0 the rules that can be tested on their own (speed, hits, points, record checks) are pure functions in `src/game/rules.js` and `src/core/validate.js`; `src/modes/expedition-levels.js` holds the Expedition levels and `src/modes/expedition-save.js` the saved run. `node tools/balance/expedition-study.js` compares the Expedition before and after a change on the same seeds, split by player profile and sector.

Since v2.2.0 `src/game/guard.js` holds the rules of the Sentinel, the mini-boss of the Expedition: it reuses the fight loop of `src/game/boss.js` with `boss.kind = "guard"`.

Test switches in the address (`?test`, `?debug`, `?unlockall`, `?pattern=`) work only with an exact name, and an empty value, `1` or `true` (`?pattern=` takes a wave name). Sessions that change the rules or the unlocks keep their saves apart from the real ones.

## Version history 
### v2.2.0
- **Darters**, a new enemy of the Expedition: from sector 2 on, some bats jump to another lane halfway down. A dashed circle and an arrow show where
- **The Sentinel**, a mini-boss at the end of sector 2: dodge its waves and its darters, then chase it while it is exhausted. The card choice after it always has a rare gift
- Eight new cards: 5 boons, 2 rare gifts and 1 pact
- New skin **Void Eclipse**, unlocked at 4000 total coins
- Fairer Expedition: fast bats keep their full warning with Ascension and Pact of Greed, Explorer no longer offers a shield you already have, and Ascension IV really halves the power-ups
- [Patch notes](release-notes/v2.2.0.md)

### v2.1.0
- **Resume an Expedition**: the run saves itself at every card choice and before the King. Close the game and pick it up later
- **Explorer**, a gentler Expedition level for new players, without the King's rewards
- **Ascension I-V**: beat the King to unlock the next level, each with one more curse and a title
- Speed cards now work at top speed too, and pacts give exactly what they promise (+50% points, items 15% more often)
- Same hit, same result: what protects you (shield, Last Breath) no longer depends on the order of the objects
- Imports with a broken record are refused, and a broken record in your save no longer costs you the others
- [Patch notes](release-notes/v2.1.0.md)


### v2.0.1
- Three new languages: **Spanish, German and French** (five in total, chosen automatically from your browser and changeable in Settings)
- The "King" skin is cleaner: the black smoke aura around the character is gone (the boss keeps his)
- Boss music credits: "The Hollow Protocol" (phase 1) and "The Hollow Protocol (Corrupted)" (phase 2)
- [Patch notes](release-notes/v2.0.1.md)

### v2.0.0
- New mode **Expedition** (roguelite): 3 sectors of 3 stages each (25 coins per stage), then the boss. After the first two sectors you pick 1 card out of 3: boons, a rare card, or risk/reward pacts that make you stronger with a curse. A winning run lasts about 5-7 minutes; the Dash is not available here
- The first boss, **the Bat King**: a huge black bat with a crown, fought in a gothic castle under constant lightning. Coins are your weapon (golden coins hit 3). Two phases with their own horror soundtrack; below 25% HP the King corrupts the screen, the coins and the music itself
- Boss fight in Practice (phase 1 or phase 2) with a 5-step mini-tutorial
- Rewards: the "King" skin, 3 Expedition titles, a new achievement and 4 Codex entries
- Accessibility: warnings always have a shape and an icon, and the new "Boss effects" option (or reduced motion / low quality) tones down lightning, flashes and corruption
- [Patch notes](release-notes/v2.0.0.md)

### v1.9.4
- Dash is now an official mechanic, on by default (you can still turn it off in Settings): a quick 110 px sprint, ready again 5 seconds after use, in Classic, Daily and Practice. Keys W, Up arrow or X
- Smaller, less intrusive DASH button on touch screens
- Under the hood: the game code is split into small files (src/), ready for the 2.0 Roguelite mode. The game plays exactly as before
- [Patch notes](release-notes/v1.9.4.md)

### v1.9.3
- Progression: a "Next goals" section in Progress shows your next skin, your next title, achievements and Codex, each with a progress bar; the end-of-run summary shows your closest next goal
- Level titles (cosmetic): Rookie, Collector, Coin hunter, Dodger, Acrobat, Legend, Champion, Coin master. They come from your level, so nothing new is saved
- New skin "Rainbow", unlocked at 3000 total coins: it changes colour every second through the game's palette
- New Social page in Settings with a link to the author's Instagram (@fknclemmy)
- [Patch notes](release-notes/v1.9.3.md)

### v1.9.2
- Experimental Dash (off by default, Settings > Graphics & accessibility): a quick 110 px sprint with a 1.5 s cooldown in Classic, Daily and Practice. Keys W, Up arrow or X; DASH button on touch screens. No invincibility
- Two new zones after the Storm: Fire and Ice (scenery only). The loop now restarts from the Cave after stage 5
- New final skin "Neon", unlocked at 2000 total coins
- START now sits right under the title in the main menu
- [Patch notes](release-notes/v1.9.2.md)

### v1.9.1
- Practice: pick any wave and stage from the menu and repeat it with the same seed, with a quick exit; records, XP, missions, achievements, Codex and Daily are not affected
- Perfect Dodge: a bat that passes within 6 px of your hitbox without touching you gets its own message and sound, in every mode (same points as a near-miss, none in Practice)
- New gameplay track "Neon Overdrive", alternating with the existing one; cleaner main menu with the modes in one column; the title no longer bounces
- [Patch notes](release-notes/v1.9.1.md)

### v1.9.0
- Neon restyle: one look for menus, pause, settings and game over, with a new font (Exo 2) and shared colours and focus states
- Neon glow only on accents (score, banners, countdown, field border) and switched off with low quality or high contrast
- Gameplay unchanged: same difficulty, scores and Daily Challenge as v1.8.3
- [Patch notes](release-notes/v1.9.0.md)

### v1.8.3
- Clearer feedback: coins caught in quick succession add up in a single "+N", and bats are always drawn above effects and text
- Bonus timers blink and play one soft sound in their last 2 seconds, and a short message shows when a bonus ends
- Wave and wind warnings come with a danger icon and take priority over achievement and tip messages; the current stage is always shown at the top
- [Patch notes](release-notes/v1.8.3.md)

### v1.8.2
- Classic and Daily now have a gentler opening, clearer wave warnings and a gradual transition to full difficulty.
- Stairs narrows at Stage 7. Checkerboard starts at Stage 8 and reaches full speed at Stage 14.
- [Fair Play patch notes](release-notes/v1.8.2.md) and [balance report](balance-reports/v1.8.2.md)

### v1.8.1
- Stale-tab save protection, backup preview before restoring progress, and rollback on import errors
- Keyboard fixes for buttons and sliders, automatic pause on focus loss, and safer offline updates
- [Recovery instructions and patch notes](release-notes/v1.8.1.md)

### v1.8.0
- Full screen on PC and phones: full screen button, F key, automatic on the first START on touch devices, and the Windows app opens in full screen
- The playing field fills the screen (same 3:4 field for everyone, sharper graphics); the stage scenery continues around it
- Easier to read for beginners: a ground mark shows where a bat is about to land, and stage and wave titles sit higher and smaller
- Balance tuned with the balance bot: a slower start, slightly smaller bat hitboxes in the first five stages, Snake and Checkerboard waves arrive later, a longer warning for fast bats when the game is fast, and more items late in the run
- Same game at any frame rate: the Daily Challenge now plays the same on 30, 60 and 144 Hz screens

### v1.7.2
- Welcome tour on first launch, plus short tips the first time you meet something new
- Codex: 21 cards (coins, bats, power-ups, mechanics, waves, zones) that unlock as you play
- New icon HUD: power-ups, Fever and combo show a circular timer
- Graphics & Accessibility settings: quality, screen shake, colorblind mode, high contrast, mouse/touch sensitivity, vibration
- Export and import your progress (file or code) to move it between Itch.io, the website and the Windows app
- 2 new achievements (27 in total)

### v1.7.1
- Player level and XP: every finished run earns XP (shown in the menu and on Game Over)
- 3 daily missions (easy, medium, hard) with a day streak
- History of your last 20 games, with averages and a "Copy data" button
- 10 new achievements (25 in total)
- New Progress screen

### v1.7.0
- Near-miss bonus: pass close to a bat without touching it for points (and extra time in Time Attack)
- Fever: build the bar with coins and near-misses for double points and a stronger magnet
- Biome rules: Night limits your vision, Storm brings wind gusts
- Six hand-designed wave patterns with a guaranteed safe path and a coin trail
- New difficulty curve: a gentler start, then rising pressure and breathers after each wave
- Hit-stop and a shattering death for more impact
- 4 new achievements (15 in total) and new stats
- Saves now have a version number and an automatic backup before migrating

### v1.6.1
- Windows version (.exe): a portable app, no installation needed 
**Windows app (.exe, no installation):** download it from the [Releases](https://github.com/ChennyZEN/catch-the-coin-/releases) page or from itch.io.

### v1.6.0
- Installable app (PWA) with offline play, available on the GitHub Pages version
- Smoother controls: the character now accelerates and brakes softly
- Adaptive quality: fewer effects on slow devices
- New animations for the player, coins, golden coin, bats, power-ups and menus
- "Install app" button in Settings
**Install it as an app (works offline):** https://chennyzen.github.io/catch-the-coin-/

### v1.5.0
- Unlockable character skins with a new Customize screen (Green at 500 total coins, Pink at 1000)
- New "Wardrobe" achievement (11 achievements in total)
- Skins unlocked are shown in Stats and announced in-game
- Main menu: the artwork is back to a single spinning coin

### v1.4.1 
- Cleaner main menu: on-screen controls and credits moved to How to Play and Settings
- New menu artwork showing coins, bats and power-ups
- Removed the byline from the menu title

### v1.4.0
- Game modes: Classic, Daily Challenge, Time Attack and Zen
- Statistics and 10 achievements, saved in your browser
- New How to Play, Stats and Settings screens
- English and Italian interface

### v1.3.0
- Power-ups: shield, coin magnet and slow-mo
- Rare golden coin (worth 5) and a combo multiplier up to x5
- New bats: zig-zag and fast (with a warning mark)
- Stages every 25 coins with themed backgrounds (cave, night, storm) and warning waves that always leave a safe lane
- Game music speeds up slightly with each stage

### v1.2.0
- Game feel: particles, "+1" popups, screen shake and flash on death
- Fairer collisions (smaller hitboxes) and a "safe lane" rule for bat spawns
- Audio: separate music/SFX volumes, M to mute, saved settings, new-record jingle, rising pitch for coin streaks
- 3-2-1 countdown, F for fullscreen, light sprite animations
- Favicon and meta tags

### v1.1.0
- Rebalanced difficulty: faster player and falling objects, more bats
- Interface translated to English
- Updated main menu and cover

### v1.0.0
- First public release

## Roadmap
- New enemies, a mini-boss and more cards
- Daily Expedition and shareable run codes
- Controller support and a second boss

## Feedback
Suggestions and bug reports are welcome on the Itch.io page or through GitHub issues.

## Credits
- Graphics: Kenney.nl (CC0)
- Menu music: "Crystal Cave (song18)" - The Cynic Project / pixelsphere.org (CC0)
- Gameplay music: "Enchanted Tiki 86" - cynicmusic.com (CC0)
- Gameplay music 2: "Neon Overdrive" - ChennyZEN, made with Google Lyria 4 (AI-generated)
- Boss music: "The Hollow Protocol" / "The Hollow Protocol (Corrupted)" - ChennyZEN, made with Google Lyria 4 (AI-generated)
- Font: "Exo 2" - The Exo 2 Project Authors (SIL Open Font License 1.1)

## License
The source code is released under the MIT License (see `LICENSE`). Graphics and music are third-party assets; full attributions are in `CREDITS.txt`.
