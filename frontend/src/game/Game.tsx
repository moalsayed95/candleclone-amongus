import { useEffect, useMemo, useRef, useState } from 'react'
import { Minigame, type MinigameKind } from '../tasks/Minigame'
import { KILL_DISTANCE, RANGES, type Point, type Send, type State, type World } from '../types'
import { play } from './audio'
import { Ending, Ejection, Intro, KillFlash, Splash } from './Cinematics'
import { ConsoleView } from './Consoles'
import { Grid } from './geometry'
import { ActionBar, MapOverlay, TaskPanel, TopRight, VentArrows, type Actions } from './Hud'
import { Joystick } from './Joystick'
import { LobbyHud } from './Lobby'
import { Meeting } from './Meeting'
import { drawArrows, render, type Scene } from './render'

const FIX_TITLES: Record<string, string> = {
  lights: 'Restore lights', reactor: 'Stabilize fusion core', oxygen: 'Reset oxygen filter', comms: 'Re-sync comms',
}
const touch = typeof window !== 'undefined' && matchMedia('(pointer: coarse)').matches

type Props = { state: State; world: World; send: Send; onLeave: () => void }

function computeActions(state: State, world: World, grid: Grid, pos: Point): Actions {
  const none: Actions = { use: null, report: null, kill: null, vent: null }
  const me = state.self
  if (state.phase !== 'playing' || me.retired) return none
  const closed = new Set(state.doors)
  const reach = (p: Point, range: number) => Math.hypot(p[0] - pos[0], p[1] - pos[1]) <= range && grid.lineOfSight(pos[0], pos[1], p[0], p[1], closed)
  const dist = (p: Point) => Math.hypot(p[0] - pos[0], p[1] - pos[1])
  const uses: { id: string; label: string; pos: Point }[] = []
  if (!me.vent) {
    if (me.role === 'crew') for (const t of me.tasks) {
      if (!t.done && world.stations[t.station] && reach(world.stations[t.station].pos, RANGES.use)) uses.push({ id: t.station, label: 'Use', pos: world.stations[t.station].pos })
    }
    if (me.alive) {
      for (const [id, c] of Object.entries(world.consoles)) {
        if (c.sabotage && (state.sabotage?.kind !== c.sabotage || state.sabotage.fixed?.includes(id))) continue
        if (!c.sabotage && state.sabotage?.kind === 'comms' && c.kind !== 'vitals') continue
        if (reach(c.pos, RANGES.use)) uses.push({ id, label: c.sabotage ? 'Fix' : c.kind === 'admin' ? 'Admin' : c.kind === 'cams' ? 'Cameras' : 'Vitals', pos: c.pos })
      }
      if (reach(world.emergency, RANGES.use)) uses.push({ id: 'emergency', label: 'Emergency', pos: world.emergency })
    }
  }
  uses.sort((a, b) => dist(a.pos) - dist(b.pos))
  const out: Actions = { ...none, use: uses[0] ? { id: uses[0].id, label: uses[0].label } : null }
  if (me.alive && !me.vent) {
    const body = state.bodies.filter(b => reach([b.x, b.y], RANGES.report)).sort((a, b) => dist([a.x, a.y]) - dist([b.x, b.y]))[0]
    out.report = body?.id ?? null
  }
  if (me.role === 'impostor' && me.alive) {
    const mates = new Set(state.roster.filter(p => p.role === 'impostor').map(p => p.id))
    if (!me.vent) {
      const victim = state.players.filter(p => p.id !== me.id && !p.ghost && !mates.has(p.id) && reach([p.x, p.y], KILL_DISTANCE[state.settings.kill_distance]))
        .sort((a, b) => dist([a.x, a.y]) - dist([b.x, b.y]))[0]
      out.kill = victim?.id ?? null
      const vent = Object.entries(world.vents).find(([, v]) => reach(v.pos, RANGES.vent))
      out.vent = vent?.[0] ?? null
    }
  }
  return out
}

