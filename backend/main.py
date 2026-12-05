import asyncio
import contextlib
import logging
import secrets
import string
import time
from contextlib import asynccontextmanager
from dataclasses import dataclass
from pathlib import Path
from urllib.parse import urlsplit

from fastapi import FastAPI, WebSocket, WebSocketDisconnect
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, ValidationError

from .game import Room, RuleError
from .world import COLORS, world_data

log = logging.getLogger("orbital")
rooms: dict[str, Room] = {}
peers: dict[str, asyncio.Queue] = {}


class Join(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True, extra="forbid")
    name: str = Field(min_length=1, max_length=16, pattern=r"^[A-Za-z0-9 _-]+$")
    room: str = Field(default="", max_length=5, pattern=r"^[A-Za-z]*$")
    color: str = Field(default=COLORS[0], max_length=7)
    token: str = Field(default="", max_length=64)


class Command(BaseModel):
    model_config = ConfigDict(extra="forbid")
    type: str = Field(max_length=20)
    x: float = Field(default=0, ge=0, le=4000, allow_inf_nan=False)
    y: float = Field(default=0, ge=0, le=4000, allow_inf_nan=False)
    target: str = Field(default="", max_length=24)
    text: str = Field(default="", max_length=180)
    value: str = Field(default="", max_length=8)
    flag: bool = False
    color: str = Field(default="", max_length=7)
    hat: str = Field(default="", max_length=12)
    pet: str = Field(default="", max_length=12)
    settings: dict[str, bool | int | float | str] = Field(default_factory=dict, max_length=20)


def dispatch(room: Room, player, cmd: Command, now: float) -> None:
    match cmd.type:
        case "move":
            room.move(player, cmd.x, cmd.y, now)
        case "start":
            room.start(player, now)
        case "settings":
            room.configure(player, cmd.settings)
        case "public":
            room.set_public(player, cmd.flag)
        case "look":
            room.customize(player, cmd.color, cmd.hat, cmd.pet)
        case "chat":
            room.say(player, cmd.text, now)
        case "use":
            room.use(player, cmd.target, now)
        case "close":
            room.close(player)
        case "complete":
            room.complete(player, cmd.target, now)
        case "fix":
            room.fix(player, cmd.target, cmd.value, now)
        case "sabotage":
            room.sabotage_action(player, cmd.target, now)
        case "vent":
            room.vent(player, cmd.target, now)
        case "kill":
            room.kill(player, cmd.target, now)
        case "report":
            room.report(player, cmd.target, now)
        case "vote":
            room.vote(player, cmd.target, now)
        case "reset":
            room.reset(player, now)
        case _:
            raise RuleError("Unknown action.")


@dataclass(frozen=True)
class Close:
    """Terminal queue item: the sender closes the socket with this code and reason."""

    code: int
    reason: str


SLOW_CLIENT = Close(1013, "Client cannot keep up with updates.")
MATCH_FAILED = Close(4001, "This match hit a server error and was closed.")


def hang_up(player_id: str, signal: Close) -> None:
    queue = peers.pop(player_id, None)
    if queue is None:
        return
    # Drop pending updates so the close is delivered next instead of waiting behind them.
    while not queue.empty():
        queue.get_nowait()
    queue.put_nowait(signal)


def enqueue(player_id: str, message: dict) -> None:
    queue = peers.get(player_id)
    if queue is not None:
        if queue.full():
            log.warning("Disconnecting slow consumer %s", player_id)
            hang_up(player_id, SLOW_CLIENT)
        else:
            queue.put_nowait(message)


def step(now: float, dt: float) -> None:
    """Advance every room once. A room that fails is closed; the others keep running."""
    for code, room in list(rooms.items()):
        try:
            room.tick(now, dt)
            if not room.players:
                rooms.pop(code)
            for player in room.players.values():
                if player.connected:
                    enqueue(player.id, room.snapshot(player, now))
        except Exception:
            log.exception("Room %s failed and was closed", code)
            rooms.pop(code, None)
            for player in room.players.values():
                hang_up(player.id, MATCH_FAILED)


async def clock() -> None:
    last = time.monotonic()
    while True:
        await asyncio.sleep(0.05)
        now = time.monotonic()
        step(now, now - last)
        last = now


