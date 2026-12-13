# Emberfall Tactics — The Ashen Vale

[![make.fun bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Richat1801/best-turn-based-tactics-game-20261213-1600-entry/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Richat1801/best-turn-based-tactics-game-20261213-1600-entry/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600)

A complete, original turn-based tactics game built for the
[make.fun "best turn-based tactics game" bounty](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600).
Six heroes, three hand-built maps, one Ashen Regent taxing a burned valley in ash.
Runs offline in desktop Chrome from static files — no build step, no network, no library.

![Cover](screenshots/1-cover.jpg)

## The game

- **Initiative turns** — every unit (yours and theirs) acts in speed order, shown as
  turn-order chips across the top. Fastest first, every round.
- **Six hero classes** with distinct silhouettes and two abilities each: Warden
  (Shieldwall, Sunder), Lancer (Gatefall Charge, Skewer), Longbow (Ember Volley,
  Pinning Shot), Pyreling (Cinderburst, Kindle), Mendicant (Mend, Sanctuary),
  Skirmisher (Second Blade, Smokestep). Six enemy kinds answer them, ending in a boss.
- **Terrain that changes the plan** — cinderwood (DEF+2, 20% cover), high ground
  (+1 range, +2 damage), ruined walls that block sight, blackwater only wraiths cross,
  ember vents that burn, wayshrines that mend, bridges and roads.
- **Honest combat** — hover any foe for a forecast of damage, hit chance, crit and the
  counterattack before you commit; misses explain themselves ("cover in the cinderwood").
  Flanking grants +10% hit and 25% crit. Statuses burn, root and sunder.
- **An enemy that thinks** — the AI scores every move-and-strike pair: expected damage,
  kills, finishing the wounded, targeting your healer, avoiding friendly-fire blasts,
  holding good ground and falling back when hurt.
- **A campaign that ends** — three maps (the Ashen Vale, the Flooded Ford, the Ember
  Crown), wounds carried between maps and half-mended, three difficulties, victory and
  defeat screens with accuracy/kills/damage stats and an S–C campaign rank.
- **Feel** — path preview, move + range overlays that never hide the board, threat-range
  toggle (T), undo-move (U), projectile arcs, particles, floating damage, screen banners,
  and a fully procedural WebAudio soundscape (struck metal, bow twangs, fire, a victory
  motif over an ember drone). Keyboard and mouse throughout.

## Controls

| Input | Action |
|---|---|
| Mouse | hover to preview path & forecast · click blue to move, red foe to strike |
| Arrows / WASD | move the gold cursor |
| Enter | confirm tile under cursor |
| 1 · 2 | arm an ability (Esc cancels) |
| Space | wait / end turn |
| T | toggle enemy threat range |
| U | undo this turn's move |
| H · M | help · mute |

## Run it

```sh
node serve.ts          # http://localhost:8080  (serves game/)
```

Or open `game/index.html` through any static file server. Screenshots are staged from
real game states via `?shot=cover|volley|enemy|victory&seed=7` (see `shots.json`).

## Layout

```
main.ts                  make.fun hand-in: copies game/ + screenshots/, writes dossier.json
vendor/makefun-game.ts   kit library, unchanged
game/index.html          page shell and panel styling
game/src/data.js         terrain, classes, abilities, the three maps
game/src/engine.js       grid, pathfinding, sight lines, combat maths, enemy AI
game/src/render.js       painted terrain and range overlays
game/src/render-units.js class silhouettes, HP bars, combat effects
game/src/ui.js           turn order, unit card, orders, forecast, log
game/src/audio.js        procedural WebAudio sound and drone
game/src/main.js         campaign flow, input, combat resolution
screenshots/             4 real renders of the game (first is the cover)
```

MIT licensed. Every name, place, creature and note of music was invented for this game.
