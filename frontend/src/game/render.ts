import type { Actor, Body, Point, State, World } from '../types'
import { Grid, visibilityPolygon } from './geometry'
import { drawBody, drawBot, drawName, drawPet, shade } from './sprites'

export type View = { width: number; height: number; scale: number; dpr: number }

export type Scene = {
  grid: Grid; world: World; state: State; time: number
  camera: Point; actors: (Actor & { walk: number; pet: string })[]; pets: Map<string, Point>
  closed: Set<string>; vision: number; fog: boolean; highlight: string; selfId: string
  hideSelf: boolean
}

const ROOM_COLORS: Record<string, string> = {
  mess: '#c9c3ab', upper: '#8e918d', lower: '#8e918d', life: '#93a3a4', core: '#8d879a',
  security: '#848d99', infirmary: '#b5bec1', ops: '#8e97a5', hydro: '#919e8b', bridge: '#8c99a9',
  power: '#9c9679', storage: '#a59d88', comms: '#8f9ba4', cargo: '#9d947f', lobby: '#858c90',
}
const CORRIDOR = '#7b8287'
const INK = '#15171b'
const WALL_TOP = '#394047'
const WALL_FACE = '#66747d'
const stars = Array.from({ length: 200 }, (_, i) => [((i * 7919) % 4000) / 4000, ((i * 104729) % 3000) / 3000, (i % 3) + 1])

function floorColor(grid: Grid, c: number, r: number) {
  const room = grid.roomAt((c + 0.5) * grid.tile, (r + 0.5) * grid.tile)
  return room ? [room.id, ROOM_COLORS[room.id] ?? '#8a9297'] as const : ['', CORRIDOR] as const
}

function drawSpace(c: CanvasRenderingContext2D, view: View, camera: Point, time: number) {
  c.fillStyle = '#07080b'
  c.fillRect(0, 0, view.width, view.height)
  for (const [sx, sy, size] of stars) {
    const depth = size * 0.04
    const x = ((sx * 4000 - camera[0] * depth) % view.width + view.width) % view.width
    const y = ((sy * 3000 - camera[1] * depth) % view.height + view.height) % view.height
    c.fillStyle = `rgba(230,236,245,${0.2 + 0.15 * Math.sin(time / 900 + sx * 40) + size * 0.08})`
    c.fillRect(x, y, size * 0.8, size * 0.8)
  }
}

function drawFloor(c: CanvasRenderingContext2D, room: string, base: string, x: number, y: number, t: number, col: number, r: number) {
  c.fillStyle = base
  c.fillRect(x, y, t + 0.5, t + 0.5)
  if (room === 'mess') {
    c.fillStyle = shade(base, -0.05)
    c.beginPath(); c.moveTo(x + t / 2, y); c.lineTo(x + t, y + t / 2); c.lineTo(x + t / 2, y + t); c.lineTo(x, y + t / 2); c.closePath(); c.fill()
    c.strokeStyle = '#ffffff22'; c.lineWidth = 1; c.stroke()
    return
  }
  if (room === 'lobby') {
    c.strokeStyle = '#00000022'; c.lineWidth = 1; c.strokeRect(x + 0.5, y + 0.5, t - 1, t - 1)
    c.fillStyle = '#b89d4e'
    if (col % 3 === 0) c.fillRect(x, y, 3, t + 0.5)
    if (r % 3 === 0) c.fillRect(x, y, t + 0.5, 3)
    return
  }
  const big = room && room !== 'infirmary' ? 2 : 1
  c.fillStyle = (Math.floor(col / big) + Math.floor(r / big)) % 2 ? '#ffffff0c' : '#0000000a'
  c.fillRect(x, y, t + 0.5, t + 0.5)
  c.strokeStyle = '#00000024'; c.lineWidth = 1.2
  if (col % big === 0) { c.beginPath(); c.moveTo(x + 0.6, y); c.lineTo(x + 0.6, y + t); c.stroke() }
  if (r % big === 0) { c.beginPath(); c.moveTo(x, y + 0.6); c.lineTo(x + t, y + 0.6); c.stroke() }
  if (!room) {
    c.fillStyle = '#00000014'; c.fillRect(x, y + t * 0.42, t + 0.5, t * 0.16)
  }
}

