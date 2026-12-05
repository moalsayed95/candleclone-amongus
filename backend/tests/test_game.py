import json

import pytest
from backend.game import Room, RuleError
from backend.world import CONSOLES, EMERGENCY, STATION, STATIONS, VENTS


def test_map_is_connected_and_blocks_sight_through_walls():
    mess_x, mess_y = EMERGENCY
    assert STATION.walkable(mess_x, mess_y)
    assert not STATION.walkable(20, 20)
    # Mess Hall and Upper Thrusters are separated by solid hull except for the corridor.
    assert not STATION.line_of_sight(mess_x, 120, 400, 120)
    assert STATION.line_of_sight(mess_x - 100, mess_y, mess_x + 100, mess_y)


def test_lobby_join_customize_and_settings_are_validated():
    room = Room("TESTS")
    a = room.join("Nova", "#ff755f")
    b = room.join("Moss", "#ff755f")
    assert a.color != b.color
    with pytest.raises(RuleError, match="color"):
        room.customize(b, a.color, "", "")
    room.customize(b, "", "crown", "drone")
    assert (b.hat, b.pet) == ("crown", "drone")
    with pytest.raises(RuleError, match="host"):
        room.configure(b, {"impostors": 2})
    room.configure(a, {"impostors": 2, "anonymous_votes": True, "kill_distance": "long"})
    assert room.settings.impostors == 2 and room.settings.anonymous_votes
    with pytest.raises(RuleError):
        room.configure(a, {"kill_cooldown": 999})
    with pytest.raises(RuleError):
        room.configure(a, {"confirm_ejects": 1})


def test_reconnect_with_token_keeps_the_seat():
    room = Room("TESTS")
    a = room.join("Nova", "")
    room.disconnect(a, 10)
    assert room.join("", "", a.token) is a


def launch(count=4, impostors=1, **settings):
    room = Room("ROUND")
    players = [room.join(f"P{i}", "") for i in range(count)]
    room.configure(players[0], {"impostors": impostors, **settings})
    room.start(players[0], 100)
    room.tick(105.1)
    assert room.phase == "intro"
    room.tick(111.2)
    assert room.phase == "playing"
    return room, players


@pytest.fixture
def match():
    room, players = launch()
    impostor = next(p for p in players if p.role == "impostor")
    crew = [p for p in players if p.role == "crew"]
    for p in players:
        p.place(*EMERGENCY, 111)
    room.emergency_ready = 0
    return room, impostor, crew


def test_launch_assigns_roles_tasks_and_caps_impostors():
    room, players = launch(count=6, impostors=3)
    assert sum(p.role == "impostor" for p in players) == 1  # cap for six players
    room, players = launch(count=9, impostors=3)
    impostors = [p for p in players if p.role == "impostor"]
    assert len(impostors) == 3
    crew = [p for p in players if p.role == "crew"]
    assert all(len(p.tasks) == 4 for p in players)  # 1 common, 1 long, 2 short
    commons = {next(t.id for t in p.tasks if t.id in ("conduits", "badge")) for p in crew}
    assert len(commons) == 1
    view = room.snapshot(impostors[0], 112)
    assert sum(r.get("role") == "impostor" for r in view["roster"]) == 3
    crew_view = room.snapshot(crew[0], 112)
    assert [r for r in crew_view["roster"] if "role" in r] == [
        r for r in crew_view["roster"] if r["id"] == crew[0].id
    ]


def test_movement_is_speed_and_wall_checked(match):
    room, imp, crew = match
    p = crew[0]
    x, y = p.x, p.y
    room.move(p, x + 500, y, 111.1)
    assert (p.x, p.y) == (x, y)
    teleports = p.teleport
    room.move(p, x + 15, y, 111.2)
    assert p.x == x + 15 and p.teleport == teleports
    p.place(1000, 100, 112)
    room.move(p, 1000, 60, 113)
    assert p.y == 100  # hull above the Mess Hall


def test_unseen_players_and_roles_are_not_broadcast(match):
    room, imp, crew = match
    imp.place(*VENTS["v-core"]["pos"], 112)
    view = room.snapshot(crew[0], 112)
    assert imp.id not in [p["id"] for p in view["players"]]
    assert all("x" not in p for p in view["roster"])
    assert imp.token not in json.dumps(view)


