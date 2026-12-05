"""Server and browser share one collision model; these cases keep the two implementations equal."""

import json
import math
import random
import sys
from pathlib import Path

from backend.game import Room
from backend.world import LOBBY, STATION, GameMap

CASES = Path(__file__).with_name("geometry_cases.json")
CLOSED = ["security", "storage"]
FRAME, SPEED = 1 / 60, 190


def near_wall(game_map: GameMap, rng: random.Random) -> tuple[float, float]:
    """A point inside an open tile, close to a side or corner it shares with a solid tile."""
    t = game_map.data()["tile"]

    def gap(d: int) -> float:
        if d:
            return rng.uniform(8, 22) if d < 0 else t - rng.uniform(8, 22)
        return rng.uniform(0, t)

    while True:
        c, r = rng.randrange(game_map.cols), rng.randrange(game_map.rows)
        walls = [(dc, dr) for dc in (-1, 0, 1) for dr in (-1, 0, 1)
                 if (dc or dr) and game_map.solid(c + dc, r + dr)]
        if not game_map.solid(c, r) and walls:
            dc, dr = rng.choice(walls)
            return round(c * t + gap(dc), 2), round(r * t + gap(dr), 2)


def edge_points(game_map: GameMap, rng: random.Random) -> list[tuple[float, float]]:
    """Points a hair either side of the exact spot where walking into a wall gets blocked."""
    while True:
        ax, ay = near_wall(game_map, rng)
        angle = rng.uniform(0, 2 * math.pi)
        bx, by = ax + math.cos(angle) * 40, ay + math.sin(angle) * 40
        if game_map.walkable(ax, ay) and not game_map.walkable(bx, by):
            break
    for _ in range(40):
        mx, my = (ax + bx) / 2, (ay + by) / 2
        if game_map.walkable(mx, my):
            ax, ay = mx, my
        else:
            bx, by = mx, my
    ux, uy = math.cos(angle), math.sin(angle)
    return [(round(ax + ux * d, 4), round(ay + uy * d, 4)) for d in (-0.3, -0.01, 0.01, 0.3)]


def build_cases() -> dict:
    rng = random.Random(7)
    out: dict = {"maps": {"station": STATION.data(), "lobby": LOBBY.data()}, "closed": CLOSED}
    for key, game_map in (("station", STATION), ("lobby", LOBBY)):
        w, h = game_map.width, game_map.height
        walk, sight, step = [], [], []
        for _ in range(300):
            x, y = round(rng.uniform(0, w), 2), round(rng.uniform(0, h), 2)
            closed = CLOSED if rng.random() < 0.5 else []
            ghost = rng.random() < 0.1
            walk.append([x, y, closed, ghost, game_map.walkable(x, y, set(closed), ghost)])
        for _ in range(150):
            for x, y in edge_points(game_map, rng):
                walk.append([x, y, [], False, game_map.walkable(x, y)])
        for i in range(400):
            if i % 2:
                (ax, ay), (bx, by) = near_wall(game_map, rng), near_wall(game_map, rng)
            else:
                ax, ay, bx, by = (round(rng.uniform(0, d), 2) for d in (w, h, w, h))
            closed = CLOSED if rng.random() < 0.5 else []
            sight.append([ax, ay, bx, by, closed,
                          game_map.line_of_sight(ax, ay, bx, by, set(closed))])
        t = game_map.data()["tile"]
        for _ in range(200):
            cx, cy = rng.randrange(1, game_map.cols) * t, rng.randrange(1, game_map.rows) * t
            d, sx, sy = rng.randrange(5, 120), rng.choice((-1, 1)), rng.choice((-1, 1))
            ax, ay, bx, by = cx - d * sx, cy - d * sy, cx + d * sx, cy + d * sy
            sight.append([ax, ay, bx, by, [], game_map.line_of_sight(ax, ay, bx, by)])
        while len(step) < 600:
            x, y = near_wall(game_map, rng) if len(step) % 3 else (rng.uniform(0, w),
                                                                   rng.uniform(0, h))
            if not game_map.walkable(x, y):
                continue
            x, y = round(x, 2), round(y, 2)
            dx, dy = round(rng.uniform(-6, 6), 2), round(rng.uniform(-6, 6), 2)
            closed = CLOSED if rng.random() < 0.5 else []
            step.append([x, y, dx, dy, closed, list(game_map.step(x, y, dx, dy, set(closed)))])
        out[key] = {"walkable": walk, "lineOfSight": sight, "step": step}
    return out


def test_shared_cases_match_the_python_model():
    assert CASES.exists() and json.loads(CASES.read_text()) == build_cases(), (
        "geometry_cases.json is stale. Regenerate it with "
        "`uv run --project backend python -m backend.tests.test_geometry --write`, "
        "then run `npm --prefix frontend test` so the browser model is checked too."
    )


def walk(game_map: GameMap, rng: random.Random, frames: int):
    """Yield positions a real browser would send while holding direction keys."""
    while True:
        x, y = rng.uniform(0, game_map.width), rng.uniform(0, game_map.height)
        if game_map.walkable(x, y):
            break
    yield x, y
    angle = rng.uniform(0, 2 * math.pi)
    for frame in range(1, frames + 1):
        if rng.random() < 0.02:
            angle = rng.uniform(0, 2 * math.pi)
        x, y = game_map.step(x, y, math.cos(angle) * SPEED * FRAME,
                             math.sin(angle) * SPEED * FRAME)
        if frame % 3 == 0:
            yield x, y


def test_server_accepts_every_move_the_browser_can_make():
    rng = random.Random(11)
    room = Room("PROPS")
    for i in range(4):
        room.join(f"P{i}", "")
    room.phase = "playing"
    player = next(iter(room.players.values()))
    rejected = 0
    for _ in range(150):
        path = walk(STATION, rng, 240)
        now = 1000.0
        player.place(*next(path), now)
        for x, y in path:
            now += 3 * FRAME
            before = player.teleport
            room.move(player, x, y, now)
            rejected += player.teleport != before
            if player.teleport != before:
                player.place(x, y, now)
    assert rejected == 0


if __name__ == "__main__" and "--write" in sys.argv:
    CASES.write_text(json.dumps(build_cases(), separators=(",", ":")))
    print(f"wrote {CASES}")
