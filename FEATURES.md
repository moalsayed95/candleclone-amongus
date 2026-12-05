# Feature map

Every player-facing feature, named the way we talk about it, with what currently proves it works. Check the affected rows after each change and update the "Verified by" column. Keep "not verified" honest.

Checks: `pytest <name>` = `uv run --project backend pytest backend/tests -q -k <name>`; `geometry` = `npm --prefix frontend test`; `smoke` = `node scripts/smoke.mjs` against a running server; `screenshot` = manual browser check (date).

## Landing page
| Feature | Where | Verified by |
| --- | --- | --- |
| Callsign, suit color, host or join by code | `App.tsx` | smoke; screenshot 2026-12-04 |
| Public lobby list | `App.tsx`, `GET /rooms` | smoke |
| Resume room after refresh | `seat.ts`, `App.tsx` | screenshot 2026-12-03 |
| Only this server's own pages may connect | `main.py` | pytest `test_foreign_website_cannot_connect_to_local_game` |

## Lobby (departure shuttle)
| Feature | Where | Verified by |
| --- | --- | --- |
| Walk around the shuttle | `Game.tsx`, `world.py` LOBBY | geometry; screenshot 2026-12-04 |
| Room code chip, Public/Private toggle | `Lobby.tsx` | smoke |
| Customize: color, hat, pet | `Lobby.tsx` | pytest `test_lobby_join_customize_and_settings_are_validated`; screenshot 2026-12-04 (desktop + phone) |
| Host settings panel (17 settings) | `Lobby.tsx`, `game.py` Settings | pytest `test_lobby_join_customize_and_settings_are_validated`; screenshot 2026-12-03 |
| Lobby chat | `Chat.tsx` | not verified directly |
| Start, 5-second countdown, cancel | `Lobby.tsx`, `game.py` | smoke |

## Round start
| Feature | Where | Verified by |
| --- | --- | --- |
| Role reveal (crew lineup / impostor team) | `Cinematics.tsx` Intro | screenshot 2026-12-04 |
| Impostor count capped by player count | `game.py` | pytest `test_launch_assigns_roles_tasks_and_caps_impostors` |
| Random tasks, shared common task, impostor fake tasks | `game.py` begin | pytest `test_launch_assigns_roles_tasks_and_caps_impostors` |

## Playing on the station
| Feature | Where | Verified by |
| --- | --- | --- |
| Camera follows you; instant local movement | `Game.tsx` | screenshot 2026-12-04 |
| Server rejects impossible moves; accepts every legal slide | `world.py` reachable | pytest `test_movement_is_speed_and_wall_checked`, `test_server_accepts_every_move_the_browser_can_make`; smoke |
| Browser and server collision/sight agree | `geometry.ts`, `world.py` | geometry; pytest `test_shared_cases_match_the_python_model` |
| Shadows: walls block vision; map stays dimly visible outside it | `render.ts` drawShadow, `game.py` sees | pytest `test_unseen_players_and_roles_are_not_broadcast`; screenshot 2026-12-04 (mess hall, doorway, phone) |
| Task list, task bar, yellow arrows | `Hud.tsx` TaskPanel, `render.ts` | screenshot 2026-12-04 (desktop + phone) |
| Settings menu (gear): return, sound, rules, leave, key list | `Hud.tsx` TopRight | screenshot 2026-12-04 |
| Map (Tab) | `Hud.tsx` MapOverlay, `StationMap.tsx` | screenshot 2026-12-04 |
| Task mini-games (12 kinds) | `tasks/` | Align: completed in-game 2026-12-03. Wires: opened in-game 2026-12-04 (not completed). Other 10: automated preview only. Timed ones (data relay ~6s) not verified at full frame rate |
| Multi-step tasks, step order, minimum time | `game.py` complete | pytest `test_multi_step_task_order_distance_and_minimum_time` |
| Bio scan visible to others | `render.ts` scanning | not verified visually |
| Admin map, cameras, vitals | `Consoles.tsx`, `game.py` | pytest `test_admin_cams_and_vitals_report_only_while_in_use`; not verified visually |
| Emergency button | `Game.tsx`, `game.py` report | pytest `test_meeting_flow_reveal_and_confirmed_ejection` |

