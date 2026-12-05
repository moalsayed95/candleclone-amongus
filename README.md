# Orbital Alibi (candleclone-amongus)

An original browser social deduction game for 4-12 players on your local network, inspired by Among Us. Fix the station, find the impostors, vote them out.

All characters, cosmetics, the station layout, task designs, text, and sounds are original. This is a fan-made project, not affiliated with or endorsed by Innersloth.

## Features
- **Lobby:** walkable shuttle, 4-12 players, private room codes or public lobbies, colors, hats, pets, lobby chat, and host settings (impostors, speed, vision, kill cooldown and distance, meetings, discussion and voting time, anonymous votes, confirm ejects, task counts, task-bar updates, visual tasks).
- **Station:** a large 14-room map with corridors, doors, vents, and consoles, a camera that follows you, and wall-blocked vision with real shadows.
- **Crew:** randomized common, long, and short tasks as 12 mini-games (including multi-step and visual tasks), plus admin map, security cameras, and vitals.
- **Impostors:** kills with cooldown, linked vents, and sabotage (lights, fusion core, oxygen, comms, doors). Critical sabotages win the game if nobody fixes them.
- **Meetings:** body reports and emergency button, discussion and voting timers, vote reveal, skip, ejection scene, victory and defeat screens.
- **Ghosts:** fly through walls, chat only with other ghosts, keep doing tasks or sabotaging.
- **Look:** hand-inked cartoon style with bold outlines, a steel station palette, wall-cast vision shadows, and a game-style HUD with icon action buttons and a settings menu.
- **Feel:** walk animation, instant local movement with server validation, keyboard shortcuts, touch joystick, synthesized sound effects.

## Run it
Requires Node.js with npm, and [`uv`](https://docs.astral.sh/uv/) with Python 3.12+.

```sh
bash start.sh
```

Or step by step:

```sh
npm --prefix frontend ci
npm --prefix frontend run build
uv sync --project backend --frozen
uv run --project backend uvicorn backend.main:app --host 0.0.0.0 --port 8765 --workers 1 --ws-max-size 4096
```

Open http://localhost:8765. Friends on the same Wi-Fi join at `http://<your-LAN-IP>:8765` (allow local network access if your OS asks). Each player needs their own browser tab or device. Use `PORT=8766 bash start.sh` for a different port.

This is a LAN game: traffic is unencrypted and rooms live in memory, so do not expose it to the public internet.

## How to play
- Host a room, share the five-letter code (or set the room to Public), customize your look, and the host presses **Start** once at least 4 players are in.
- **Move:** WASD / arrow keys or the on-screen joystick.
- **Keys:** `E`/Space use, `Q` kill, `R` report, `V` vent, `X` sabotage map, `Tab`/`M` map, `Esc` close.
- **Crew** win by finishing every task or ejecting every impostor. **Impostors** win when they equal the living crew or a critical sabotage runs out.
- Lost connection? Press Reconnect within 60 seconds, or use "Resume room" after refreshing the same tab.

## How it works
- **Frontend:** React + Vite with a Canvas 2D renderer (`frontend/src/game`) and DOM-based mini-games (`frontend/src/tasks`).
- **Backend:** FastAPI with one WebSocket per player. The server owns all rules (`backend/game.py`) and the tile-grid station (`backend/world.py`).
- **Anti-cheat by design:** every player receives a personal snapshot with only what they can see. Roles, unseen players, hidden deaths, and ghost chat are never sent to the wrong client. The server validates movement speed and walls, ranges with line of sight, cooldowns, task order and timing, sabotage fixes, and votes.
- **Movement:** your own character moves instantly on your screen; the server checks each step and snaps you back if a move is impossible.

## Architecture
![Architecture](ARCHITECTURE.svg)

[ARCHITECTURE.excalidraw](ARCHITECTURE.excalidraw) is the editable version; open it at excalidraw.com or in the Excalidraw VS Code extension. There is no database yet: rooms and matches live in server memory.

## Develop and test
```sh
uv run --project backend pytest backend/tests -q
uv run --project backend ruff check backend
npm --prefix frontend run lint
npm --prefix frontend test
npm --prefix frontend run build
```

- `lint` runs oxlint (React rules as errors) and a check that every CSS selector is scoped to its screen.
- `test` and `backend/tests/test_geometry.py` run the same shared collision and line-of-sight cases (`backend/tests/geometry_cases.json`) against the browser and server code, so both sides always agree.
- [FEATURES.md](FEATURES.md) maps every feature to the code and the test that proves it works.

With the server running, `node scripts/smoke.mjs` plays a full four-client match over real WebSockets (set `GAME_URL` to target another address). For frontend hot reload, run `npm --prefix frontend run dev` alongside the backend.
