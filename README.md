# Siege Nexus

<img src="icon.png" width="120" alt="Siege Nexus icon">

A 3D real-time strategy game for Android. Open troop routes between buildings, lead your commander, survive the weather and capture every building on the map.

## Download and install (Android)

1. Open the **[latest release](../../releases/latest)** on your phone.
2. Tap **SiegeNexus.apk** to download it.
3. Open the file. If Android asks, allow **Install unknown apps** for your browser or My Files.
4. Tap **Install**, then open **Siege Nexus**.

Works on Android 7.0 and newer with WebGL 2. Built for portrait phones like the Samsung Galaxy S24 Ultra. Progress saves on the phone.

Landing page: `docs/index.html` (enable GitHub Pages from the `docs` folder to host it).

## How to play

| Action | How |
|---|---|
| Open a route | Drag from your building to any building. Each upgrade level adds one more route (up to 4) |
| Cut a route | Swipe across it, or tap the building and press Cut |
| Upgrade | Tap your building and press Upgrade (costs troops): more troops per second, one more route, 25% faster sending, higher cap |
| Move commander | Tap the ground. Your buildings in the golden aura produce x2. Enemy buildings in it are under siege: 40% weaker defense and their towers stop firing |
| Ability | Tap the round button, then the target |
| Zoom | Pinch with two fingers |

You win when no enemy building is left. A level takes about 1 to 2 minutes. Stars: win, win under the par time, lose no building.

## What's inside

- **100 campaign levels** in 5 worlds of 20 levels: Verdant Frontier, Scorchwind Canyon, Frostfall Expanse, Cinder Throne and Neon Bastion.
- **No easy start:** level 1 already faces an enemy with about 1.5x your troops that holds part of the map. Difficulty setting: Medium (default), Hard, Brutal.
- **Signature mechanics:** free routes between any buildings, desert tunnels, ice that cracks under active routes, a commander whose aura doubles your production and besieges enemy buildings, weather that changes mid-battle (fog, sandstorm, blizzard, thunderstorm, night), merged elite troops, evolving buildings, lights-out ambushes at night.
- **Bosses:** a Titan Citadel every 10th level and a faction leader with artillery at the end of every world.
- **Factions:** Iron Legion, Ember Order and Frost Clan. Worlds 4 and 5 put two or three factions on the map at once.
- **Buildings:** barracks, watchtowers, tank factories, gold mines, fortresses, artillery and the Titan.
- **Commanders:** Vanguard Rhea (Airstrike), Warden Kael (Shield Wall), Frostbinder Ysolde (Ice Storm), Marshal Ignis (Rally).
- **Shop:** 8 permanent upgrade lines, commanders, army skins, a secret troop skin, boosts, supply chests with shown odds, and a Codes section.
- **After level 100:** Nightmare mode (all 100 levels, stronger enemies) and Endless Siege. Daily Operation unlocks after level 5.
- **Graphics:** physically based materials, soft real-time shadows, bloom, color grading, reflective water, lava, weather particles, explosions with debris, a cinematic intro video and Medium, High and Ultra quality settings.
- **Audio:** synthesized menu, battle and boss music plus sound effects, and a scored intro.

## Codes

Shop → Codes. Codes are not case-sensitive and can be reused.

| Code | Reward |
|---|---|
| `xylof` | 100,000,000 gold |
| `plof` | 100,000,000 gems |

## Project layout

- `game/src` game source (three.js): `sim.js` battle logic and AI, `levels.js` level generator, `render.js` 3D scene, `models.js` procedural models, `fx.js` effects, `main.js` screens and input, `audio.js` music and sound.
- `game/build.sh` bundles the game into `app/src/main/assets`.
- `game/tools` balance test (`balance.mjs`), screenshot harness, intro video and icon renderers.
- `app` the Android wrapper (WebView). The GitHub workflow builds and publishes the APK on every push to `main`.

Build the game bundle: `cd game && npm install && ./build.sh`. Balance check: `node tools/balance.mjs 1 100 medium good 3`.