function drawTiles(c: CanvasRenderingContext2D, grid: Grid, bounds: [number, number, number, number], closed: Set<string>) {
  const t = grid.tile
  const [c0, r0, c1, r1] = bounds
  const none = new Set<string>()
  const solid = (col: number, r: number) => grid.solid(col, r, none)
  for (let r = r0; r <= r1; r++) {
    for (let col = c0; col <= c1; col++) {
      if (solid(col, r)) continue
      const [room, base] = floorColor(grid, col, r)
      drawFloor(c, room, base, col * t, r * t, t, col, r)
    }
  }
  const face = t * 0.62
  for (let r = r0; r <= r1; r++) {
    for (let col = c0; col <= c1; col++) {
      if (!solid(col, r)) continue
      const near = [[0, 1], [0, -1], [1, 0], [-1, 0], [1, 1], [-1, 1], [1, -1], [-1, -1]].some(([dx, dy]) => !solid(col + dx, r + dy))
      if (!near) continue
      const x = col * t, y = r * t
      c.fillStyle = WALL_TOP
      c.fillRect(x, y, t + 0.5, t + 0.5)
      c.fillStyle = '#ffffff0d'; c.fillRect(x + 4, y + 4, t - 8, 3)
      if (!solid(col, r + 1)) {
        const fy = y + t - face
        c.fillStyle = WALL_FACE; c.fillRect(x, fy, t + 0.5, face)
        c.fillStyle = '#7f8e97'; c.fillRect(x, fy, t + 0.5, 5)
        c.fillStyle = '#00000026'; c.fillRect(x + t - 2, fy, 2, face)
        c.fillStyle = '#4f5b63'; c.fillRect(x, y + t - 6, t + 0.5, 6)
        if (col % 2 === 0) {
          c.fillStyle = '#dff3f8'; c.beginPath(); c.roundRect(x + 10, fy + 12, t - 20, 5, 2.5); c.fill()
        }
      }
    }
  }
  c.strokeStyle = INK
  c.lineWidth = 4
  c.lineCap = 'square'
  c.beginPath()
  for (let r = r0; r <= r1; r++) {
    for (let col = c0; col <= c1; col++) {
      if (!solid(col, r)) continue
      const x = col * t, y = r * t
      if (!solid(col, r + 1)) {
        c.moveTo(x, y + t); c.lineTo(x + t, y + t)
        c.moveTo(x, y + t - face); c.lineTo(x + t, y + t - face)
      }
      if (!solid(col, r - 1)) { c.moveTo(x, y); c.lineTo(x + t, y) }
      if (!solid(col - 1, r)) { c.moveTo(x, y); c.lineTo(x, y + t) }
      if (!solid(col + 1, r)) { c.moveTo(x + t, y); c.lineTo(x + t, y + t) }
    }
  }
  c.stroke()
  for (const door of grid.data.doors) {
    const [x, y, w, h] = door.rect
    const shut = closed.has(door.room)
    const horizontal = w > h
    const dx = x * t + (horizontal ? 0 : t * 0.22), dy = y * t + (horizontal ? t * 0.22 : 0)
    const dw = horizontal ? w * t : t * 0.56, dh = horizontal ? t * 0.56 : h * t
    if (shut) {
      c.fillStyle = '#9aa6ad'; c.fillRect(dx, dy, dw, dh)
      c.save(); c.beginPath(); c.rect(dx, dy, dw, dh); c.clip()
      c.fillStyle = '#ffcf33'
      const stripe = horizontal ? dh : dw
      for (let i = -stripe; i < (horizontal ? dw : dh); i += 16) {
        c.beginPath()
        if (horizontal) { c.moveTo(dx + i, dy + dh * 0.35); c.lineTo(dx + i + 8, dy + dh * 0.35); c.lineTo(dx + i + 16, dy + dh * 0.65); c.lineTo(dx + i + 8, dy + dh * 0.65) }
        else { c.moveTo(dx + dw * 0.35, dy + i); c.lineTo(dx + dw * 0.35, dy + i + 8); c.lineTo(dx + dw * 0.65, dy + i + 16); c.lineTo(dx + dw * 0.65, dy + i + 8) }
        c.fill()
      }
      c.restore()
      c.strokeStyle = INK; c.lineWidth = 3.5; c.strokeRect(dx, dy, dw, dh)
    } else {
      c.fillStyle = '#5b666e'; c.strokeStyle = INK; c.lineWidth = 3
      const posts: [number, number, number, number][] = horizontal
        ? [[x * t - 3, dy, 8, dh], [(x + w) * t - 5, dy, 8, dh]]
        : [[dx, y * t - 3, dw, 8], [dx, (y + h) * t - 5, dw, 8]]
      for (const [px, py, pw, ph] of posts) { c.fillRect(px, py, pw, ph); c.strokeRect(px, py, pw, ph) }
    }
  }
}

