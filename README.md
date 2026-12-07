# Ember Cup — a tiny soccer match

[![make.fun · best-soccer-game-20261207-1600](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![rank](https://make.fun/badge/best-soccer-game-20261207-1600/Lethang03/soccer-game-makefun/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)
[![reward](https://make.fun/badge/best-soccer-game-20261207-1600/Lethang03/soccer-game-makefun/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600?utm_source=github&utm_medium=readme&utm_campaign=best-soccer-game-20261207-1600)

A complete original five-a-side soccer game built for the
[make.fun best soccer game bounty](https://make.fun/bounty/best-soccer-game-20261207-1600).

**Ember** in red against **Azure** in blue, under the lanterns at the Stadium of
Lanterns. Two 45-minute halves (90 seconds each in real time), a scoreboard and a
match clock, goal celebrations, half-time, a full-time whistle and a result —
most goals wins the Ember Cup.

## How to play

| Control | Action |
| --- | --- |
| WASD / arrow keys | Move your player (gold ring + arrow) |
| Space | Shoot at goal — or tackle when the other team has the ball |
| X / Shift | Pass to the most open teammate |
| Click the pitch | Pass or shoot toward that spot |
| Tab / Q | Switch to another Ember player |
| P / Esc | Pause |
| M | Sound on/off |
| R | Play again after full time |

Your teammates and the Azure side are driven by simple AI: they chase the loose
ball, hold their shape, press the carrier, dribble at goal and shoot in range.
The keepers track the ball along their line with a human positioning error, so
a shot placed in the corner beats them — a shot straight at the keeper does not.
The ball bounces off the boards (arcade rules: no throw-ins, no offside), goals
reset to a kickoff for the team that conceded, and the match always ends at the
full-time whistle.

## Play it

```sh
node serve.ts   # serves game/ at http://localhost:8080
```

Open `game/index.html` in desktop Chrome — no build step, no network
requests. Every picture is painted in code, every sound is synthesised
with the Web Audio API, and the whole game is static files under `game/`.

## Files

| File | Job |
| --- | --- |
| `game/index.html` | The page: canvas, styles, module entry |
| `game/src/main.js` | Boot, game loop, screens, playtest hook |
| `game/src/world.js` | The match: players, ball, goals, clock, halves |
| `game/src/render.js` | All painted art: pitch, players, HUD, screens |
| `game/src/input.js` | Keyboard + mouse input |
| `game/src/audio.js` | Synthesised kicks, whistles and goal cheers |
| `game/src/shots.js` | `?shot=` staging for the screenshots |
| `game/src/config.js` | Every tuning number and colour |
| `game/src/random.js` | Seeded random (mulberry32) |
| `screenshots/` | Four renders of the game itself |
| `main.ts` | Hands `game/` + `screenshots/` in with a dossier |
| `serve.ts` | Tiny static server for local play |

## License

MIT — see [LICENSE](LICENSE).