## Impostor
| Feature | Where | Verified by |
| --- | --- | --- |
| Kill: range, cooldown, jump onto victim, victim's kill animation | `game.py` kill, `Cinematics.tsx` KillFlash | pytest `test_kill_teleports_killer_and_hides_death_until_meeting`; smoke; screenshot 2026-12-03 |
| Vents and linked vent arrows | `game.py` vent, `Hud.tsx` VentArrows | pytest `test_vents_hide_impostor_and_move_along_links`; arrows not verified visually |
| Sabotage map (X) | `Hud.tsx` MapOverlay | screenshot 2026-12-03 |
| Lights sabotage and switch fix | `game.py`, `tasks/Lights.tsx` | pytest `test_lights_sabotage_shrinks_crew_vision_and_switches_fix_it`; screenshot 2026-12-04 |
| Fusion core: two hands or meltdown | `game.py`, `tasks/Reactor.tsx` | pytest `test_reactor_needs_two_hands_or_impostors_win` |
| Oxygen: two keypads with posted code | `game.py`, `tasks/Oxygen.tsx` | pytest `test_reactor_needs_two_hands_or_impostors_win` (timeout path only) |
| Comms: hides tasks, blocks admin/cams | `game.py`, `tasks/Comms.tsx` | pytest `test_doors_block_movement_and_comms_disable_admin` |
| Doors close for 10s | `game.py` | pytest `test_doors_block_movement_and_comms_disable_admin` |

## Meetings
| Feature | Where | Verified by |
| --- | --- | --- |
| Report body / emergency splash | `Cinematics.tsx` Splash | smoke; screenshot 2026-12-03 |
| Discussion then voting timers | `Meeting.tsx`, `game.py` | pytest `test_meeting_flow_reveal_and_confirmed_ejection`; smoke |
| Voting tablet: portraits, voted badges, confirm, skip | `Meeting.tsx` | screenshot 2026-12-04 (desktop + phone, discussion stage) |
| Vote reveal (optionally anonymous) | `Meeting.tsx`, `game.py` resolve | pytest `test_anonymous_votes_hide_voters`; smoke |
| Ties and skips eject nobody | `game.py` | pytest `test_skip_tie_and_no_votes_eject_nobody` |
| Meeting chat with rate limit | `Chat.tsx`, `game.py` say | pytest `test_chat_rate_limit_and_length`; smoke |
| Ejection scene with confirm-ejects text | `Cinematics.tsx` Ejection | smoke; screenshot 2026-12-03 |

## Ghosts, ending, connection
| Feature | Where | Verified by |
| --- | --- | --- |
| Ghosts fly through walls, see ghosts, ghost-only chat | `game.py` | pytest `test_ghosts_walk_through_walls_and_chat_privately`; smoke |
| Crew win by tasks or ejecting all impostors | `game.py` check_winner | pytest `test_finishing_every_task_wins_for_crew`; smoke |
| Impostors win at parity; disconnect forfeits after 60s | `game.py` | pytest `test_impostor_parity_and_disconnect_forfeit` |
| Victory/defeat screen, auto return to lobby | `Cinematics.tsx` Ending | smoke; screenshot 2026-12-03 |
| Reconnect to the same seat | `main.py`, `App.tsx` | pytest `test_reconnect_with_token_keeps_the_seat`; smoke |
| A crashing match closes alone; every other match keeps running; its players return to the start screen | `main.py` step, `App.tsx` onclose | pytest `test_a_failing_room_is_closed_and_every_other_room_keeps_running`; fault-injection browser check 2026-12-05 |
| Sound effects | `audio.ts` | not verified (no audio capture) |
| Touch joystick | `Joystick.tsx` | screenshot 2026-12-04 (emulated touch, no real device) |

## Not verified anywhere yet
- Real multiplayer on separate devices and Wi-Fi, and whether the game is fun.
- Sound playback.
- The 11 mini-games other than Align completed inside a live match.