const at = (col: number, row: number): Point => [(col + 0.5) * 40, (row + 0.5) * 40]

function inked(c: CanvasRenderingContext2D, fill: string, width = 3.5) {
  c.fillStyle = fill; c.fill()
  c.lineJoin = 'round'; c.strokeStyle = INK; c.lineWidth = width; c.stroke()
}

function softShadow(c: CanvasRenderingContext2D, x: number, y: number, rx: number, ry: number) {
  c.fillStyle = '#0000001c'; c.beginPath(); c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); c.fill()
}

function table(c: CanvasRenderingContext2D, [x, y]: Point) {
  softShadow(c, x + 4, y + 14, 66, 34)
  for (const [a0, a1] of [[0.25, 1.35], [1.8, 2.9], [3.4, 4.5], [4.95, 6.0]]) {
    c.beginPath(); c.ellipse(x, y + 4, 66, 42, 0, a0, a1); c.ellipse(x, y + 4, 52, 32, 0, a1, a0, true); c.closePath()
    inked(c, '#3c6aa0', 3)
  }
  c.beginPath(); c.ellipse(x, y + 4, 44, 27, 0, 0, Math.PI * 2); inked(c, '#2c4f78', 3.5)
  c.beginPath(); c.ellipse(x, y, 44, 26, 0, 0, Math.PI * 2); inked(c, '#4579b3', 3.5)
}

function crate(c: CanvasRenderingContext2D, [x, y]: Point, color = '#b39466') {
  softShadow(c, x + 4, y + 20, 30, 9)
  c.beginPath(); c.rect(x - 24, y - 4, 48, 26); inked(c, shade(color, -0.14))
  c.beginPath(); c.rect(x - 24, y - 22, 48, 20); inked(c, color)
  c.strokeStyle = '#00000040'; c.lineWidth = 2
  c.beginPath(); c.moveTo(x - 18, y + 2); c.lineTo(x + 18, y + 18); c.moveTo(x + 18, y + 2); c.lineTo(x - 18, y + 18); c.stroke()
}

