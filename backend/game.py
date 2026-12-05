import math
import secrets
from dataclasses import asdict, dataclass, field, fields

from .world import (
    CAMERAS,
    COLORS,
    CONSOLES,
    EMERGENCY,
    HATS,
    LOBBY,
    LOBBY_SPAWN,
    MIN_SECONDS,
    PETS,
    SPAWN_RADIUS,
    SPEED,
    STATION,
    STATIONS,
    TASKS,
    VENTS,
    VISION,
    GameMap,
)

MAX_PLAYERS, MIN_PLAYERS = 12, 4
KILL_DISTANCE = {"short": 85, "normal": 115, "long": 155}
USE_RANGE, REPORT_RANGE, VENT_RANGE, CAMERA_RANGE = 95, 150, 75, 300
COUNTDOWN, INTRO_SECONDS, SPLASH_SECONDS, REVEAL_SECONDS = 5, 6, 3, 5
EJECT_SECONDS, END_SECONDS, RECONNECT_SECONDS = 7, 12, 60
INITIAL_KILL_COOLDOWN, SABOTAGE_COOLDOWN, DOOR_SECONDS, DOOR_COOLDOWN = 10, 30, 10, 30
CRITICAL_SECONDS = {"reactor": 40, "oxygen": 40}
DOOR_ROOMS = sorted({door["room"] for door in STATION.doors})
CHAT_LIMIT, CHAT_HISTORY = 120, 40


class RuleError(ValueError):
    pass


@dataclass
class Settings:
    impostors: int = 1
    confirm_ejects: bool = True
    emergency_meetings: int = 1
    emergency_cooldown: int = 15
    discussion_time: int = 15
    voting_time: int = 120
    anonymous_votes: bool = False
    player_speed: float = 1.0
    crew_vision: float = 1.0
    impostor_vision: float = 1.5
    kill_cooldown: int = 30
    kill_distance: str = "normal"
    task_bar: str = "always"
    visual_tasks: bool = True
    common_tasks: int = 1
    long_tasks: int = 1
    short_tasks: int = 2


LIMITS: dict[str, tuple | list] = {
    "impostors": (1, 3),
    "emergency_meetings": (0, 9),
    "emergency_cooldown": (0, 60),
    "discussion_time": (0, 120),
    "voting_time": (15, 300),
    "player_speed": (0.5, 3.0),
    "crew_vision": (0.25, 5.0),
    "impostor_vision": (0.25, 5.0),
    "kill_cooldown": (10, 60),
    "kill_distance": list(KILL_DISTANCE),
    "task_bar": ["always", "meetings", "never"],
    "common_tasks": (0, 2),
    "long_tasks": (0, 3),
    "short_tasks": (0, 5),
}


def impostor_cap(players: int) -> int:
    return 1 if players < 7 else 2 if players < 9 else 3


@dataclass
class Task:
    id: str
    stations: list[str]
    step: int = 0

    @property
    def done(self) -> bool:
        return self.step >= len(self.stations)

    @property
    def station(self) -> str:
        return "" if self.done else self.stations[self.step]


@dataclass
class Player:
    id: str
    token: str
    name: str
    color: str
    hat: str = "none"
    pet: str = "none"
    x: float = LOBBY_SPAWN[0]
    y: float = LOBBY_SPAWN[1]
    facing: int = 1
    moved_at: float = 0
    budget: float = 0
    budget_at: float = 0
    teleport: int = 0
    connected: bool = True
    disconnected_at: float = 0
    alive: bool = True
    retired: bool = False
    role: str = "unassigned"
    tasks: list[Task] = field(default_factory=list)
    active: dict | None = None
    kill_ready: float = 0
    emergencies_used: int = 0
    last_chat: float = -10
    vent: str = ""
    killed_by: dict | None = None
    killed_at: float = 0

    def place(self, x: float, y: float, now: float) -> None:
        self.x, self.y = x, y
        self.teleport += 1
        self.budget, self.budget_at = 0, now

    def public(self, now: float, visual_tasks: bool = True) -> dict:
        return {
            "id": self.id,
            "name": self.name,
            "color": self.color,
            "hat": self.hat,
            "pet": self.pet,
            "x": round(self.x, 1),
            "y": round(self.y, 1),
            "facing": self.facing,
            "moving": now - self.moved_at < 0.2,
            "ghost": not self.alive,
            "scanning": bool(
                visual_tasks and self.active and self.active.get("kind") == "scan"
            ),
        }