export function Game({ state, world, send, onLeave }: Props) {
  const canvas = useRef<HTMLCanvasElement>(null)
  const layer = useRef<HTMLCanvasElement>(document.createElement('canvas'))
  const latest = useRef(state)
  const local = useRef<{ x: number; y: number; facing: number; moving: boolean; teleport: number }>({ x: state.self.x, y: state.self.y, facing: 1, moving: false, teleport: -1 })
  const keys = useRef(new Set<string>())
  const stick = useRef<Point>([0, 0])
  const rendered = useRef(new Map<string, { x: number; y: number; walk: number }>())
  const pets = useRef(new Map<string, Point>())
  const vision = useRef(state.self.vision)
  const [mapMode, setMapMode] = useState<'' | 'map' | 'sabotage'>('')
  const [seenPhase, setSeenPhase] = useState(state.phase)
  const [pos, setPos] = useState<Point>([state.self.x, state.self.y])
  const stations = useMemo(() => new Grid(world.station, world.radius), [world])
  const lobby = useMemo(() => new Grid(world.lobby, world.radius), [world])
  const grid = state.phase === 'lobby' ? lobby : stations
  const me = state.self
  const overlayOpen = !!me.active || state.phase === 'meeting' || state.phase === 'intro' || state.phase === 'ejection' || state.phase === 'ended'
  const frozen = overlayOpen || !!me.vent || me.retired || (me.death !== null && me.death.ago < 2.6)

  if (seenPhase !== state.phase) {
    setSeenPhase(state.phase)
    setMapMode('')
  }

  const actions = computeActions(state, world, grid, pos)
  const actionsRef = useRef(actions)
  const frozenRef = useRef(frozen)
  const mapRef = useRef(mapMode)
  useEffect(() => {
    latest.current = state
    actionsRef.current = actions
    frozenRef.current = frozen
    mapRef.current = mapMode
  })

  function act(name: keyof Actions | 'sabotage') {
    const a = actionsRef.current, s = latest.current
    if (name === 'use' && a.use) send({ type: 'use', target: a.use.id })
    if (name === 'report' && a.report) send({ type: 'report', target: a.report })
    if (name === 'kill' && a.kill && s.self.cooldown === 0) send({ type: 'kill', target: a.kill })
    if (name === 'vent' && (a.vent || s.self.vent)) { send({ type: 'vent', target: s.self.vent ? '' : a.vent }); play('vent') }
    if (name === 'sabotage') setMapMode(m => (m === 'sabotage' ? '' : 'sabotage'))
  }
  const actRef = useRef(act)
  useEffect(() => { actRef.current = act })

  // Sound cues derived from state transitions.
  const previous = useRef<State | null>(null)
  useEffect(() => {
    const prev = previous.current
    previous.current = state
    if (!prev) return
    if (prev.phase !== state.phase) {
      if (state.phase === 'intro') play('role')
      if (state.phase === 'meeting') play(state.meeting?.reported ? 'report' : 'meeting')
      if (state.phase === 'ejection') play('eject')
      if (state.phase === 'ended') play((state.winner === 'impostor') === (state.self.role === 'impostor') ? 'victory' : 'defeat')
    }
    if (!prev.countdown && state.countdown) play('start')
    if (state.countdown && prev.countdown !== state.countdown) play('tick')
    if (state.self.death && !prev.self.death) play('kill')
    if (state.bodies.length > prev.bodies.length && state.self.alive) play('kill')
    const done = (s: State) => s.self.tasks.reduce((n, t) => n + t.step, 0)
    if (done(state) > done(prev)) play('task')
    if (state.chat.length > prev.chat.length) play('chat')
    if ((state.meeting?.voted.length ?? 0) > (prev.meeting?.voted.length ?? 0)) play('vote')
    if (state.doors.length > prev.doors.length) play('door')
    if (state.vents.some(v => v.ago < 0.15) && !prev.vents.some(v => v.ago < 0.15)) play('vent')
    if (state.sabotage && !prev.sabotage) play('alarm')
  }, [state])

  useEffect(() => {
    const id = setInterval(() => {
      const s = latest.current
      if (s.phase === 'playing' && s.sabotage?.seconds !== undefined) play('alarm')
    }, 1000)
    return () => clearInterval(id)
  }, [])

  // Keyboard input.
  useEffect(() => {
    const typing = (e: KeyboardEvent) => e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement
    const down = (e: KeyboardEvent) => {
      if (typing(e)) return
      const key = e.key.toLowerCase()
      if (['arrowup', 'arrowdown', 'arrowleft', 'arrowright', ' ', 'tab'].includes(key)) e.preventDefault()
      keys.current.add(key)
      if (e.repeat) return
      if (key === 'e' || key === ' ') actRef.current('use')
      if (key === 'q') actRef.current('kill')
      if (key === 'r') actRef.current('report')
      if (key === 'v') actRef.current('vent')
      if (key === 'x' && latest.current.self.role === 'impostor' && latest.current.phase === 'playing') actRef.current('sabotage')
      if ((key === 'tab' || key === 'm') && latest.current.phase === 'playing') setMapMode(m => (m ? '' : 'map'))
      if (key === 'escape') {
        if (mapRef.current) setMapMode('')
        else if (latest.current.self.active) send({ type: 'close' })
      }
    }
    const up = (e: KeyboardEvent) => keys.current.delete(e.key.toLowerCase())
    const blur = () => keys.current.clear()
    window.addEventListener('keydown', down)
    window.addEventListener('keyup', up)
    window.addEventListener('blur', blur)
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); window.removeEventListener('blur', blur) }
  }, [send])

  // Simulation + render loop.
  useEffect(() => {
    let frame = 0, last = performance.now(), sentAt = 0, sent: Point = [-1, -1], stepAt = 0
    const loop = () => {
      frame = requestAnimationFrame(loop)
      const now = performance.now(), dt = Math.min(0.05, (now - last) / 1000)
      last = now
      const s = latest.current
      const g = s.phase === 'lobby' ? lobby : stations
      const self = s.self
      const closed = new Set(s.doors)
      const ghost = s.phase === 'playing' && !self.alive
      if (self.teleport !== local.current.teleport) {
        local.current = { ...local.current, x: self.x, y: self.y, teleport: self.teleport }
        rendered.current.delete(self.id)
      }
      let dx = 0, dy = 0
      if (!frozenRef.current) {
        const k = keys.current
        dx = Number(k.has('d') || k.has('arrowright')) - Number(k.has('a') || k.has('arrowleft')) + stick.current[0]
        dy = Number(k.has('s') || k.has('arrowdown')) - Number(k.has('w') || k.has('arrowup')) + stick.current[1]
      }
      const length = Math.hypot(dx, dy)
      const l = local.current
      l.moving = length > 0.05
      if (l.moving) {
        const speed = world.speed * s.settings.player_speed * (ghost ? 1.3 : 1) * Math.min(1, length)
        const [nx, ny] = g.step(l.x, l.y, dx / length * speed * dt, dy / length * speed * dt, closed, ghost)
        if (Math.abs(dx) > 0.05) l.facing = dx > 0 ? 1 : -1
        l.moving = nx !== l.x || ny !== l.y
        l.x = nx; l.y = ny
        if (l.moving && !ghost && now - stepAt > 320) { stepAt = now; play('step') }
      }
      if ((s.phase === 'lobby' || s.phase === 'playing') && now - sentAt > 50 && (sent[0] !== l.x || sent[1] !== l.y)) {
        send({ type: 'move', x: Math.round(l.x * 10) / 10, y: Math.round(l.y * 10) / 10 })
        sent = [l.x, l.y]; sentAt = now
      }
      vision.current += (self.vision - vision.current) * Math.min(1, dt * 2)

      const ctx = canvas.current?.getContext('2d')
      if (!ctx || !canvas.current) return
      const width = window.innerWidth, height = window.innerHeight, dpr = Math.min(2, window.devicePixelRatio || 1)
      if (canvas.current.width !== Math.round(width * dpr) || canvas.current.height !== Math.round(height * dpr)) {
        canvas.current.width = Math.round(width * dpr); canvas.current.height = Math.round(height * dpr)
      }
      const scale = Math.sqrt((width * height) / (1150 * 720)) * 1.3
      const visibleIds = new Set(s.players.map(p => p.id))
      for (const id of rendered.current.keys()) if (!visibleIds.has(id)) rendered.current.delete(id)
      const actors = s.players.map(p => {
        const isSelf = p.id === self.id
        const target = isSelf ? { x: l.x, y: l.y } : { x: p.x, y: p.y }
        const prev = rendered.current.get(p.id)
        const alpha = 1 - Math.exp(-dt * 14)
        const point = isSelf || !prev || Math.hypot(prev.x - target.x, prev.y - target.y) > 160 ? target
          : { x: prev.x + (target.x - prev.x) * alpha, y: prev.y + (target.y - prev.y) * alpha }
        const moving = isSelf ? l.moving : p.moving
        const walk = moving ? ((prev?.walk ?? 0) + dt * 2.4) % 1 : 0
        rendered.current.set(p.id, { ...point, walk })
        const facing = isSelf ? l.facing : p.facing
        const petTarget: Point = [point.x - facing * 34, point.y + 4]
        const pet = pets.current.get(p.id)
        pets.current.set(p.id, pet && Math.hypot(pet[0] - petTarget[0], pet[1] - petTarget[1]) < 300
          ? [pet[0] + (petTarget[0] - pet[0]) * dt * 4, pet[1] + (petTarget[1] - pet[1]) * dt * 4] : petTarget)
        return { ...p, ...point, facing, walk }
      })
      const a = actionsRef.current
      const scene: Scene = {
        grid: g, world, state: s, time: now, camera: [l.x, l.y - 30], actors, pets: pets.current, closed,
        vision: vision.current, fog: s.phase === 'playing' && self.alive, highlight: a.use?.id ?? a.vent ?? '',
        selfId: self.id, hideSelf: !!self.vent,
      }
      const view = { width, height, scale, dpr }
      render(ctx, scene, view, layer.current)
      if (s.phase === 'playing') {
        const targets: { pos: Point; color: string }[] = []
        if (!(s.sabotage?.kind === 'comms' && self.role !== 'impostor')) {
          for (const t of self.tasks) if (!t.done && world.stations[t.station]) targets.push({ pos: world.stations[t.station].pos, color: '#ffd16a' })
        }
        if (s.sabotage) for (const [id, c] of Object.entries(world.consoles)) {
          if (c.sabotage === s.sabotage.kind && !s.sabotage.fixed?.includes(id)) targets.push({ pos: c.pos, color: '#ff4d4d' })
        }
        drawArrows(ctx, scene, view, targets)
      }
    }
    frame = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(frame)
  }, [lobby, stations, world, send])

  // Refresh the HUD's view of the predicted position so proximity buttons track movement.
  useEffect(() => {
    const id = setInterval(() => setPos(p => (p[0] === local.current.x && p[1] === local.current.y ? p : [local.current.x, local.current.y])), 100)
    return () => clearInterval(id)
  }, [])

  const active = me.active
  const minigame = active && (active.type === 'task' || active.type === 'fix') ? active : null
  const critical = state.phase === 'playing' && state.sabotage?.seconds !== undefined
  const leave = () => { if (confirm('Leave this room?')) onLeave() }

  return <div className={`game phase-${state.phase} ${critical ? 'critical' : ''} ${state.sabotage?.kind === 'lights' && me.role !== 'impostor' ? 'dark' : ''}`}>
    <canvas ref={canvas} className="stage" aria-label="Game view. Move with WASD or arrow keys." />
    {critical && <div className="critical-flash" aria-hidden="true" />}
    {state.phase === 'lobby' && <LobbyHud state={state} world={world} send={send} />}
    {state.phase === 'playing' && <>
      <TaskPanel state={state} world={world} />
      <ActionBar state={state} actions={actions} act={act} />
      <VentArrows state={state} world={world} send={send} />
      {critical && <div className="critical-banner" role="alert">{state.sabotage?.kind === 'reactor' ? 'Fusion core meltdown' : 'Oxygen depleted'} in {state.sabotage?.seconds}s</div>}
    </>}
    {(state.phase === 'lobby' || state.phase === 'playing') && <TopRight state={state} send={send} onMap={() => setMapMode(m => (m ? '' : 'map'))} onLeave={leave} />}
    {touch && (state.phase === 'lobby' || state.phase === 'playing') && !overlayOpen && <Joystick onChange={(x, y) => { stick.current = [x, y] }} />}
    {mapMode && state.phase === 'playing' && <MapOverlay state={state} world={world} send={send} mode={mapMode} pos={pos} onClose={() => setMapMode('')} />}
    {minigame && <Minigame
      key={`${minigame.id}-${minigame.seed}`}
      kind={(minigame.type === 'fix' ? minigame.kind : world.stations[minigame.id]?.kind) as MinigameKind}
      title={minigame.type === 'fix' ? FIX_TITLES[minigame.kind] : world.tasks[minigame.task ?? '']?.name ?? 'Task'}
      step={minigame.step ?? 0} steps={minigame.steps ?? 1} seed={minigame.seed}
      data={{
        switches: state.sabotage?.switches, code: state.sabotage?.code,
        held: state.sabotage?.held?.includes(minigame.id),
        partner: state.sabotage?.held?.some(id => id !== minigame.id),
        progress: Math.min(1, minigame.elapsed / 8.2),
      }}
      onComplete={() => send({ type: 'complete', target: minigame.id })}
      onAction={value => send({ type: 'fix', target: minigame.id, value })}
      onClose={() => send({ type: 'close' })}
      play={sound => play(sound)}
    />}
    {active?.type === 'console' && state.consoles && <ConsoleView state={state} world={world} grid={stations} send={send} />}
    {state.phase === 'intro' && <Intro key={state.round} state={state} />}
    {state.phase === 'meeting' && state.meeting?.stage === 'splash' && <Splash state={state} />}
    {state.phase === 'meeting' && state.meeting?.stage !== 'splash' && <Meeting state={state} send={send} />}
    {state.phase === 'ejection' && state.ejection && <Ejection key={state.ejection.text} state={state} />}
    {state.phase === 'ended' && <Ending state={state} send={send} />}
    <KillFlash state={state} />
  </div>
}