function drawProps(c: CanvasRenderingContext2D, grid: Grid, time: number) {
  if (grid.data.name !== 'Orbital Station 07') {
    for (const p of [at(4, 3), at(15, 3), at(4, 8), at(15, 8)]) crate(c, p, '#9aa3a8')
    for (let i = 0; i < 8; i++) {
      const x = (5.2 + i * 1.3) * 40
      c.beginPath(); c.roundRect(x, 86, 40, 26, [12, 12, 4, 4]); inked(c, '#3c6aa0', 3)
      c.fillStyle = '#ffffff22'; c.fillRect(x + 6, 90, 28, 4)
    }
    return
  }
  for (const p of [at(28, 5), at(35, 5), at(28, 10), at(35, 10)]) table(c, p)
  for (const [x, y] of [at(6, 5.5), at(6, 33.5)]) {
    softShadow(c, x + 6, y + 58, 50, 12)
    c.beginPath(); c.roundRect(x - 40, y - 50, 90, 110, 30); inked(c, '#7d8a93', 4)
    c.fillStyle = '#5e6a72'; c.fillRect(x - 38, y - 20, 86, 12); c.fillRect(x - 38, y + 20, 86, 12)
    c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(x - 38, y - 20, 86, 12); c.strokeRect(x - 38, y + 20, 86, 12)
    const glow = 0.55 + Math.sin(time / 120) * 0.2
    c.fillStyle = `rgba(255,150,70,${glow})`; c.beginPath(); c.ellipse(x - 50, y + 5, 12, 42, 0, 0, Math.PI * 2); c.fill()
    c.beginPath(); c.ellipse(x - 42, y + 5, 7, 34, 0, 0, Math.PI * 2); inked(c, '#ffd48a', 3)
  }
  const [cx, cy] = at(4.5, 21)
  c.beginPath(); c.arc(cx, cy, 72, 0, Math.PI * 2); inked(c, '#6e6487', 4)
  c.beginPath(); c.arc(cx, cy, 54, 0, Math.PI * 2); inked(c, '#4c4362', 3)
  c.fillStyle = `rgba(196,170,255,${0.45 + Math.sin(time / 300) * 0.15})`; c.beginPath(); c.arc(cx, cy, 44, 0, Math.PI * 2); c.fill()
  c.beginPath(); c.arc(cx, cy, 18 + Math.sin(time / 200) * 3, 0, Math.PI * 2); inked(c, '#efe6ff', 3)
  for (const p of [at(24.5, 18.5), at(27.5, 18.5)]) {
    softShadow(c, p[0] + 3, p[1] + 18, 34, 7)
    c.beginPath(); c.roundRect(p[0] - 32, p[1] - 15, 64, 32, 6); inked(c, '#3f78b8')
    c.beginPath(); c.roundRect(p[0] - 32, p[1] - 15, 20, 32, 6); inked(c, '#f1f4f6', 3)
  }
  for (let i = 0; i < 3; i++) {
    for (let j = 0; j < 2; j++) {
      const [x, y] = at(45.5 + j * 3, 19 + i * 2)
      for (let k = 0; k < 4; k++) {
        c.beginPath(); c.arc(x - 26 + k * 17, y - 12 + Math.sin(time / 500 + k) * 2, 9, 0, Math.PI * 2); inked(c, '#6fca5e', 3)
      }
      c.beginPath(); c.rect(x - 37, y - 10, 74, 24); inked(c, '#8a6743')
    }
  }
  const [bx, by] = at(62.2, 21.5)
  c.beginPath(); c.roundRect(bx - 4, by - 150, 30, 300, 10); inked(c, '#1b2e4c', 4)
  c.fillStyle = '#dbeaff88'; for (let i = 0; i < 12; i++) c.fillRect(bx + 2 + (i * 7) % 18, by - 140 + i * 24, 2, 2)
  c.fillStyle = '#ffffff26'; c.fillRect(bx + 2, by - 140, 4, 280)
  for (const p of [at(31, 34), at(31, 37), at(37, 33), at(37.5, 35.5), at(33, 39)]) crate(c, p)
  for (const p of [at(53, 34), at(53, 37), at(57.5, 34)]) crate(c, p, '#8f9b6a')
  for (const p of [at(51, 7), at(53, 7), at(55, 7)]) {
    softShadow(c, p[0] + 3, p[1] + 34, 18, 6)
    c.beginPath(); c.roundRect(p[0] - 15, p[1] - 31, 30, 66, 13); inked(c, '#cfe9ef')
    c.fillStyle = '#4fc7b3'; c.fillRect(p[0] - 13, p[1] - 6, 26, 9)
    c.strokeStyle = INK; c.lineWidth = 2.5; c.strokeRect(p[0] - 13, p[1] - 6, 26, 9)
  }
  for (let i = 0; i < 4; i++) {
    const [x, y] = at(18.6 + i * 1.6, 33)
    c.beginPath(); c.rect(x - 15, y - 17, 30, 36); inked(c, '#6b747c')
    c.beginPath(); c.rect(x - 9, y - 11, 6, 6); inked(c, i % 2 ? '#ffd16a' : '#8fe36a', 1.5)
  }
  const [dx, dy] = at(45, 36)
  c.lineCap = 'round'
  c.strokeStyle = INK; c.lineWidth = 9; c.beginPath(); c.arc(dx, dy, 34, Math.PI * 1.15, Math.PI * 1.85); c.stroke()
  c.beginPath(); c.moveTo(dx, dy - 10); c.lineTo(dx, dy + 30); c.stroke()
  c.strokeStyle = '#c3d2db'; c.lineWidth = 4; c.beginPath(); c.arc(dx, dy, 34, Math.PI * 1.15, Math.PI * 1.85); c.stroke()
  c.beginPath(); c.moveTo(dx, dy - 10); c.lineTo(dx, dy + 30); c.stroke()
}