@dataclass
class Room:
    code: str
    players: dict[str, Player] = field(default_factory=dict)
    host: str = ""
    public: bool = False
    settings: Settings = field(default_factory=Settings)
    phase: str = "lobby"
    phase_end: float = 0
    countdown_end: float = 0
    round: int = 0
    bodies: list[dict] = field(default_factory=list)
    known_dead: set[str] = field(default_factory=set)
    chat: list[dict] = field(default_factory=list)
    votes: dict[str, str] = field(default_factory=dict)
    meeting_at: float = 0
    vote_open_at: float = 0
    vote_end_at: float = 0
    reveal_end_at: float = 0
    caller: str = ""
    reported: dict | None = None
    outcome: dict | None = None
    ejection: dict | None = None
    sabotage: dict | None = None
    sab_ready: float = 0
    doors_until: dict[str, float] = field(default_factory=dict)
    door_ready: dict[str, float] = field(default_factory=dict)
    vent_pops: list[tuple[str, float]] = field(default_factory=list)
    emergency_ready: float = 0
    taskbar_cached: float = 0
    winner: str = ""
    reason: str = ""

    # ----- lobby -------------------------------------------------------------------------

    def join(self, name: str, color: str, token: str = "", now: float = 0) -> Player:
        if token:
            player = next((p for p in self.players.values() if p.token == token), None)
            if not player:
                raise RuleError("Your seat expired. Join again with a new seat.")
            if player.retired:
                raise RuleError("Your reconnect window expired. Wait for the next lobby.")
            if player.connected:
                raise RuleError("This seat is already connected in another window.")
            player.connected = True
            player.teleport += 1
            if not any(p.connected and p.id == self.host for p in self.players.values()):
                self.host = player.id
            return player
        if self.phase != "lobby":
            raise RuleError("This match has already launched. Wait for the next lobby.")
        if len(self.players) >= MAX_PLAYERS:
            raise RuleError(f"This room is full ({MAX_PLAYERS} players).")
        if any(p.name.casefold() == name.casefold() for p in self.players.values()):
            raise RuleError("That callsign is taken in this room.")
        taken = {p.color for p in self.players.values()}
        available = [c for c in COLORS if c not in taken]
        player = Player(
            secrets.token_hex(4),
            secrets.token_urlsafe(24),
            name,
            color if color in available else available[0],
        )
        self.players[player.id] = player
        self.place_in_lobby(player, len(self.players) - 1, now)
        if not self.host:
            self.host = player.id
        return player

    def place_in_lobby(self, player: Player, index: int, now: float) -> None:
        player.place(
            LOBBY_SPAWN[0] + (index % 6 - 2.5) * 60, LOBBY_SPAWN[1] + (index // 6 - 0.5) * 70, now
        )

    def disconnect(self, player: Player, now: float) -> None:
        player.connected = False
        player.disconnected_at = now
        self.close(player)
        if player.id == self.host:
            self.host = next((p.id for p in self.players.values() if p.connected), player.id)

    def require_host_lobby(self, player: Player) -> None:
        if player.id != self.host or self.phase != "lobby":
            raise RuleError("Only the host can change this in the lobby.")

    def configure(self, player: Player, values: dict) -> None:
        self.require_host_lobby(player)
        current = asdict(self.settings)
        for f in fields(Settings):
            if f.name not in values:
                continue
            value = values[f.name]
            limit = LIMITS.get(f.name)
            if isinstance(current[f.name], bool):
                if not isinstance(value, bool):
                    raise RuleError(f"Invalid value for {f.name}.")
            elif isinstance(limit, list):
                if value not in limit:
                    raise RuleError(f"Invalid value for {f.name}.")
            else:
                if isinstance(value, bool) or not isinstance(value, (int, float)):
                    raise RuleError(f"Invalid value for {f.name}.")
                low, high = limit
                if not math.isfinite(value) or not low <= value <= high:
                    raise RuleError(f"{f.name} must be between {low} and {high}.")
                value = int(value) if isinstance(current[f.name], int) else round(value, 2)
            current[f.name] = value
        if current["common_tasks"] + current["long_tasks"] + current["short_tasks"] < 1:
            raise RuleError("Crewmates need at least one task.")
        self.settings = Settings(**current)

    def set_public(self, player: Player, value: bool) -> None:
        self.require_host_lobby(player)
        self.public = value

    def customize(self, player: Player, color: str, hat: str, pet: str) -> None:
        if self.phase != "lobby":
            raise RuleError("Customize in the lobby.")
        if color and color != player.color:
            if color not in COLORS:
                raise RuleError("Unknown suit color.")
            if any(p.color == color for p in self.players.values()):
                raise RuleError("Another player is wearing that color.")
            player.color = color
        if hat:
            if hat not in HATS:
                raise RuleError("Unknown hat.")
            player.hat = hat
        if pet:
            if pet not in PETS:
                raise RuleError("Unknown pet.")
            player.pet = pet

    def start(self, player: Player, now: float) -> None:
        self.require_host_lobby(player)
        if self.countdown_end:
            self.countdown_end = 0
            return
        connected = [p for p in self.players.values() if p.connected]
        if not MIN_PLAYERS <= len(connected) <= MAX_PLAYERS or len(connected) != len(self.players):
            raise RuleError(
                f"Launch needs {MIN_PLAYERS}-{MAX_PLAYERS} connected players. "
                "Disconnected seats clear after 60 seconds."
            )
        self.countdown_end = now + COUNTDOWN

    def begin(self, now: float) -> None:
        self.countdown_end = 0
        players = list(self.players.values())
        count = min(self.settings.impostors, impostor_cap(len(players)))
        impostors = set()
        while len(impostors) < count:
            impostors.add(secrets.choice(players).id)
        common = self.pick("common", self.settings.common_tasks)
        self.round += 1
        self.phase, self.phase_end = "intro", now + INTRO_SECONDS
        self.winner = self.reason = ""
        self.bodies.clear()
        self.known_dead.clear()
        self.votes.clear()
        self.chat.clear()
        self.sabotage, self.ejection, self.outcome = None, None, None
        self.doors_until.clear()
        self.door_ready.clear()
        self.vent_pops.clear()
        self.sab_ready = now + INTRO_SECONDS + 10
        self.emergency_ready = now + INTRO_SECONDS + self.settings.emergency_cooldown
        for i, p in enumerate(players):
            p.role = "impostor" if p.id in impostors else "crew"
            p.alive, p.retired, p.vent, p.active = True, False, "", None
            p.emergencies_used = 0
            p.killed_by = None
            p.kill_ready = now + INTRO_SECONDS + INITIAL_KILL_COOLDOWN
            ids = (
                common
                + self.pick("long", self.settings.long_tasks)
                + self.pick("short", self.settings.short_tasks)
            )
            p.tasks = [
                Task(t, [secrets.choice(options) for options in TASKS[t]["steps"]]) for t in ids
            ]
        self.spawn_all(now)
        self.taskbar_cached = self.taskbar()

    @staticmethod
    def pick(category: str, count: int) -> list[str]:
        pool = [k for k, v in TASKS.items() if v["category"] == category]
        picked: list[str] = []
        while pool and len(picked) < count:
            choice = secrets.choice(pool)
            pool.remove(choice)
            picked.append(choice)
        return picked

    def spawn_all(self, now: float) -> None:
        players = list(self.players.values())
        for i, p in enumerate(players):
            angle = 2 * math.pi * i / max(1, len(players)) - math.pi / 2
            p.place(
                EMERGENCY[0] + math.cos(angle) * SPAWN_RADIUS,
                EMERGENCY[1] + math.sin(angle) * SPAWN_RADIUS,
                now,
            )
            p.vent, p.active = "", None

    def reset(self, player: Player | None, now: float) -> None:
        if player and (player.id != self.host or self.phase != "ended"):
            raise RuleError("Only the host can return early after a match ends.")
        self.players = {k: p for k, p in self.players.items() if p.connected}
        self.phase, self.winner, self.reason, self.phase_end = "lobby", "", "", 0
        self.bodies.clear()
        self.known_dead.clear()
        self.votes.clear()
        self.chat.clear()
        self.sabotage, self.ejection, self.outcome = None, None, None
        self.doors_until.clear()
        for i, p in enumerate(self.players.values()):
            p.alive, p.retired, p.role, p.vent, p.active = True, False, "unassigned", "", None
            p.tasks.clear()
            p.killed_by = None
            self.place_in_lobby(p, i, now)
        if self.host not in self.players and self.players:
            self.host = next(iter(self.players))

    # ----- shared helpers ----------------------------------------------------------------

    @property
    def map(self) -> GameMap:
        return LOBBY if self.phase == "lobby" else STATION

    def closed(self, now: float) -> set[str]:
        return {room for room, until in self.doors_until.items() if until > now}

    def vision(self, player: Player) -> float:
        if player.role == "impostor":
            return VISION * self.settings.impostor_vision
        radius = VISION * self.settings.crew_vision
        if self.sabotage and self.sabotage["kind"] == "lights":
            return max(70, radius * 0.28)
        return radius

    def sees(self, viewer: Player, x: float, y: float, now: float) -> bool:
        return STATION.visible(viewer.x, viewer.y, x, y, self.vision(viewer), self.closed(now))

    def near(self, player: Player, pos: tuple[float, float] | list[float], radius: float,
             now: float) -> bool:
        return math.hypot(player.x - pos[0], player.y - pos[1]) <= radius and (
            STATION.line_of_sight(player.x, player.y, pos[0], pos[1], self.closed(now))
        )

    def require_playing(self, player: Player, living: bool = True) -> None:
        if self.phase != "playing" or player.retired or not player.connected:
            raise RuleError("That action is not available right now.")
        if living and not player.alive:
            raise RuleError("Ghosts cannot do that.")

    def critical(self) -> bool:
        return bool(self.sabotage and self.sabotage["kind"] in CRITICAL_SECONDS)

    def taskbar(self) -> float:
        tasks = [t for p in self.players.values() if p.role == "crew" and not p.retired
                 for t in p.tasks]
        return sum(t.done for t in tasks) / len(tasks) if tasks else 0

    # ----- movement ----------------------------------------------------------------------

    def move(self, player: Player, x: float, y: float, now: float) -> None:
        if player.retired or not player.connected or player.vent:
            return
        if self.phase not in ("lobby", "playing") or not (math.isfinite(x) and math.isfinite(y)):
            return
        ghost = self.phase == "playing" and not player.alive
        speed = SPEED * self.settings.player_speed * (1.3 if ghost else 1)
        player.budget = min(speed * 0.6, player.budget + speed * max(0, now - player.budget_at))
        player.budget_at = now
        distance = math.hypot(x - player.x, y - player.y)
        closed = self.closed(now)
        if self.map.walkable(player.x, player.y, closed, ghost) is False:
            closed = set()
        if distance > player.budget + 6 or not self.map.reachable(
            player.x, player.y, x, y, closed, ghost
        ):
            player.teleport += 1
            return
        player.budget -= distance
        if abs(x - player.x) > 0.3:
            player.facing = 1 if x > player.x else -1
        if distance > 0.3:
            player.moved_at = now
        player.x, player.y = x, y
        if player.active and not self.near(player, player.active["pos"], USE_RANGE + 25, now):
            self.close(player)

    # ----- tasks, consoles, sabotage fixes -------------------------------------------------

    def use(self, player: Player, target: str, now: float) -> None:
        if target == "emergency":
            self.report(player, "", now)
            return
        self.require_playing(player, living=False)
        if player.vent:
            raise RuleError("Leave the vent first.")
        if target in STATIONS:
            station = STATIONS[target]
            if player.role != "crew":
                raise RuleError("Impostors only pretend to do tasks.")
            task = next((t for t in player.tasks if t.station == target), None)
            if not task:
                raise RuleError("You have no task at this station right now.")
            if not self.near(player, station["pos"], USE_RANGE, now):
                raise RuleError("Move closer to the station.")
            player.active = {
                "type": "task", "id": target, "task": task.id, "kind": station["kind"],
                "pos": station["pos"], "started": now, "seed": secrets.randbits(32),
            }
            return
        console = CONSOLES.get(target)
        if not console:
            raise RuleError("Nothing to use here.")
        if not player.alive:
            raise RuleError("Ghosts cannot operate consoles.")
        if not self.near(player, console["pos"], USE_RANGE, now):
            raise RuleError("Move closer to the console.")
        kind = console["kind"]
        if "sabotage" in console:
            if not self.sabotage or self.sabotage["kind"] != console["sabotage"]:
                raise RuleError("Nothing needs fixing here.")
            if kind == "oxygen" and self.sabotage["fixed"].get(target):
                raise RuleError("This keypad is already reset.")
        elif kind in ("admin", "cams") and self.sabotage and self.sabotage["kind"] == "comms":
            raise RuleError("Comms are down. The console has no signal.")
        player.active = {
            "type": "fix" if "sabotage" in console else "console", "id": target, "kind": kind,
            "pos": console["pos"], "started": now, "seed": secrets.randbits(32),
        }

    def close(self, player: Player) -> None:
        if player.active and self.sabotage and self.sabotage["kind"] == "reactor":
            holders = self.sabotage["holders"]
            if holders.get(player.active["id"]) == player.id:
                del holders[player.active["id"]]
        player.active = None

    def complete(self, player: Player, target: str, now: float) -> None:
        self.require_playing(player, living=False)
        active = player.active
        if not active or active["id"] != target:
            raise RuleError("Open the task first.")
        if now - active["started"] < MIN_SECONDS.get(active["kind"], 1):
            raise RuleError("Not finished yet. Keep going.")
        if active["type"] == "task":
            task = next((t for t in player.tasks if t.id == active["task"]), None)
            if not task or task.station != target:
                raise RuleError("That task step is not yours.")
            task.step += 1
            player.active = None
            self.check_winner()
        elif active["type"] == "fix" and active["kind"] == "comms":
            self.clear_sabotage(now)
        else:
            raise RuleError("This panel is fixed by its controls.")

    def fix(self, player: Player, target: str, value: str, now: float) -> None:
        self.require_playing(player)
        active = player.active
        if not active or active["id"] != target or active["type"] != "fix" or not self.sabotage:
            raise RuleError("Open the panel first.")
        sabotage = self.sabotage
        if active["kind"] == "lights":
            if not value.isdigit() or not 0 <= int(value) < len(sabotage["switches"]):
                raise RuleError("Unknown switch.")
            sabotage["switches"][int(value)] = not sabotage["switches"][int(value)]
            if all(sabotage["switches"]):
                self.clear_sabotage(now)
        elif active["kind"] == "reactor":
            if value == "hold":
                sabotage["holders"][target] = player.id
            elif value == "release":
                sabotage["holders"].pop(target, None)
            if len(sabotage["holders"]) == 2:
                self.clear_sabotage(now)
        elif active["kind"] == "oxygen":
            if value != sabotage["code"]:
                raise RuleError("Wrong code. Check the posted note.")
            sabotage["fixed"][target] = True
            player.active = None
            if all(sabotage["fixed"].values()):
                self.clear_sabotage(now)

    def clear_sabotage(self, now: float) -> None:
        self.sabotage = None
        self.sab_ready = max(self.sab_ready, now + 10)
        for p in self.players.values():
            if p.active and p.active["type"] == "fix":
                p.active = None

    def sabotage_action(self, player: Player, target: str, now: float) -> None:
        self.require_playing(player, living=False)
        if player.role != "impostor":
            raise RuleError("Only impostors can sabotage.")
        if target.startswith("door:"):
            room = target[5:]
            if room not in DOOR_ROOMS:
                raise RuleError("That room has no doors.")
            if self.door_ready.get(room, 0) > now:
                raise RuleError("Those doors are recharging.")
            self.doors_until[room] = now + DOOR_SECONDS
            self.door_ready[room] = now + DOOR_COOLDOWN
            return
        if target not in ("lights", "reactor", "oxygen", "comms"):
            raise RuleError("Unknown sabotage.")
        if self.sabotage:
            raise RuleError("A sabotage is already in progress.")
        if now < self.sab_ready:
            raise RuleError("Sabotage is recharging.")
        sabotage: dict = {"kind": target, "started": now}
        if target == "lights":
            switches = [secrets.randbelow(2) == 1 for _ in range(5)]
            switches[secrets.randbelow(5)] = False
            sabotage["switches"] = switches
        elif target == "reactor":
            sabotage["holders"] = {}
        elif target == "oxygen":
            sabotage["code"] = "".join(str(secrets.randbelow(10)) for _ in range(5))
            sabotage["fixed"] = {"oxygen-a": False, "oxygen-b": False}
        if target in CRITICAL_SECONDS:
            sabotage["deadline"] = now + CRITICAL_SECONDS[target]
        self.sabotage = sabotage
        self.sab_ready = now + SABOTAGE_COOLDOWN
        for p in self.players.values():
            if p.active and p.active["kind"] in ("admin", "cams") and target == "comms":
                p.active = None

    # ----- impostor actions --------------------------------------------------------------

    def vent(self, player: Player, target: str, now: float) -> None:
        self.require_playing(player)
        if player.role != "impostor":
            raise RuleError("Only impostors fit in the vents.")
        if not player.vent:
            vent_id = target or min(
                VENTS, key=lambda v: math.dist((player.x, player.y), VENTS[v]["pos"])
            )
            if vent_id not in VENTS or not self.near(player, VENTS[vent_id]["pos"], VENT_RANGE,
                                                     now):
                raise RuleError("No vent in reach.")
            self.close(player)
            player.vent = vent_id
            player.place(*VENTS[vent_id]["pos"], now)
        elif not target:
            player.place(*VENTS[player.vent]["pos"], now)
            self.vent_pops.append((player.vent, now))
            player.vent = ""
            return
        elif target in VENTS[player.vent]["links"]:
            player.vent = target
            player.place(*VENTS[target]["pos"], now)
            return
        else:
            raise RuleError("Those vents are not connected.")
        self.vent_pops.append((player.vent, now))

    def kill(self, player: Player, target: str, now: float) -> None:
        self.require_playing(player)
        victim = self.players.get(target)
        if player.role != "impostor":
            raise RuleError("Only impostors can eliminate.")
        if player.vent:
            raise RuleError("Leave the vent first.")
        if now < player.kill_ready:
            raise RuleError("Elimination is cooling down.")
        if not victim or victim.role != "crew" or not victim.alive or victim.retired:
            raise RuleError("Choose a living crewmate.")
        if not self.near(player, (victim.x, victim.y),
                         KILL_DISTANCE[self.settings.kill_distance], now):
            raise RuleError("Target is too far away or behind a wall.")
        self.close(victim)
        victim.alive = False
        victim.killed_by = {"color": player.color, "hat": player.hat}
        victim.killed_at = now
        self.bodies.append(
            {"id": victim.id, "name": victim.name, "color": victim.color,
             "x": victim.x, "y": victim.y}
        )
        player.place(victim.x, victim.y, now)
        player.kill_ready = now + self.settings.kill_cooldown
        self.check_winner()

    # ----- meetings ----------------------------------------------------------------------

    def report(self, player: Player, target: str, now: float) -> None:
        self.require_playing(player)
        if player.vent:
            raise RuleError("Leave the vent first.")
        body = None
        if target:
            body = next((b for b in self.bodies if b["id"] == target), None)
            if not body or not self.near(player, (body["x"], body["y"]), REPORT_RANGE, now):
                raise RuleError("No reportable body in range.")
        else:
            if not self.near(player, EMERGENCY, USE_RANGE, now):
                raise RuleError("Go to the emergency button in the Mess Hall.")
            if player.emergencies_used >= self.settings.emergency_meetings:
                raise RuleError("You have no emergency meetings left.")
            if self.critical():
                raise RuleError("Emergency meetings are locked during a crisis.")
            if now < self.emergency_ready:
                raise RuleError("The emergency button is still recharging.")
            player.emergencies_used += 1
        self.phase = "meeting"
        self.meeting_at = now
        self.vote_open_at = now + SPLASH_SECONDS + self.settings.discussion_time
        self.vote_end_at = self.vote_open_at + self.settings.voting_time
        self.reveal_end_at = 0
        self.caller = player.id
        self.reported = {"name": body["name"], "color": body["color"]} if body else None
        self.known_dead |= {p.id for p in self.players.values() if not p.alive}
        self.bodies.clear()
        self.votes.clear()
        self.outcome = None
        self.doors_until.clear()
        if self.critical():
            self.clear_sabotage(now)
        self.taskbar_cached = self.taskbar()
        for p in self.players.values():
            self.close(p)
            p.vent = ""

    def meeting_stage(self, now: float) -> str:
        if self.reveal_end_at:
            return "reveal"
        if now < self.meeting_at + SPLASH_SECONDS:
            return "splash"
        return "discussion" if now < self.vote_open_at else "voting"

    def vote(self, player: Player, target: str, now: float) -> None:
        if self.phase != "meeting" or not player.alive or player.retired:
            raise RuleError("Only living players can vote during a meeting.")
        if self.meeting_stage(now) != "voting":
            raise RuleError("Voting has not opened yet.")
        if player.id in self.votes:
            raise RuleError("Your vote is already locked.")
        if target != "skip" and (target not in self.players or not self.players[target].alive):
            raise RuleError("Select a living player or skip.")
        self.votes[player.id] = target
        if all(p.id in self.votes for p in self.players.values() if p.alive and not p.retired):
            self.resolve(now)

    def resolve(self, now: float) -> None:
        tally: dict[str, int] = {}
        for voter, target in self.votes.items():
            if self.players[voter].alive:
                tally[target] = tally.get(target, 0) + 1
        top = max(tally.values(), default=0)
        leaders = [t for t, n in tally.items() if n == top]
        ejected = leaders[0] if len(leaders) == 1 and leaders[0] != "skip" else ""
        why = "" if ejected else "tie" if len(leaders) > 1 else "skip"
        self.outcome = {"ejected": ejected, "why": why}
        self.reveal_end_at = now + REVEAL_SECONDS

    def eject(self, now: float) -> None:
        outcome = self.outcome or {"ejected": "", "why": "skip"}
        self.phase, self.phase_end = "ejection", now + EJECT_SECONDS
        target = self.players.get(outcome["ejected"])
        if not target:
            reason = "Tie" if outcome["why"] == "tie" else "Skipped"
            self.ejection = {"id": "", "text": "No one was ejected.", "sub": f"({reason})"}
            self.phase_end = now + 4
            return
        target.alive = False
        self.known_dead.add(target.id)
        remaining = sum(
            p.role == "impostor" and p.alive and not p.retired for p in self.players.values()
        )
        if self.settings.confirm_ejects:
            text = (f"{target.name} was an impostor." if target.role == "impostor"
                    else f"{target.name} was not an impostor.")
            sub = (f"{remaining} impostor remains." if remaining == 1
                   else f"{remaining} impostors remain.")
        else:
            text, sub = f"{target.name} was ejected.", ""
        self.ejection = {"id": target.id, "name": target.name, "color": target.color,
                         "hat": target.hat, "text": text, "sub": sub}

    def resume(self, now: float) -> None:
        self.ejection = None
        if self.check_winner():
            return
        self.phase = "playing"
        self.spawn_all(now)
        self.emergency_ready = now + self.settings.emergency_cooldown
        self.sab_ready = max(self.sab_ready, now + 10)
        for p in self.players.values():
            p.kill_ready = now + self.settings.kill_cooldown

    # ----- chat --------------------------------------------------------------------------

    def say(self, player: Player, text: str, now: float) -> None:
        text = " ".join(text.split())
        if not text or len(text) > CHAT_LIMIT:
            raise RuleError(f"Messages must contain 1-{CHAT_LIMIT} characters.")
        if player.retired:
            raise RuleError("Your seat timed out.")
        in_match = self.phase not in ("lobby", "ended")
        ghost = in_match and not player.alive
        if in_match and not ghost and self.phase != "meeting":
            raise RuleError("Chat opens during meetings.")
        if now - player.last_chat < 1:
            raise RuleError("Wait one second between messages.")
        player.last_chat = now
        self.chat.append({"id": player.id, "name": player.name, "color": player.color,
                          "text": text, "ghost": ghost})
        self.chat = self.chat[-CHAT_HISTORY:]

    # ----- outcome -----------------------------------------------------------------------

    def check_winner(self) -> bool:
        if self.phase in ("lobby", "ended", "intro"):
            return False
        crew = [p for p in self.players.values() if p.role == "crew" and not p.retired]
        impostors = [p for p in self.players.values()
                     if p.role == "impostor" and p.alive and not p.retired]
        living_crew = [p for p in crew if p.alive]
        if not impostors:
            self.end("crew", "Every impostor is gone.")
        elif len(living_crew) <= len(impostors) and self.phase != "meeting":
            self.end("impostor", "The impostors outnumbered the crew.")
        elif crew and all(t.done for p in crew for t in p.tasks):
            self.end("crew", "The crew finished every task.")
        return bool(self.winner)

    def end(self, winner: str, reason: str) -> None:
        self.winner, self.reason = winner, reason
        self.phase = "ended"
        self.phase_end = 0
        self.sabotage = None
        for p in self.players.values():
            p.active, p.vent = None, ""

    # ----- clock -------------------------------------------------------------------------

    def tick(self, now: float, dt: float = 0) -> None:
        for player in list(self.players.values()):
            if not player.connected and now - player.disconnected_at > RECONNECT_SECONDS:
                if self.phase in ("lobby", "ended"):
                    del self.players[player.id]
                    if player.id == self.host:
                        self.host = next(iter(self.players), "")
                elif not player.retired:
                    player.alive, player.retired = False, True
                    self.known_dead.add(player.id)
                    self.close(player)
                    if self.phase == "meeting" and not self.reveal_end_at and all(
                        p.id in self.votes for p in self.players.values()
                        if p.alive and not p.retired
                    ):
                        self.resolve(now)
                    self.check_winner()
        if not self.players:
            return
        if self.phase == "lobby" and self.countdown_end:
            if len(self.players) < MIN_PLAYERS or not all(
                p.connected for p in self.players.values()
            ):
                self.countdown_end = 0
            elif now >= self.countdown_end:
                self.begin(now)
        elif self.phase == "intro" and now >= self.phase_end:
            self.phase = "playing"
        elif self.phase == "meeting":
            if not self.reveal_end_at and now >= self.vote_end_at:
                self.resolve(now)
            elif self.reveal_end_at and now >= self.reveal_end_at:
                self.eject(now)
        elif self.phase == "ejection" and now >= self.phase_end:
            self.resume(now)
        elif self.phase == "playing":
            self.vent_pops = [(v, t) for v, t in self.vent_pops if now - t < 1]
            if self.sabotage and self.sabotage.get("deadline", math.inf) <= now:
                kind = self.sabotage["kind"]
                self.end("impostor", "The fusion core melted down." if kind == "reactor"
                         else "The oxygen ran out.")
        elif self.phase == "ended":
            if not self.phase_end:
                self.phase_end = now + END_SECONDS
            elif now >= self.phase_end:
                self.reset(None, now)

    # ----- per-player view ---------------------------------------------------------------

    def snapshot(self, player: Player, now: float) -> dict:
        phase = self.phase
        in_match = phase not in ("lobby",)
        reveal = phase == "ended"
        ghost_view = in_match and not player.alive
        open_view = phase == "lobby" or ghost_view or reveal
        closed = self.closed(now)
        visual = self.settings.visual_tasks

        players = []
        if phase in ("lobby", "playing", "intro", "ended"):
            for p in self.players.values():
                if p.retired and p is not player:
                    continue
                if p is not player:
                    if p.vent:
                        continue
                    if not p.alive and not ghost_view and phase != "lobby":
                        continue
                    if not open_view and not self.sees(player, p.x, p.y, now):
                        continue
                players.append(p.public(now, visual))

        roster = []
        for p in self.players.values():
            if phase == "lobby" or ghost_view or p is player:
                alive = p.alive
            else:
                alive = p.id not in self.known_dead
            entry = {"id": p.id, "name": p.name, "color": p.color, "hat": p.hat,
                     "connected": p.connected, "alive": alive}
            if reveal or p is player or (
                player.role == "impostor" and p.role == "impostor" and in_match
            ):
                entry["role"] = p.role
            roster.append(entry)

        bodies = [
            b for b in self.bodies if open_view or self.sees(player, b["x"], b["y"], now)
        ] if phase == "playing" else []

        tasks = [
            {
                "id": t.id, "name": TASKS[t.id]["name"], "kind": TASKS[t.id]["kind"],
                "category": TASKS[t.id]["category"], "step": t.step, "steps": len(t.stations),
                "station": t.station, "done": t.done,
            }
            for t in player.tasks
        ]
        active = None
        if player.active:
            active = {k: player.active[k] for k in ("type", "id", "kind", "seed")}
            active["elapsed"] = round(now - player.active["started"], 2)
            task = next((t for t in player.tasks if t.id == player.active.get("task")), None)
            if task:
                active["task"] = task.id
                active["step"], active["steps"] = task.step, len(task.stations)

        sabotage = None
        if self.sabotage and phase in ("playing", "meeting"):
            s = self.sabotage
            sabotage = {"kind": s["kind"]}
            if "deadline" in s:
                sabotage["seconds"] = max(0, math.ceil(s["deadline"] - now))
            if s["kind"] == "lights":
                sabotage["switches"] = s["switches"]
            if s["kind"] == "reactor":
                sabotage["held"] = sorted(s["holders"])
            if s["kind"] == "oxygen":
                sabotage["fixed"] = [k for k, v in s["fixed"].items() if v]
                sabotage["code"] = s["code"]

        consoles = None
        if player.active and player.active["type"] == "console" and phase == "playing":
            kind = player.active["kind"]
            if kind == "admin":
                counts: dict[str, int] = {}
                for p in self.players.values():
                    if p.alive and not p.vent and not p.retired:
                        room = STATION.room_at(p.x, p.y)
                        if room:
                            counts[room] = counts.get(room, 0) + 1
                for b in self.bodies:
                    room = STATION.room_at(b["x"], b["y"])
                    if room:
                        counts[room] = counts.get(room, 0) + 1
                consoles = {"admin": counts}
            elif kind == "cams":
                feeds = []
                for cam in CAMERAS:
                    cx, cy = cam["pos"]
                    feeds.append({
                        "id": cam["id"],
                        "players": [
                            p.public(now, visual) for p in self.players.values()
                            if p.alive and not p.vent and not p.retired
                            and STATION.visible(cx, cy, p.x, p.y, CAMERA_RANGE, closed)
                        ],
                        "bodies": [b for b in self.bodies
                                   if STATION.visible(cx, cy, b["x"], b["y"], CAMERA_RANGE,
                                                      closed)],
                    })
                consoles = {"cams": feeds}
            elif kind == "vitals":
                consoles = {"vitals": [
                    {"id": p.id, "name": p.name, "color": p.color,
                     "status": "away" if not p.connected or p.retired
                     else "alive" if p.alive else "dead"}
                    for p in self.players.values()
                ]}

        meeting = None
        if phase == "meeting" or (phase == "ejection" and self.outcome):
            stage = self.meeting_stage(now) if phase == "meeting" else "reveal"
            ends = {"splash": self.meeting_at + SPLASH_SECONDS, "discussion": self.vote_open_at,
                    "voting": self.vote_end_at, "reveal": self.reveal_end_at}[stage]
            meeting = {
                "stage": stage,
                "seconds": max(0, math.ceil(ends - now)),
                "caller": self.caller,
                "reported": self.reported,
                "voted": list(self.votes),
                "mine": self.votes.get(player.id, ""),
            }
            if stage == "reveal":
                tally: dict[str, list[str]] = {}
                for voter, target in self.votes.items():
                    tally.setdefault(target, []).append(
                        "anonymous" if self.settings.anonymous_votes else voter
                    )
                meeting["tally"] = tally

        me = player.public(now, visual)
        me.update({
            "role": player.role,
            "alive": player.alive,
            "retired": player.retired,
            "teleport": player.teleport,
            "tasks": tasks,
            "active": active,
            "vent": player.vent,
            "ventLinks": VENTS[player.vent]["links"] if player.vent else [],
            "cooldown": max(0, math.ceil(player.kill_ready - now)),
            "emergencies": max(0, self.settings.emergency_meetings - player.emergencies_used),
            "emergencyWait": max(0, math.ceil(self.emergency_ready - now)),
            "vision": round(self.vision(player)),
            "death": (
                {**player.killed_by, "ago": round(now - player.killed_at, 2)}
                if player.killed_by and now - player.killed_at < 5 else None
            ),
        })
        if player.role == "impostor" and in_match:
            me["sabotageWait"] = max(0, math.ceil(self.sab_ready - now))
            me["doorWait"] = {room: max(0, math.ceil(self.door_ready.get(room, 0) - now))
                              for room in DOOR_ROOMS}

        if self.settings.task_bar == "never":
            bar = None
        elif self.settings.task_bar == "meetings" and phase == "playing":
            bar = round(self.taskbar_cached, 3)
        else:
            bar = round(self.taskbar(), 3)

        pops = [{"vent": v, "ago": round(now - t, 2)} for v, t in self.vent_pops
                if phase == "playing" and (open_view or self.sees(player, *VENTS[v]["pos"], now))]

        return {
            "type": "state",
            "code": self.code,
            "phase": phase,
            "host": self.host,
            "public": self.public,
            "round": self.round,
            "settings": asdict(self.settings),
            "impostorCap": impostor_cap(len(self.players)),
            "countdown": max(0, math.ceil(self.countdown_end - now)) if self.countdown_end else 0,
            "phaseSeconds": max(0, math.ceil(self.phase_end - now)) if self.phase_end else 0,
            "self": me,
            "players": players,
            "roster": roster,
            "bodies": bodies,
            "taskbar": bar,
            "sabotage": sabotage,
            "doors": sorted(closed) if phase == "playing" else [],
            "vents": pops,
            "camsLive": any(p.active and p.active["kind"] == "cams" for p in self.players.values()),
            "consoles": consoles,
            "meeting": meeting,
            "ejection": self.ejection if phase == "ejection" else None,
            "chat": [m for m in self.chat if not m["ghost"] or ghost_view or reveal],
            "winner": self.winner,
            "reason": self.reason,
        }

    def summary(self) -> dict:
        host = self.players.get(self.host)
        return {
            "code": self.code,
            "host": host.name if host else "",
            "players": len(self.players),
            "max": MAX_PLAYERS,
            "impostors": min(self.settings.impostors, impostor_cap(max(len(self.players), 4))),
        }
