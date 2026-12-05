import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { rngFor, shuffled } from './rng'
import { svgPoint, type GameProps } from './shared'

const CONDUITS = [
  { name: 'Amber', color: '#ffd16a', glyph: 'M-5 4L0 -5L5 4Z' },
  { name: 'Teal', color: '#7ce9c4', glyph: 'M-5 0a5 5 0 1 0 10 0a5 5 0 1 0 -10 0' },
  { name: 'Coral', color: '#ff826b', glyph: 'M-5 -5H5V5H-5Z' },
  { name: 'Violet', color: '#b79aff', glyph: 'M0 -6L6 0L0 6L-6 0Z' },
]
const LX = 52
const RX = 348
const HIT = 30
const rowY = (i: number) => 46 + i * 62

const tube = (x1: number, y1: number, x2: number, y2: number) => {
  const mid = (x1 + x2) / 2
  return `M${x1} ${y1}C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`
}

type Drag = { id: number; row: number; x: number; y: number }

export function Wires({ seed, done, finish, fail, click }: GameProps) {
  const { left, right } = useMemo(() => {
    const rand = rngFor(seed, 'wires')
    const left = shuffled([0, 1, 2, 3], rand)
    let right = shuffled([0, 1, 2, 3], rand)
    if (right.every((id, i) => id === left[i])) right = [...right.slice(1), right[0]]
    return { left, right }
  }, [seed])
  const [linked, setLinked] = useState<number[]>([])
  const [drag, setDrag] = useState<Drag | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (done || drag || !svgRef.current) return
    const p = svgPoint(svgRef.current, e)
    const row = left.findIndex((id, i) => !linked.includes(id) && Math.hypot(p.x - LX, p.y - rowY(i)) < HIT)
    if (row < 0) return
    e.currentTarget.setPointerCapture(e.pointerId)
    click()
    setDrag({ id: left[row], row, x: p.x, y: p.y })
  }

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag || !svgRef.current) return
    const p = svgPoint(svgRef.current, e)
    setDrag({ ...drag, x: p.x, y: p.y })
  }

  const up = (e: PointerEvent<SVGSVGElement>) => {
    if (!drag || !svgRef.current) return
    const p = svgPoint(svgRef.current, e)
    setDrag(null)
    const row = right.findIndex((_, i) => Math.hypot(p.x - RX, p.y - rowY(i)) < HIT + 6)
    if (row < 0) return
    if (right[row] !== drag.id) {
      fail()
      return
    }
    const next = [...linked, drag.id]
    setLinked(next)
    click()
    if (next.length === CONDUITS.length) finish()
  }

  return (
    <div className="mg-game">
      <p className="mg-hint">Drag each conduit to the socket with the same colour and glyph.</p>
      <svg
        ref={svgRef}
        className="mg-surface mg-wires"
        viewBox="0 0 400 280"
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={() => setDrag(null)}
      >
        <rect className="mg-wires-bus" x="8" y="10" width="70" height="246" rx="10" />
        <rect className="mg-wires-bus" x="322" y="10" width="70" height="246" rx="10" />
        <text className="mg-svg-label" x="43" y="276" textAnchor="middle">SOURCE</text>
        <text className="mg-svg-label" x="357" y="276" textAnchor="middle">RELAY</text>
        {[0, 1, 2, 3].map((i) => (
          <line key={i} className="mg-wires-grid" x1="90" x2="310" y1={rowY(i)} y2={rowY(i)} />
        ))}
        {linked.map((id) => {
          const a = rowY(left.indexOf(id))
          const b = rowY(right.indexOf(id))
          return (
            <g key={id} className="mg-wires-tube">
              <path d={tube(LX + 14, a, RX - 14, b)} className="mg-wires-tube-shell" />
              <path d={tube(LX + 14, a, RX - 14, b)} stroke={CONDUITS[id].color} className="mg-wires-tube-core" />
            </g>
          )
        })}
        {drag && (
          <g className="mg-wires-tube mg-wires-tube--live">
            <path d={tube(LX + 14, rowY(drag.row), drag.x, drag.y)} className="mg-wires-tube-shell" />
            <path d={tube(LX + 14, rowY(drag.row), drag.x, drag.y)} stroke={CONDUITS[drag.id].color} className="mg-wires-tube-core" />
            <circle cx={drag.x} cy={drag.y} r="7" fill={CONDUITS[drag.id].color} />
          </g>
        )}
        {left.map((id, i) => (
          <Socket key={`l${id}`} x={LX} y={rowY(i)} id={id} lit={linked.includes(id) || drag?.id === id} />
        ))}
        {right.map((id, i) => (
          <Socket key={`r${id}`} x={RX} y={rowY(i)} id={id} lit={linked.includes(id)} />
        ))}
      </svg>
      <p className="mg-readout">
        {linked.length} / {CONDUITS.length} conduits linked
      </p>
    </div>
  )
}

function Socket({ x, y, id, lit }: { x: number; y: number; id: number; lit: boolean }) {
  const c = CONDUITS[id]
  return (
    <g transform={`translate(${x} ${y})`} className={lit ? 'mg-wires-socket mg-wires-socket--lit' : 'mg-wires-socket'}>
      <rect x="-22" y="-18" width="44" height="36" rx="8" className="mg-wires-plate" />
      <rect x="-15" y="-11" width="30" height="22" rx="5" fill={c.color} opacity={lit ? 1 : 0.55} />
      <path d={c.glyph} className="mg-wires-glyph" />
    </g>
  )
}
