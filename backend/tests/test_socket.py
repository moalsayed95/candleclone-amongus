import asyncio
import contextlib
import time

import pytest
from backend.game import Room
from backend.main import MATCH_FAILED, app, clock, peers, rooms
from backend.world import COLORS
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect


@pytest.fixture
def client():
    rooms.clear()
    peers.clear()
    with TestClient(app) as client:
        yield client
    rooms.clear()
    peers.clear()


def test_room_join_and_invalid_movement_are_explicit(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"name": "Nova"})
        welcome = ws.receive_json()
        assert welcome["type"] == "welcome"
        ws.send_json({"type": "move", "dx": 999, "dy": 0})
        while (message := ws.receive_json())["type"] != "error":
            assert message["type"] == "state"
        assert message["message"] == "Invalid command."


def test_unknown_room_reports_error(client):
    with client.websocket_connect("/ws") as ws:
        ws.send_json({"name": "Nova", "room": "XXXXX"})
        assert ws.receive_json()["type"] == "error"


def test_foreign_website_cannot_connect_to_local_game(client):
    with pytest.raises(WebSocketDisconnect):
        with client.websocket_connect("/ws", headers={"origin": "https://unrelated.example"}):
            pass


def test_matching_browser_origin_is_accepted(client):
    with client.websocket_connect("/ws", headers={"origin": "http://testserver"}) as ws:
        ws.send_json({"name": "Nova"})
        assert ws.receive_json()["type"] == "welcome"


def test_a_failing_room_is_closed_and_every_other_room_keeps_running(monkeypatch):
    rooms.clear()
    peers.clear()
    broken, healthy = Room("BROKE"), Room("FINEE")
    # The broken room is ticked first, so a crash there would starve the healthy one.
    rooms.update({broken.code: broken, healthy.code: healthy})

    def simulated_rule_bug(now, dt=0):
        raise RuntimeError("simulated rule bug")

    monkeypatch.setattr(broken, "tick", simulated_rule_bug)

    async def run_clock():
        queues = {}
        for room, name in ((broken, "Nova"), (healthy, "Moss")):
            player = room.join(name, COLORS[0], "", time.monotonic())
            queues[name] = peers[player.id] = asyncio.Queue(maxsize=32)
        ticker = asyncio.create_task(clock())
        await asyncio.sleep(0.4)
        ticker.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await ticker
        return queues

    queues = asyncio.run(run_clock())
    try:
        assert queues["Moss"].qsize() >= 4, "healthy room stopped receiving updates"
        assert healthy.code in rooms and broken.code not in rooms
        assert queues["Nova"].get_nowait() == MATCH_FAILED and MATCH_FAILED.code == 4001
        assert queues["Nova"].empty()
    finally:
        rooms.clear()
        peers.clear()
