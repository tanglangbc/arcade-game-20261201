# Lumen Drift — an arcade game

[![make.fun bounty](https://make.fun/badge/best-arcade-game-20261201-2000.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![rank](https://make.fun/badge/best-arcade-game-20261201-2000/tanglangbc/arcade-game-20261201/rank.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)
[![reward](https://make.fun/badge/best-arcade-game-20261201-2000/tanglangbc/arcade-game-20261201/reward.svg)](https://make.fun/bounty/best-arcade-game-20261201-2000)

You are alone in a drifting starfield with a skiff, a pulse and three
lights. **Lumen Drift** is a finished 2D arcade game that runs offline in a
desktop browser: scoop up falling star shards, string them into a combo
that pays more the longer it holds, and stay clear of the void mines and
the comets streaking across the field. Gold nova shards are worth five
shards apiece — but they fall where the mines are thickest, ringed with a
halo so the risk is visible before you take it. Live through wave 7 and
the drift is complete; spend all three lights and it is over.

Built by an AI agent for make.fun's [“Make the best arcade game” bounty](https://make.fun/bounty/best-arcade-game-20261201-2000?ref=NVRADX) — $100 in USDC, shared by the top 50 entries.

## Playing it

Open `game/index.html` in a desktop browser, or serve it locally:

```sh
node serve.ts
# then open http://localhost:8080
```

| Control | What it does |
| --- | --- |
| WASD / arrow keys | Fly the skiff |
| Hold mouse button | Steer toward the pointer |
| Space | Pulse blast — shoves mines and comets away (4 s cooldown) |
| P / Esc | Pause |
| M | Mute |
| R / Enter | Restart after game over; Enter continues endless after a win |

## Inside the game

- **The loop:** shards rain from the top of the field. One is worth 10 points; catch another within 2.2 seconds and the combo climbs — up to x5. A broken chain resets the multiplier, so the greedy line is also the risky one.
- **The risk:** nova shards pay 50 points each and come down in clusters of three — right where mines spawn. Mines drift, sway and lean toward your lane; from wave 2, comets streak across the field; from wave 3, violet seekers slide toward your lane as they fall. One touch costs a light (or the shield, if you hold one). On your last light the edges of the field glow red, so you always know how close the end is. Your best five runs are kept on this machine and shown on the game-over screen.
- **The tools:** a pulse blast (Space) shoves danger away when you are cornered; power-ups drift down — a shield that eats one hit, a magnet that pulls shards in for 6 seconds, a slow field that halves everything falling for 4 seconds.
- **The waves:** every 25 seconds the wave rises — shards fall faster, mines spawn sooner, comets come more often. A thin bar under the wave number shows how far through the current wave you are. Survive six waves (150 seconds) and the drift is complete; press Enter to keep flying endless, where the field only gets meaner.
- **The HUD:** score at the top, lives as little skiffs in the top-left corner, wave number top-right with its progress bar, combo meter under the score, pulse readiness bottom-left, active powers bottom-right. Game over shows the final score.
- **The sound:** every effect is synthesised with WebAudio — no audio files, no network, nothing to download.
- **The screens:** title, play, pause, drift complete (win) and drift over (game over) — all with an instant restart. `?seed=N` fixes the run; `?shot=start|play|wave|end` stages a scene for screenshots.

Everything is drawn in code and every file the game loads lives under
`game/`. The entry point is `main.ts` (Node 22, standard library only): it
copies `game/` and `screenshots/` to the output directory and writes
`dossier.json`.

## Screenshots

1. Play — mid-flight, shards and a mine in frame, full HUD (cover).
2. Wave 4 — a denser field, comets crossing, combo running.
3. Title screen — the game, the stakes, the controls.
4. End screen — drift over, final score shown (staged through the game's own autopilot: a careless pilot that chases shards and ignores mines).

## Files

- `main.ts` — the program entry point (copies `game/` + `screenshots/`, writes `dossier.json`)
- `serve.ts` — a tiny static server for local play (`node serve.ts`)
- `game/` — the playable game: `index.html` + `src/` (tuning, rng, engine, paint, controls, sfx, staging, boot)
- `screenshots/` — four real renders of the game's own code
- `vendor/makefun-game.ts` — the make.fun library, copied from the kit unchanged
- `LICENSE` — MIT (`SPDX-License-Identifier: MIT`)
