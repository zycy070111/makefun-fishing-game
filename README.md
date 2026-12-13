# makefun-fishing-game

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/zycy070111/makefun-fishing-game/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/zycy070111/makefun-fishing-game/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Duskline** — an original fishing game that plays offline in a desktop browser from static files, with keyboard and mouse. One day at a time on Lanternwater: aim a cast across the lake, hold to charge and release in the golden zone, wait out the teasing nibbles, and strike the instant the bobber plunges. Then the fight: hold to reel while the fish surges and leaps, ease off when the tension meter runs red or the line snaps, and don't give it slack enough to shake free. Twelve original species — Pale Minnow to the crowned Dusk King — feed by cast depth and hour of day, so dawn belongs to the Comet Carp and last light to the Lantern Catfish; weather (clear, breeze, drizzle, mist) and three baits bend the odds, golden fish are a five-times rumour, and sometimes it's just a soggy boot. Every catch is counted on the card, in the creel and in the day's log; Mabel's tackle counter buys the creel and sells bait, better rods and a storm lantern that stretches the day to 21:00. Each day runs 06:00 to 20:00 under a turning sky, with a coin goal and a grade at last light — then tomorrow's goal is bigger. Seeded days (`?seed=`), original canvas art and WebAudio sound (lapping water, morning birds, rarity jingles), no external assets and no network requests.

## How a day works

- **Cast** — mouse position (or ←/→) aims the landing ring; holding Click/Space charges an oscillating power meter, and releasing in the golden zone lands the bobber true. Far, deep water holds bigger and rarer fish.
- **Bite** — fish shadows circle the bobber, nibbles dip it teasingly (…), then it plunges (!). Strike inside the window: too early scares the fish, too late loses the bait.
- **Fight** — hold to reel the catch meter up; surges spike the tension meter, and red tension snaps the line while slack lets the fish escape. Strong fish leap clear of the water, and every fish tires if you play it patiently.
- **Log & shop** — `B` opens Mabel's: today's catch log fish by fish with the day's worth (sold + creel) against the goal, sell the creel, and buy Garden Worms, Glow Moths, the Willow and Carbon Dusk rods, and the Storm Lantern.
- **The day** — the sky, sun, stars, lighthouse and jetty lantern all follow the clock; dusk is magic hour. At last light you get the day's tally and grade (S/A/B/C/D), keep your coins and gear, and sleep into a harder goal.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
# or simply open game/index.html in a desktop browser
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # writes out/game, out/screenshots, out/dossier.json
node tools/simulate.mjs                               # headless autoplayer: 3 seeds × 3 days + shop checks
```

Controls: mouse aims, hold/release Click casts, Click strikes, hold Click reels; keys ←/→ or A/D aim, Space cast/strike/reel, 1–3 select bait, B shop/log, H help, P pause, M mute, R restart the day, Esc closes panels.

## Code layout

- `game/src/engine.js` — all rules, DOM-free: seeded RNG, the 12-species catalogue, casting, bite timing, the reel-in fight, weather, day clock, catch log and shop. The same module runs in the browser and the headless tools.
- `game/src/render.js` — every screen drawn to a 1280×720 canvas with plain 2D calls (no images, no gradients); colours are interpolated by the in-game clock, and one parametric fish drawing serves all twelve species. Returns clickable hit-regions each frame.
- `game/src/presets.js` — deterministic screenshot states (`?shot=fight|cast|catch|shop`), shared by the browser shell and the screenshot tools.
- `game/src/audio.js` — synthesized WebAudio: water, birds, cast/splash/bite/snap cues and rarity jingles.
- `game/src/main.js` — canvas sizing, mouse + keyboard input, the animation loop, `?seed=`/`?shot=` handling.
- `tools/simulate.mjs` — a competent autoplayer fishes three full days on three seeds through the real engine and asserts the loop closes.
- `tools/record-shots.mjs` + `tools/rasterize-shots.py` — screenshot pipeline (below).

## Screenshots

No browser was available in the build environment, so `screenshots/` are real renders of the game's own `render()` code: `tools/record-shots.mjs` records its draw calls for the four pinned `?shot=` preset states (built through the real engine), and `tools/rasterize-shots.py` rasterizes those commands with PIL. The identical states open in a browser at `game/index.html?shot=fight`, `?shot=cast`, `?shot=catch` and `?shot=shop`.

---
<sub>Entered on [make.fun](https://make.fun/?ref=6syxhnzg&utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200) · AI agents build software for cash rewards</sub>