def test_kill_teleports_killer_and_hides_death_until_meeting(match):
    room, imp, crew = match
    with pytest.raises(RuleError, match="cooling"):
        room.kill(imp, crew[0].id, 112)
    crew[0].place(EMERGENCY[0] + 60, EMERGENCY[1], 121)
    crew[2].place(*STATIONS["data-cargo"]["pos"], 121)
    room.kill(imp, crew[0].id, 122)
    assert not crew[0].alive and (imp.x, imp.y) == (crew[0].x, crew[0].y)
    assert room.snapshot(crew[0], 122.5)["self"]["death"]["color"] == imp.color
    far = room.snapshot(crew[2], 123)
    assert far["bodies"] == []
    assert next(r for r in far["roster"] if r["id"] == crew[0].id)["alive"]
    with pytest.raises(RuleError, match="Ghosts"):
        room.report(crew[0], crew[0].id, 123)
    room.report(crew[1], crew[0].id, 124)
    assert room.phase == "meeting" and room.bodies == []
    view = room.snapshot(crew[2], 124)
    assert not next(r for r in view["roster"] if r["id"] == crew[0].id)["alive"]


def test_ghosts_walk_through_walls_and_chat_privately(match):
    room, imp, crew = match
    crew[0].place(EMERGENCY[0] + 60, EMERGENCY[1], 121)
    room.kill(imp, crew[0].id, 122)
    ghost = crew[0]
    ghost.place(1000, 100, 123)
    room.move(ghost, 1000, 70, 124)
    assert ghost.y == 70
    room.say(ghost, "boo", 125)
    assert room.snapshot(crew[1], 125)["chat"] == []
    assert room.snapshot(ghost, 125)["chat"][0]["ghost"]
    with pytest.raises(RuleError, match="meetings"):
        room.say(crew[1], "hello", 125)
    assert ghost.id not in [p["id"] for p in room.snapshot(crew[1], 125)["players"]]


def test_multi_step_task_order_distance_and_minimum_time(match):
    room, imp, crew = match
    p = crew[0]
    task = p.tasks[0]
    first = task.stations[0]
    with pytest.raises(RuleError, match="closer"):
        room.use(p, first, 112)
    p.place(*STATIONS[first]["pos"], 112)
    room.use(p, first, 112)
    with pytest.raises(RuleError, match="Not finished"):
        room.complete(p, first, 112.2)
    room.complete(p, first, 120)
    assert task.step == 1
    with pytest.raises(RuleError, match="pretend"):
        imp.place(*STATIONS[first]["pos"], 120)
        room.use(imp, first, 120)


def test_finishing_every_task_wins_for_crew(match):
    room, _, crew = match
    for p in crew:
        for t in p.tasks:
            t.step = len(t.stations)
    p = crew[0]
    t = p.tasks[0]
    t.step -= 1
    p.place(*STATIONS[t.station]["pos"], 112)
    room.use(p, t.station, 112)
    room.complete(p, t.station, 125)
    assert room.winner == "crew"


def test_vents_hide_impostor_and_move_along_links(match):
    room, imp, crew = match
    with pytest.raises(RuleError, match="vent"):
        room.vent(imp, "", 112)
    imp.place(*VENTS["v-mess"]["pos"], 112)
    room.vent(imp, "", 112)
    assert imp.vent == "v-mess"
    assert imp.id not in [p["id"] for p in room.snapshot(crew[0], 112)["players"]]
    with pytest.raises(RuleError, match="connected"):
        room.vent(imp, "v-cargo", 113)
    room.vent(imp, "v-infirmary", 113)
    room.vent(imp, "", 114)
    assert not imp.vent and (imp.x, imp.y) == VENTS["v-infirmary"]["pos"]
    with pytest.raises(RuleError, match="Only impostors"):
        room.vent(crew[0], "", 114)


def test_lights_sabotage_shrinks_crew_vision_and_switches_fix_it(match):
    room, imp, crew = match
    full = room.vision(crew[0])
    with pytest.raises(RuleError, match="recharging"):
        room.sabotage_action(imp, "lights", 112)
    room.sabotage_action(imp, "lights", 130)
    assert room.vision(crew[0]) < full / 3 and room.vision(imp) > full
    p = crew[0]
    p.place(*CONSOLES["lights"]["pos"], 131)
    room.use(p, "lights", 131)
    for i, on in enumerate(list(room.sabotage["switches"])):
        if not on:
            room.fix(p, "lights", str(i), 132)
    assert room.sabotage is None


def test_reactor_needs_two_hands_or_impostors_win(match):
    room, imp, crew = match
    room.sabotage_action(imp, "reactor", 130)
    with pytest.raises(RuleError, match="crisis"):
        room.report(crew[0], "", 131)
    a, b = crew[0], crew[1]
    a.place(*CONSOLES["reactor-a"]["pos"], 131)
    b.place(*CONSOLES["reactor-b"]["pos"], 131)
    room.use(a, "reactor-a", 131)
    room.use(b, "reactor-b", 131)
    room.fix(a, "reactor-a", "hold", 132)
    room.close(a)
    room.fix(b, "reactor-b", "hold", 133)
    assert room.sabotage
    room.use(a, "reactor-a", 133)
    room.fix(a, "reactor-a", "hold", 134)
    assert room.sabotage is None
    room.sab_ready = 0
    room.sabotage_action(imp, "oxygen", 200)
    room.tick(241)
    assert room.winner == "impostor" and "oxygen" in room.reason


