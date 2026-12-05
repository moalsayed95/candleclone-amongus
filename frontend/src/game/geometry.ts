import type { MapData, Point } from '../types'

export type Segment = [number, number, number, number]

export class Grid {
  readonly tile: number
  readonly cols: number
  readonly rows: number
  readonly cells: Uint8Array
  readonly doorAt = new Map<number, string>()
  private segmentCache = new Map<string, Segment[]>()
  readonly data: MapData
  readonly radius: number

  constructor(data: MapData, radius: number) {
    this.data = data
    this.radius = radius
    this.tile = data.tile
    this.cols = data.cols
    this.rows = data.rows
    this.cells = new Uint8Array(this.cols * this.rows)
    data.grid.forEach((row, r) => { for (let c = 0; c < row.length; c++) this.cells[r * this.cols + c] = row[c] === '1' ? 1 : 0 })
    for (const door of data.doors) {
      const [x, y, w, h] = door.rect
      for (let r = y; r < y + h; r++) for (let c = x; c < x + w; c++) this.doorAt.set(r * this.cols + c, door.room)
    }
  }

  get width() { return this.cols * this.tile }
  get height() { return this.rows * this.tile }

  solid(c: number, r: number, closed: ReadonlySet<string>) {
    if (c < 0 || r < 0 || c >= this.cols || r >= this.rows) return true
    const i = r * this.cols + c
    if (!this.cells[i]) return true
    const room = this.doorAt.get(i)
    return room !== undefined && closed.has(room)
  }

  walkable(x: number, y: number, closed: ReadonlySet<string>, ghost = false, radius = this.radius) {
    if (ghost) return x >= this.tile / 2 && y >= this.tile / 2 && x <= this.width - this.tile / 2 && y <= this.height - this.tile / 2
    for (const [dx, dy] of OFFSETS) {
      if (this.solid(Math.floor((x + dx * radius) / this.tile), Math.floor((y + dy * radius) / this.tile), closed)) return false
    }
    return true
  }

  lineOfSight(ax: number, ay: number, bx: number, by: number, closed: ReadonlySet<string>) {
    let c = Math.floor(ax / this.tile), r = Math.floor(ay / this.tile)
    const ec = Math.floor(bx / this.tile), er = Math.floor(by / this.tile)
    const dx = bx - ax, dy = by - ay
    const sc = dx > 0 ? 1 : -1, sr = dy > 0 ? 1 : -1
    let tc = dx ? ((c + (sc > 0 ? 1 : 0)) * this.tile - ax) / dx : Infinity
    let tr = dy ? ((r + (sr > 0 ? 1 : 0)) * this.tile - ay) / dy : Infinity
    const dc = dx ? this.tile / Math.abs(dx) : Infinity, dr = dy ? this.tile / Math.abs(dy) : Infinity
    for (let i = 0; i < this.cols + this.rows + 2; i++) {
      if (this.solid(c, r, closed)) return false
      if (c === ec && r === er) return true
      if (tc < tr) { if (tc > 1) return true; c += sc; tc += dc } else { if (tr > 1) return true; r += sr; tr += dr }
    }
    return true
  }

  roomAt(x: number, y: number) {
    const c = x / this.tile, r = y / this.tile
    return this.data.rooms.find(({ rect: [rx, ry, rw, rh] }) => c >= rx && c < rx + rw && r >= ry && r < ry + rh)
  }

  /** Boundary edges between open and solid tiles, merged into long runs. */
  segments(closed: ReadonlySet<string>): Segment[] {
    const key = [...closed].sort().join(',')
    const cached = this.segmentCache.get(key)
    if (cached) return cached
    const t = this.tile, out: Segment[] = []
    const open = (c: number, r: number) => !this.solid(c, r, closed)
    for (let r = 0; r <= this.rows; r++) {
      let start = -1, side = 0
      for (let c = 0; c <= this.cols; c++) {
        const above = c < this.cols && open(c, r - 1), below = c < this.cols && open(c, r)
        const s = above !== below ? (above ? 1 : 2) : 0
        if (s !== side) { if (side) out.push([start * t, r * t, c * t, r * t]); start = c; side = s }
      }
    }
    for (let c = 0; c <= this.cols; c++) {
      let start = -1, side = 0
      for (let r = 0; r <= this.rows; r++) {
        const left = r < this.rows && open(c - 1, r), right = r < this.rows && open(c, r)
        const s = left !== right ? (left ? 1 : 2) : 0
        if (s !== side) { if (side) out.push([c * t, start * t, c * t, r * t]); start = r; side = s }
      }
    }
    this.segmentCache.set(key, out)
    return out
  }

  /** Slide along walls by resolving each axis independently. */
  step(x: number, y: number, dx: number, dy: number, closed: ReadonlySet<string>, ghost: boolean): Point {
    const stuck = !this.walkable(x, y, closed, ghost)
    const free = stuck ? new Set<string>() : closed
    let nx = x, ny = y
    if (dx && this.walkable(x + dx, y, free, ghost)) nx = x + dx
    if (dy && this.walkable(nx, y + dy, free, ghost)) ny = y + dy
    return [nx, ny]
  }
}

const OFFSETS: Point[] = [[0, 0], [1, 0], [-1, 0], [0, 1], [0, -1], [0.7, 0.7], [-0.7, 0.7], [0.7, -0.7], [-0.7, -0.7]]

function cast(ox: number, oy: number, angle: number, segments: Segment[], radius: number, bleed: number): Point {
  const dx = Math.cos(angle), dy = Math.sin(angle)
  let best = radius
  for (const [x1, y1, x2, y2] of segments) {
    const sx = x2 - x1, sy = y2 - y1
    const denom = dx * sy - dy * sx
    if (Math.abs(denom) < 1e-9) continue
    const t = ((x1 - ox) * sy - (y1 - oy) * sx) / denom
    const u = ((x1 - ox) * dy - (y1 - oy) * dx) / denom
    if (t > 0 && t < best && u >= 0 && u <= 1) best = t
  }
  // Let light bleed a little into walls so their faces are lit, like a lamp on a surface.
  const reach = best < radius ? Math.min(radius, best + bleed) : best
  return [ox + dx * reach, oy + dy * reach]
}

/** Polygon of points visible from the origin within `radius`, used to cut the shadow layer. */
export function visibilityPolygon(ox: number, oy: number, radius: number, all: Segment[], bleed = 0): Point[] {
  const near = all.filter(([x1, y1, x2, y2]) =>
    Math.max(x1, x2) >= ox - radius && Math.min(x1, x2) <= ox + radius
    && Math.max(y1, y2) >= oy - radius && Math.min(y1, y2) <= oy + radius)
  const angles: number[] = []
  for (let i = 0; i < 72; i++) angles.push((i / 72) * Math.PI * 2)
  for (const [x1, y1, x2, y2] of near) {
    for (const [px, py] of [[x1, y1], [x2, y2]]) {
      if (Math.hypot(px - ox, py - oy) > radius * 1.05) continue
      const a = Math.atan2(py - oy, px - ox)
      angles.push(a - 0.0005, a, a + 0.0005)
    }
  }
  angles.sort((a, b) => a - b)
  return angles.map(a => cast(ox, oy, a, near, radius, bleed))
}