function consoleBox(c: CanvasRenderingContext2D, [x, y]: Point, screen: string, lit: boolean, time: number, w = 36) {
  softShadow(c, x + 3, y + 14, w / 2 + 4, 6)
  c.beginPath(); c.roundRect(x - w / 2, y - 18, w, 32, 5); inked(c, '#5c6870')
  c.beginPath(); c.rect(x - w / 2 + 5, y - 14, w - 10, 13 + Math.sin(time / 200) * 0.5); inked(c, lit ? screen : shade(screen, -0.35), 2.5)
  c.fillStyle = '#ffffff55'; c.fillRect(x - w / 2 + 7, y - 12, 6, 2)
  c.fillStyle = '#ffd16a'; c.fillRect(x + w / 2 - 11, y + 5, 5, 3)
}

function outline(c: CanvasRenderingContext2D, [x, y]: Point, color: string, w = 48, h = 44) {
  c.save(); c.strokeStyle = color; c.lineWidth = 3.5; c.shadowColor = color; c.shadowBlur = 14
  c.beginPath(); c.roundRect(x - w / 2, y - h / 2 - 4, w, h, 8); c.stroke(); c.restore()
}

function drawObjects(c: CanvasRenderingContext2D, s: Scene) {
  const { world, state, time } = s
  if (s.grid.data.name !== world.station.name) return
  const mine = new Set(state.self.tasks.filter(t => !t.done).map(t => t.station))
  const comms = state.sabotage?.kind === 'comms'
  for (const [id, st] of Object.entries(world.stations)) {
    consoleBox(c, st.pos, st.kind === 'scan' ? '#7fd8ff' : '#55d6c2', true, time, st.kind === 'scan' ? 52 : 36)
    if (mine.has(id) && !comms && state.phase === 'playing') outline(c, st.pos, '#ffe14d')
  }
  for (const [id, con] of Object.entries(world.consoles)) {
    const alert = con.sabotage && state.sabotage?.kind === con.sabotage
    const blink = alert && Math.floor(time / 350) % 2 === 0
    consoleBox(c, con.pos, alert ? (blink ? '#ff5f5f' : '#7a2020') : con.kind === 'admin' ? '#7ce9c4' : '#70baff', true, time,
      con.kind === 'admin' ? 72 : con.kind === 'cams' ? 58 : 36)
    if (alert) outline(c, con.pos, '#ff4b4b')
    if (s.highlight === id) outline(c, con.pos, '#ffffff')
  }
  if (s.highlight && world.stations[s.highlight]) outline(c, world.stations[s.highlight].pos, '#ffffff')
  const [ex, ey] = world.emergency
  softShadow(c, ex + 4, ey + 14, 50, 22)
  c.beginPath(); c.ellipse(ex, ey + 4, 46, 26, 0, 0, Math.PI * 2); inked(c, '#2c4f78')
  c.beginPath(); c.ellipse(ex, ey, 46, 25, 0, 0, Math.PI * 2); inked(c, '#4579b3')
  c.beginPath(); c.roundRect(ex - 20, ey - 15, 40, 26, 5); inked(c, '#e6e9eb', 3)
  c.save(); c.beginPath(); c.roundRect(ex - 20, ey - 15, 40, 26, 5); c.clip()
  c.fillStyle = '#ffcf33'; for (let i = -30; i < 30; i += 9) { c.beginPath(); c.moveTo(ex + i, ey + 11); c.lineTo(ex + i + 4, ey + 11); c.lineTo(ex + i + 12, ey - 15); c.lineTo(ex + i + 8, ey - 15); c.fill() }
  c.restore()
  c.beginPath(); c.ellipse(ex, ey - 3, 11, 8, 0, 0, Math.PI * 2); inked(c, '#e53946', 2.5)
  c.fillStyle = '#ff9aa0'; c.beginPath(); c.ellipse(ex - 3, ey - 6, 4, 2.5, 0, 0, Math.PI * 2); c.fill()
  if (s.highlight === 'emergency') outline(c, [ex, ey], '#ffffff', 98, 58)
  for (const cam of world.cameras) {
    const [x, y] = cam.pos
    c.beginPath(); c.roundRect(x - 10, y - 31, 20, 13, 3); inked(c, '#a9b6bf', 2.5)
    c.fillStyle = state.camsLive && Math.floor(time / 400) % 2 === 0 ? '#ff3b3b' : '#5c1f1f'
    c.beginPath(); c.arc(x + 5, y - 24.5, 3, 0, Math.PI * 2); c.fill()
  }
  const pops = new Map(state.vents.map(v => [v.vent, v.ago]))
  for (const [id, vent] of Object.entries(world.vents)) {
    const [x, y] = vent.pos
    const ago = pops.get(id)
    const lift = ago !== undefined ? Math.max(0, Math.sin(Math.min(1, ago / 0.6) * Math.PI)) * 12 : 0
    c.fillStyle = '#16191d'; c.beginPath(); c.roundRect(x - 23, y - 13, 46, 26, 6); c.fill()
    c.save(); c.translate(x, y - lift)
    c.beginPath(); c.roundRect(-23, -13, 46, 26, 6); inked(c, '#a2adb4')
    c.fillStyle = '#56626a'; for (let i = -7; i <= 7; i += 4.6) { c.beginPath(); c.roundRect(-16, i - 1.2, 32, 2.6, 1.3); c.fill() }
    c.restore()
    if (s.highlight === id) outline(c, vent.pos, '#ff4b4b', 56, 36)
  }
}

