# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Running the game

No build step — Phaser 3 is loaded from CDN. Serve the project root over HTTP:

```bash
python3 -m http.server 3000
# then open http://localhost:3000
```

(The `serve.py` file has a hardcoded wrong path; ignore it.)

## Architecture

Plain ES5-style global JavaScript. No modules, no bundler. Scripts must be loaded in the order declared in `index.html` — each file adds globals that later files depend on.

### Central config

`src/config.js` exports a single global `CONFIG` object containing every tunable constant (speeds, damages, timings, combo thresholds). Change values here to affect the whole game. `LEVEL_DEFS` in `src/level/WaveManager.js` defines the 4 levels (world width, enemy types/positions, camera lock).

### Scene flow

```
BootScene → TitleScene → GameScene ↔ LevelTransitionScene (loops per level)
                                   └→ UIScene (parallel overlay)
```

- `GameScene` receives `{ level, numPlayers, playerHP, totalDamage, elapsed }` via `init(data)` and passes updated values to `LevelTransitionScene` on clear, which routes back to `GameScene` for the next level.
- `UIScene` runs in parallel and communicates with `GameScene` via `scene.get('UIScene')` calls and Phaser event emitters (`playerHPChanged`, `playerDied`).

### Entity state machines

Both `Player` (in `src/player/Player.js`) and `BaseEnemy` (in `src/enemies/BaseEnemy.js`) are state machines. States are string constants defined at the top of each file (`PlayerState`, `EnemyState`). All per-frame logic branches on `this.state`.

- `Player` is not a Phaser Sprite itself — it wraps a `scene.physics.add.sprite` at `this.sprite` and manages separate graphics layers for bat, dash trail, and swing arc.
- `BaseEnemy` extends `Phaser.Physics.Arcade.Sprite` directly.
- `BossEnemy` extends `BaseEnemy` and adds three attack phases triggered by HP thresholds in `CONFIG`.

### Ball / reflect system

`Ball` (`src/ball/Ball.js`) is a physics sprite. When a player attacks during a ball's flight and is within `CONFIG.BALL_REFLECT_RANGE`, the ball's velocity is reflected. A "perfect hit" (swing timer within `PERFECT_HIT_WINDOW_START`–`PERFECT_HIT_WINDOW_END` ms) multiplies damage by `CONFIG.PERFECT_BONUS_MULT`. If P1 throws and P2 reflects (or vice versa), the ball becomes a "co-op blast" at `CONFIG.BALL_COOP_SPEED`.

### Art / audio

All visuals are drawn procedurally with Phaser's Graphics API — there are no image assets. `SoundEngine.js` generates audio procedurally via Web Audio API oscillators.

### Hit pause

`GameScene` implements a global hit-pause: `this.hitPauseActive` freezes physics bodies for `HIT_PAUSE_NORMAL/HEAVY/PERFECT` ms (defined in `CONFIG`). Enemy and player `update()` calls check this flag and early-return.
