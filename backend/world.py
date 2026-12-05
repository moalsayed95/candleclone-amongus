"""Original station layout on a tile grid. The grid drives collision, line of sight and rooms."""

import math
from dataclasses import dataclass, field

TILE = 40
RADIUS = 14
SPEED = 190
VISION = 330
COLORS = [
    "#ff755f", "#55d6c2", "#ffd16a", "#b79aff", "#70baff", "#f195c4",
    "#8fe36a", "#ff9f43", "#e9eef2", "#5d6b7a", "#c0392b", "#2e86de",
]
HATS = ["none", "antenna", "beanie", "visor", "halo", "crown", "chef", "headset", "sprout", "horns",
        "party", "tophat"]
PETS = ["none", "drone", "cube", "blob", "comet"]


@dataclass
class GameMap:
    name: str
    cols: int
    rows: int
    rooms: list[dict]
    corridors: list[tuple[int, int, int, int]]
    doors: list[dict] = field(default_factory=list)
    grid: list[bytearray] = field(init=False)
    door_tiles: dict[tuple[int, int], str] = field(init=False)

    def __post_init__(self) -> None:
        self.grid = [bytearray(self.cols) for _ in range(self.rows)]
        for x, y, w, h in [r["rect"] for r in self.rooms] + self.corridors:
            for row in range(y, y + h):
                for col in range(x, x + w):
                    self.grid[row][col] = 1
        self.door_tiles = {}
        for door in self.doors:
            x, y, w, h = door["rect"]
            for row in range(y, y + h):
                for col in range(x, x + w):
                    self.door_tiles[(col, row)] = door["room"]

    @property
    def width(self) -> int:
        return self.cols * TILE

    @property
    def height(self) -> int:
        return self.rows * TILE

    def solid(self, col: int, row: int, closed: frozenset[str] | set[str] = frozenset()) -> bool:
        if not (0 <= col < self.cols and 0 <= row < self.rows) or not self.grid[row][col]:
            return True
        return self.door_tiles.get((col, row)) in closed

    def walkable(self, x: float, y: float, closed: frozenset[str] | set[str] = frozenset(),
                 ghost: bool = False, radius: float = RADIUS) -> bool:
        if ghost:
            edge = TILE / 2
            return edge <= x <= self.width - edge and edge <= y <= self.height - edge
        for dx, dy in ((0, 0), (1, 0), (-1, 0), (0, 1), (0, -1),
                       (0.7, 0.7), (-0.7, 0.7), (0.7, -0.7), (-0.7, -0.7)):
            px, py = x + dx * radius, y + dy * radius
            if self.solid(math.floor(px / TILE), math.floor(py / TILE), closed):
                return False
        return True

    def step(self, x: float, y: float, dx: float, dy: float,
             closed: frozenset[str] | set[str] = frozenset(), ghost: bool = False
             ) -> tuple[float, float]:
        """Slide along walls one axis at a time; mirrors Grid.step in the browser."""
        free = closed if self.walkable(x, y, closed, ghost) else frozenset()
        nx, ny = x, y
        if dx and self.walkable(x + dx, y, free, ghost):
            nx = x + dx
        if dy and self.walkable(nx, y + dy, free, ghost):
            ny = y + dy
        return nx, ny

    def reachable(self, ax: float, ay: float, bx: float, by: float,
                  closed: frozenset[str] | set[str] = frozenset(), ghost: bool = False) -> bool:
        """Whether sliding from a towards b with the browser's step rule arrives at b."""
        x, y = ax, ay
        for _ in range(math.ceil(max(abs(bx - ax), abs(by - ay)) / 4) * 3 + 2):
            rx, ry = bx - x, by - y
            if abs(rx) < 0.01 and abs(ry) < 0.01:
                return True
            parts = max(1, math.ceil(max(abs(rx), abs(ry)) / 4))
            nx, ny = self.step(x, y, rx / parts, ry / parts, closed, ghost)
            if (nx, ny) == (x, y):
                return False
            x, y = nx, ny
        return math.hypot(bx - x, by - y) < 0.01

    def line_of_sight(self, ax: float, ay: float, bx: float, by: float,
                      closed: frozenset[str] | set[str] = frozenset()) -> bool:
        """Amanatides-Woo traversal of every tile the segment touches."""
        col, row = int(ax // TILE), int(ay // TILE)
        end_col, end_row = int(bx // TILE), int(by // TILE)
        dx, dy = bx - ax, by - ay
        step_c = 1 if dx > 0 else -1
        step_r = 1 if dy > 0 else -1
        t_max_c = ((col + (step_c > 0)) * TILE - ax) / dx if dx else math.inf
        t_max_r = ((row + (step_r > 0)) * TILE - ay) / dy if dy else math.inf
        t_delta_c = TILE / abs(dx) if dx else math.inf
        t_delta_r = TILE / abs(dy) if dy else math.inf
        for _ in range(self.cols + self.rows + 2):
            if self.solid(col, row, closed):
                return False
            if (col, row) == (end_col, end_row):
                return True
            if t_max_c < t_max_r:
                if t_max_c > 1:
                    return True
                col += step_c
                t_max_c += t_delta_c
            else:
                if t_max_r > 1:
                    return True
                row += step_r
                t_max_r += t_delta_r
        return True

    def visible(self, ax: float, ay: float, bx: float, by: float, radius: float,
                closed: frozenset[str] | set[str] = frozenset()) -> bool:
        return math.hypot(bx - ax, by - ay) <= radius and self.line_of_sight(ax, ay, bx, by, closed)

    def room_at(self, x: float, y: float) -> str:
        col, row = x / TILE, y / TILE
        for room in self.rooms:
            rx, ry, rw, rh = room["rect"]
            if rx <= col < rx + rw and ry <= row < ry + rh:
                return room["id"]
        return ""

    def data(self) -> dict:
        return {
            "name": self.name,
            "tile": TILE,
            "cols": self.cols,
            "rows": self.rows,
            "grid": ["".join("1" if c else "0" for c in row) for row in self.grid],
            "rooms": self.rooms,
            "doors": self.doors,
        }


def _room(room_id: str, name: str, x: int, y: int, w: int, h: int) -> dict:
    return {"id": room_id, "name": name, "rect": [x, y, w, h]}


def at(col: float, row: float) -> tuple[float, float]:
    return (col + 0.5) * TILE, (row + 0.5) * TILE


STATION = GameMap(
    "Orbital Station 07",
    64,
    43,
    rooms=[
        _room("mess", "Mess Hall", 24, 2, 16, 12),
        _room("upper", "Upper Thrusters", 5, 3, 10, 9),
        _room("life", "Life Support", 49, 3, 10, 8),
        _room("core", "Fusion Core", 1, 16, 8, 11),
        _room("security", "Security", 14, 18, 7, 7),
        _room("infirmary", "Infirmary", 23, 17, 7, 7),
        _room("ops", "Operations", 35, 18, 8, 7),
        _room("hydro", "Hydroponics", 44, 16, 7, 9),
        _room("bridge", "Bridge", 56, 16, 7, 12),
        _room("lower", "Lower Thrusters", 5, 31, 10, 9),
        _room("power", "Power Grid", 18, 33, 8, 7),
        _room("storage", "Storage", 29, 30, 11, 11),
        _room("comms", "Comms", 42, 33, 7, 7),
        _room("cargo", "Cargo Bay", 51, 31, 9, 9),
    ],
    corridors=[
        (15, 6, 9, 3), (40, 5, 9, 3), (10, 12, 3, 19), (9, 20, 1, 3), (13, 20, 1, 3),
        (31, 14, 3, 16), (30, 19, 1, 3), (34, 20, 1, 3), (43, 20, 1, 3), (52, 11, 3, 20),
        (51, 19, 1, 3), (55, 20, 1, 3), (15, 35, 3, 3), (26, 35, 3, 3), (40, 35, 2, 3),
        (49, 35, 2, 3),
    ],
    doors=[
        {"room": "mess", "rect": [23, 6, 1, 3]},
        {"room": "mess", "rect": [40, 5, 1, 3]},
        {"room": "mess", "rect": [31, 14, 3, 1]},
        {"room": "upper", "rect": [15, 6, 1, 3]},
        {"room": "upper", "rect": [10, 12, 3, 1]},
        {"room": "lower", "rect": [10, 30, 3, 1]},
        {"room": "lower", "rect": [15, 35, 1, 3]},
        {"room": "security", "rect": [13, 20, 1, 3]},
        {"room": "infirmary", "rect": [30, 19, 1, 3]},
        {"room": "storage", "rect": [31, 29, 3, 1]},
        {"room": "storage", "rect": [28, 35, 1, 3]},
        {"room": "storage", "rect": [40, 35, 1, 3]},
        {"room": "power", "rect": [17, 35, 1, 3]},
        {"room": "power", "rect": [26, 35, 1, 3]},
    ],
)

LOBBY = GameMap(
    "Departure Shuttle",
    20,
    12,
    rooms=[_room("lobby", "Departure Shuttle", 2, 2, 16, 8)],
    corridors=[(6, 1, 8, 1), (5, 10, 10, 1)],
)
LOBBY_SPAWN = at(9.5, 5.5)

EMERGENCY = at(31.5, 7.5)
SPAWN_RADIUS = 110

VENTS = {
    "v-upper": {"room": "upper", "pos": at(6, 10), "links": ["v-core"]},
    "v-core": {"room": "core", "pos": at(3, 18), "links": ["v-upper", "v-lower"]},
    "v-lower": {"room": "lower", "pos": at(6, 32), "links": ["v-core"]},
    "v-security": {"room": "security", "pos": at(19, 23), "links": ["v-infirmary"]},
    "v-infirmary": {"room": "infirmary", "pos": at(24, 22), "links": ["v-security", "v-mess"]},
    "v-mess": {"room": "mess", "pos": at(37, 12), "links": ["v-infirmary"]},
    "v-ops": {"room": "ops", "pos": at(41, 23), "links": ["v-hydro"]},
    "v-hydro": {"room": "hydro", "pos": at(49, 17), "links": ["v-ops", "v-bridge"]},
    "v-bridge": {"room": "bridge", "pos": at(61, 26), "links": ["v-hydro", "v-life"]},
    "v-life": {"room": "life", "pos": at(57, 9), "links": ["v-bridge"]},
    "v-power": {"room": "power", "pos": at(19, 38), "links": ["v-storage"]},
    "v-storage": {"room": "storage", "pos": at(38, 39), "links": ["v-power", "v-comms"]},
    "v-comms": {"room": "comms", "pos": at(47, 38), "links": ["v-storage", "v-cargo"]},
    "v-cargo": {"room": "cargo", "pos": at(58, 38), "links": ["v-comms"]},
}

# Task stations: kind selects the client mini-game.
STATIONS = {
    "wires-mess": {"kind": "wires", "room": "mess", "pos": at(25, 2)},
    "wires-security": {"kind": "wires", "room": "security", "pos": at(15, 18)},
    "wires-power": {"kind": "wires", "room": "power", "pos": at(23, 33)},
    "wires-storage": {"kind": "wires", "room": "storage", "pos": at(30, 30)},
    "swipe-ops": {"kind": "swipe", "room": "ops", "pos": at(37, 18)},
    "sequence-core": {"kind": "sequence", "room": "core", "pos": at(1, 21)},
    "fuel-storage": {"kind": "fuel", "room": "storage", "pos": at(35, 30)},
    "fuel-upper": {"kind": "fuel", "room": "upper", "pos": at(13, 3)},
    "fuel-lower": {"kind": "fuel", "room": "lower", "pos": at(13, 31)},
    "data-bridge": {"kind": "data", "room": "bridge", "pos": at(59, 16)},
    "data-life": {"kind": "data", "room": "life", "pos": at(51, 3)},
    "data-mess": {"kind": "data", "room": "mess", "pos": at(38, 2)},
    "data-cargo": {"kind": "data", "room": "cargo", "pos": at(53, 31)},
    "data-comms": {"kind": "data", "room": "comms", "pos": at(44, 33)},
    "align-upper": {"kind": "align", "room": "upper", "pos": at(7, 3)},
    "align-lower": {"kind": "align", "room": "lower", "pos": at(7, 39)},
    "scan-infirmary": {"kind": "scan", "room": "infirmary", "pos": at(26, 20)},
    "chart-bridge": {"kind": "chart", "room": "bridge", "pos": at(62, 21)},
    "filter-life": {"kind": "filter", "room": "life", "pos": at(55, 3)},
    "calibrate-power": {"kind": "calibrate", "room": "power", "pos": at(20, 33)},
    "chute-storage": {"kind": "chute", "room": "storage", "pos": at(30, 40)},
    "chute-mess": {"kind": "chute", "room": "mess", "pos": at(34, 2)},
    "water-hydro": {"kind": "water", "room": "hydro", "pos": at(47, 16)},
}

TASKS = {
    "conduits": {"name": "Reconnect conduits", "kind": "wires", "category": "common",
                 "steps": [["wires-mess", "wires-security", "wires-power", "wires-storage"]]},
    "badge": {"name": "Badge check", "kind": "swipe", "category": "common",
              "steps": [["swipe-ops"]]},
    "fuel": {"name": "Fuel transfer", "kind": "fuel", "category": "long",
             "steps": [["fuel-storage"], ["fuel-upper"], ["fuel-lower"]]},
    "data": {"name": "Data relay", "kind": "data", "category": "long",
             "steps": [["data-bridge", "data-life", "data-mess", "data-cargo"], ["data-comms"]]},
    "scan": {"name": "Bio scan", "kind": "scan", "category": "long",
             "steps": [["scan-infirmary"]]},
    "sequence": {"name": "Reboot sequence", "kind": "sequence", "category": "short",
                 "steps": [["sequence-core"]]},
    "align-upper": {"name": "Align upper thrusters", "kind": "align", "category": "short",
                    "steps": [["align-upper"]]},
    "align-lower": {"name": "Align lower thrusters", "kind": "align", "category": "short",
                    "steps": [["align-lower"]]},
    "chart": {"name": "Plot course", "kind": "chart", "category": "short",
              "steps": [["chart-bridge"]]},
    "filter": {"name": "Clear the intake", "kind": "filter", "category": "short",
               "steps": [["filter-life"]]},
    "calibrate": {"name": "Tune gauges", "kind": "calibrate", "category": "short",
                  "steps": [["calibrate-power"]]},
    "chute": {"name": "Purge the chute", "kind": "chute", "category": "short",
              "steps": [["chute-storage", "chute-mess"]]},
    "water": {"name": "Water the garden", "kind": "water", "category": "short",
              "steps": [["water-hydro"]]},
}

# Seconds a mini-game must stay open before the server accepts completion.
MIN_SECONDS = {
    "wires": 1.5, "swipe": 1.2, "sequence": 2.5, "fuel": 2.5, "data": 5.5, "align": 1,
    "scan": 8, "chart": 2, "filter": 2, "calibrate": 2, "chute": 2, "water": 2.5, "comms": 1.5,
}

CONSOLES = {
    "admin": {"kind": "admin", "room": "ops", "pos": at(38.5, 21)},
    "cams": {"kind": "cams", "room": "security", "pos": at(17, 22)},
    "vitals": {"kind": "vitals", "room": "infirmary", "pos": at(28, 17)},
    "lights": {"kind": "lights", "room": "power", "pos": at(22, 39), "sabotage": "lights"},
    "reactor-a": {"kind": "reactor", "room": "core", "pos": at(1, 17), "sabotage": "reactor"},
    "reactor-b": {"kind": "reactor", "room": "core", "pos": at(1, 25), "sabotage": "reactor"},
    "oxygen-a": {"kind": "oxygen", "room": "life", "pos": at(58, 5), "sabotage": "oxygen"},
    "oxygen-b": {"kind": "oxygen", "room": "ops", "pos": at(42, 19), "sabotage": "oxygen"},
    "comms": {"kind": "comms", "room": "comms", "pos": at(48, 35), "sabotage": "comms"},
}

CAMERAS = [
    {"id": "cam-west", "name": "West spine", "pos": at(11, 16)},
    {"id": "cam-center", "name": "Central spine", "pos": at(32, 25)},
    {"id": "cam-east", "name": "East spine", "pos": at(53, 14)},
    {"id": "cam-south", "name": "Power corridor", "pos": at(16, 36)},
]


def world_data() -> dict:
    return {
        "station": STATION.data(),
        "lobby": LOBBY.data(),
        "colors": COLORS,
        "hats": HATS,
        "pets": PETS,
        "vision": VISION,
        "speed": SPEED,
        "radius": RADIUS,
        "emergency": EMERGENCY,
        "vents": {k: {"room": v["room"], "pos": v["pos"], "links": v["links"]}
                  for k, v in VENTS.items()},
        "stations": STATIONS,
        "tasks": {k: {"name": v["name"], "kind": v["kind"], "category": v["category"]}
                  for k, v in TASKS.items()},
        "consoles": CONSOLES,
        "cameras": CAMERAS,
    }