function drawShadow(c: CanvasRenderingContext2D, s: Scene, view: View, layer: HTMLCanvasElement) {
  const [cx, cy] = s.camera
  if (layer.width !== c.canvas.width || layer.height !== c.canvas.height) {
    layer.width = c.canvas.width; layer.height = c.canvas.height
  }
  const l = layer.getContext('2d')!
  l.setTransform(1, 0, 0, 1, 0, 0)
  l.globalCompositeOperation = 'source-over'
  l.clearRect(0, 0, layer.width, layer.height)
  l.fillStyle = 'rgba(10,12,16,0.5)'
  l.fillRect(0, 0, layer.width, layer.height)
  l.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr,
    view.width * view.dpr / 2 - cx * view.scale * view.dpr, view.height * view.dpr / 2 - cy * view.scale * view.dpr)
  const me = s.actors.find(a => a.id === s.selfId)
  const [ox, oy] = me ? [me.x, me.y - 8] : s.camera
  const poly = visibilityPolygon(ox, oy, s.vision, s.grid.segments(s.closed), 26)
  l.globalCompositeOperation = 'destination-out'
  const gradient = l.createRadialGradient(ox, oy, s.vision * 0.86, ox, oy, s.vision)
  gradient.addColorStop(0, 'rgba(0,0,0,1)')
  gradient.addColorStop(1, 'rgba(0,0,0,0)')
  l.fillStyle = gradient
  l.beginPath()
  poly.forEach(([x, y], i) => (i ? l.lineTo(x, y) : l.moveTo(x, y)))
  l.closePath()
  l.fill()
  l.beginPath(); l.arc(ox, oy - 20, 40, 0, Math.PI * 2); l.fillStyle = 'rgba(0,0,0,1)'; l.fill()
  c.save()
  c.setTransform(1, 0, 0, 1, 0, 0)
  c.drawImage(layer, 0, 0)
  c.restore()
}