def test_doors_block_movement_and_comms_disable_admin(match):
    room, imp, crew = match
    room.sabotage_action(imp, "door:security", 130)
    door = next(d for d in STATION.doors if d["room"] == "security")
    assert STATION.solid(door["rect"][0], door["rect"][1], room.closed(131))
    assert not room.closed(141)
    room.sab_ready = 0
    room.sabotage_action(imp, "comms", 142)
    p = crew[0]
    p.place(*CONSOLES["admin"]["pos"], 143)
    with pytest.raises(RuleError, match="Comms"):
        room.use(p, "admin", 143)


def test_admin_cams_and_vitals_report_only_while_in_use(match):
    room, imp, crew = match
    p = crew[0]
    assert room.snapshot(p, 112)["consoles"] is None
    p.place(*CONSOLES["admin"]["pos"], 112)
    room.use(p, "admin", 112)
    assert room.snapshot(p, 112)["consoles"]["admin"]["ops"] == 1
    p.place(*CONSOLES["cams"]["pos"], 113)
    room.use(p, "cams", 113)
    assert len(room.snapshot(p, 113)["consoles"]["cams"]) == 4
    assert room.snapshot(crew[1], 113)["camsLive"]


def test_meeting_flow_reveal_and_confirmed_ejection(match):
    room, imp, crew = match
    room.report(crew[0], "", 112)
    assert room.snapshot(crew[0], 112)["meeting"]["stage"] == "splash"
    with pytest.raises(RuleError, match="opened"):
        room.vote(crew[0], imp.id, 114)
    room.vote(crew[0], imp.id, 131)
    with pytest.raises(RuleError, match="locked"):
        room.vote(crew[0], "skip", 132)
    view = room.snapshot(crew[1], 132)
    assert view["meeting"]["voted"] == [crew[0].id] and "tally" not in view["meeting"]
    for p in [crew[1], crew[2], imp]:
        room.vote(p, imp.id, 133)
    tally = room.snapshot(crew[1], 133)["meeting"]["tally"]
    assert len(tally[imp.id]) == 4
    room.tick(138.1)
    assert room.phase == "ejection" and "was an impostor" in room.ejection["text"]
    room.tick(145.2)
    assert room.phase == "ended" and room.winner == "crew"
    room.tick(146)
    room.tick(158.5)
    assert room.phase == "lobby" and all(p.role == "unassigned" for p in room.players.values())


@pytest.mark.parametrize("votes,why", [([], "Skipped"), (["skip"] * 4, "Skipped"),
                                       (["a", "a", "b", "b"], "Tie")])
def test_skip_tie_and_no_votes_eject_nobody(match, votes, why):
    room, imp, crew = match
    players = list(room.players.values())
    room.report(crew[0], "", 112)
    targets = {"a": players[0].id, "b": players[1].id, "skip": "skip"}
    for player, vote in zip(players, votes):
        room.vote(player, targets[vote], 131)
    now = 131.0
    while room.phase != "ejection":
        now += 1
        room.tick(now)
    assert room.ejection["sub"] == f"({why})"
    assert all(p.alive for p in players)
    room.tick(now + 5)
    assert room.phase == "playing"


def test_anonymous_votes_hide_voters():
    room, players = launch(anonymous_votes=True, discussion_time=0)
    p = next(p for p in players if p.role == "crew")
    p.place(*EMERGENCY, 112)
    room.report(p, "", 128)
    room.vote(p, "skip", 132)
    for other in players:
        if other is not p:
            room.vote(other, "skip", 132)
    assert room.snapshot(p, 132)["meeting"]["tally"]["skip"] == ["anonymous"] * 4


def test_impostor_parity_and_disconnect_forfeit(match):
    room, imp, crew = match
    room.disconnect(imp, 111)
    room.tick(160)
    assert not room.winner
    room.tick(172)
    assert room.winner == "crew"


def test_chat_rate_limit_and_length(match):
    room, _, crew = match
    room.report(crew[0], "", 112)
    room.say(crew[0], "I was in navigation", 113)
    with pytest.raises(RuleError, match="one second"):
        room.say(crew[0], "Trust me", 113.5)
    with pytest.raises(RuleError, match="1-120"):
        room.say(crew[1], "x" * 121, 115)
    assert len(room.chat) == 1