@asynccontextmanager
async def lifespan(app: FastAPI):
    ticker = asyncio.create_task(clock())
    yield
    ticker.cancel()
    with contextlib.suppress(asyncio.CancelledError):
        await ticker


app = FastAPI(title="Orbital Alibi", lifespan=lifespan)


@app.get("/health")
def health():
    return {"status": "ok", "rooms": len(rooms), "mode": "local-lan"}


@app.get("/rooms")
def public_rooms():
    return [
        room.summary() for room in rooms.values()
        if room.public and room.phase == "lobby" and room.players
    ][:30]


@app.websocket("/ws")
async def socket(ws: WebSocket):
    origin = ws.headers.get("origin")
    if origin and urlsplit(origin).netloc != ws.headers.get("host"):
        await ws.close(code=1008, reason="Open the game from this server's own address.")
        return
    await ws.accept()
    room = None
    player = None
    workers: list[asyncio.Task] = []
    try:
        raw = await asyncio.wait_for(ws.receive_text(), 10)
        if len(raw) > 1024:
            raise RuleError("Join message too large.")
        request = Join.model_validate_json(raw)
        if request.room:
            room = rooms.get(request.room.upper())
            if room is None:
                raise RuleError("Room not found. Check the code or create a new room.")
        else:
            if len(rooms) >= 64:
                raise RuleError("Server is full. Try again after a room closes.")
            code = "".join(secrets.choice(string.ascii_uppercase) for _ in range(5))
            while code in rooms:
                code = "".join(secrets.choice(string.ascii_uppercase) for _ in range(5))
            room = rooms[code] = Room(code)
        player = room.join(request.name, request.color, request.token, time.monotonic())
        queue: asyncio.Queue = asyncio.Queue(maxsize=32)
        peers[player.id] = queue
        await ws.send_json(
            {
                "type": "welcome",
                "id": player.id,
                "token": player.token,
                "code": room.code,
                "world": world_data(),
            }
        )

        async def send():
            while True:
                message = await queue.get()
                if isinstance(message, Close):
                    await ws.close(code=message.code, reason=message.reason)
                    return
                await asyncio.wait_for(ws.send_json(message), 2)

        async def receive():
            window, count = time.monotonic(), 0
            while True:
                raw = await ws.receive_text()
                now = time.monotonic()
                if now - window >= 1:
                    window, count = now, 0
                count += 1
                if count > 80:
                    await ws.close(code=1008, reason="Too many commands.")
                    return
                try:
                    if len(raw) > 1024:
                        raise RuleError("Message too large.")
                    dispatch(room, player, Command.model_validate_json(raw), now)
                except (ValidationError, RuleError) as error:
                    enqueue(
                        player.id,
                        {
                            "type": "error",
                            "message": "Invalid command."
                            if isinstance(error, ValidationError)
                            else str(error),
                        },
                    )

        workers = [asyncio.create_task(send()), asyncio.create_task(receive())]
        done, _ = await asyncio.wait(workers, return_when=asyncio.FIRST_COMPLETED)
        for worker in done:
            worker.result()
    except (ValidationError, RuleError) as error:
        await ws.send_json(
            {
                "type": "error",
                "message": "Use a 1-16 character callsign (letters, numbers, spaces)."
                if isinstance(error, ValidationError)
                else str(error),
            }
        )
        await ws.close(code=1008)
    except WebSocketDisconnect:
        log.info("Client disconnected")
    except asyncio.CancelledError:
        log.info("WebSocket handler cancelled during shutdown")
    except (TimeoutError, ConnectionError):
        log.warning("WebSocket timed out or lost transport")
        with contextlib.suppress(WebSocketDisconnect, RuntimeError):
            await ws.close(code=1013)
    finally:
        if room and player:
            peers.pop(player.id, None)
            room.disconnect(player, time.monotonic())
        for worker in workers:
            worker.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await asyncio.gather(*workers, return_exceptions=True)


dist = Path(__file__).resolve().parents[1] / "frontend" / "dist"
if dist.exists():
    app.mount("/", StaticFiles(directory=dist, html=True), name="frontend")