function drawActor(c: CanvasRenderingContext2D, a: Scene['actors'][number], s: Scene) {
  const pet = s.pets.get(a.id)
  if (pet && !a.ghost) drawPet(c, a.pet, pet[0], pet[1], s.time, a.color)
  if (a.scanning) {
    c.save(); c.strokeStyle = '#7fd8ff'; c.lineWidth = 3; c.globalAlpha = 0.8
    const r = 10 + ((s.time / 12) % 30)
    c.beginPath(); c.ellipse(a.x, a.y, r, r / 3, 0, 0, Math.PI * 2); c.stroke()
    c.fillStyle = '#7fd8ff22'; c.fillRect(a.x - 24, a.y - 70 + ((s.time / 8) % 60), 48, 4)
    c.restore()
  }
  drawBot(c, a, a.x, a.y, { facing: a.facing, walk: a.walk, ghost: a.ghost, alpha: a.ghost ? 0.55 : 1, bob: a.ghost ? Math.sin(s.time / 300) * 4 - 6 : undefined })
}

function drawLabel(c: CanvasRenderingContext2D, a: Scene['actors'][number], s: Scene) {
  drawName(c, a.name, a.x, a.y - 66, a.id === s.selfId ? '#ffffff' : '#e5efff')
}

export function render(c: CanvasRenderingContext2D, s: Scene, view: View, layer: HTMLCanvasElement) {
  const [cx, cy] = s.camera
  c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
  drawSpace(c, view, s.camera, s.time)
  c.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr,
    view.width * view.dpr / 2 - cx * view.scale * view.dpr, view.height * view.dpr / 2 - cy * view.scale * view.dpr)
  const halfW = view.width / view.scale / 2 + 80, halfH = view.height / view.scale / 2 + 80
  const t = s.grid.tile
  const bounds: [number, number, number, number] = [
    Math.max(0, Math.floor((cx - halfW) / t)), Math.max(0, Math.floor((cy - halfH) / t)),
    Math.min(s.grid.cols - 1, Math.ceil((cx + halfW) / t)), Math.min(s.grid.rows - 1, Math.ceil((cy + halfH) / t)),
  ]
  drawTiles(c, s.grid, bounds, s.closed)
  drawProps(c, s.grid, s.time)
  drawObjects(c, s)
  for (const b of s.state.bodies as Body[]) drawBody(c, b.color, b.x, b.y, s.time)
  const actors = [...s.actors].filter(a => !(a.id === s.selfId && s.hideSelf)).sort((a, b) => a.y - b.y)
  for (const a of actors.filter(a => !a.ghost)) drawActor(c, a, s)
  if (s.fog) drawShadow(c, s, view, layer)
  c.setTransform(view.scale * view.dpr, 0, 0, view.scale * view.dpr,
    view.width * view.dpr / 2 - cx * view.scale * view.dpr, view.height * view.dpr / 2 - cy * view.scale * view.dpr)
  for (const a of actors.filter(a => a.ghost)) drawActor(c, a, s)
  for (const a of actors) drawLabel(c, a, s)
  c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
}

/** Edge-of-screen arrows towards off-screen targets. */
export function drawArrows(c: CanvasRenderingContext2D, s: Scene, view: View, targets: { pos: Point; color: string }[]) {
  const [cx, cy] = s.camera
  c.setTransform(view.dpr, 0, 0, view.dpr, 0, 0)
  for (const { pos, color } of targets) {
    const sx = view.width / 2 + (pos[0] - cx) * view.scale, sy = view.height / 2 + (pos[1] - cy) * view.scale
    const margin = 44
    if (sx > margin && sy > margin && sx < view.width - margin && sy < view.height - margin) continue
    const angle = Math.atan2(sy - view.height / 2, sx - view.width / 2)
    const hx = view.width / 2 - margin, hy = view.height / 2 - margin
    const k = Math.min(hx / Math.abs(Math.cos(angle) || 1e-6), hy / Math.abs(Math.sin(angle) || 1e-6))
    const x = view.width / 2 + Math.cos(angle) * k, y = view.height / 2 + Math.sin(angle) * k
    c.save(); c.translate(x, y); c.rotate(angle)
    c.fillStyle = color; c.strokeStyle = '#000a'; c.lineWidth = 3
    c.beginPath(); c.moveTo(16, 0); c.lineTo(-10, -12); c.lineTo(-4, 0); c.lineTo(-10, 12); c.closePath()
    c.stroke(); c.fill(); c.restore()
  }
}
