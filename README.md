# Emberward Tactics — Wardens of the Ember Coast

![bounty](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)
![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mietrea519-cyber/best-tactics-game-entry/rank.svg)
![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/mietrea519-cyber/best-tactics-game-entry/reward.svg)

An original turn-based tactics game built for the
[make.fun "best turn-based tactics game" bounty](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).

Five Wardens — Bram the blade, Sella the longbow, Ondine the embermage,
Pell the mender and Halla the bulwark — hold the Ember Coast against the
drowned raiders of Captain Vess across three missions: the Ember Ford,
the Shrine of Tides, and the Ashen Gate.

## How it plays

- **Move + act** each turn: blue tiles are movement range (terrain costs
  apply), red reticles mark enemies inside weapon range.
- **Terrain decides fights**: pinewood gives cover (-30% to be hit),
  high ground adds +15% hit / +2 damage / +1 range, crag rock blocks
  line of sight, rivers can only be crossed at the bridge.
- **Flanking** an enemy with an ally on the far side grants +10% hit
  and +2 damage. Hover any enemy for a full damage forecast with every
  modifier explained — a miss always tells you why.
- **Abilities on cooldowns**: Shieldwall, Piercing Volley, Cinder Nova
  (splash), Dawn Mend (heal), Gate Slam (stun).
- **Enemy intent** pills show who each raider means to attack next turn;
  the AI focus-fires your mender, seeks cover, and keeps its ranged
  units back. A turn-order strip shows initiative, fastest first.
- **Progression**: kills and victories grant XP; levels and stats carry
  between missions. Battles are seeded — `?seed=N` replays a fight.

Controls: click to select / move / attack, Tab cycles the squad,
Space ends the turn, A arms the ability, 1–5 pick a Warden, M mutes.
All art is drawn in code and all sound is synthesized with WebAudio;
the game runs offline from `game/index.html` with no network requests.

## Layout

- `game/` — the static game (`index.html` + `src/` modules: terrain,
  units, missions, pathfinding, combat, enemy AI, renderer, input, audio)
- `screenshots/` — four renders of the game
- `main.ts` + `vendor/makefun-game.ts` — the make.fun hand-in program

Run locally: `node main.ts` with `MAKEFUN_OUTPUT_DIR` set, or serve
`game/` with any static file server and open it in a desktop browser.
