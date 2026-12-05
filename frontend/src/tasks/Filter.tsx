import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { between, intBelow, rngFor } from './rng'
import { svgPoint, type GameProps } from './shared'

const W = 400
const H = 260
const INTAKE_X = 62

const SHAPES = [
  'M-14 -6L-4 -14L12 -10L15 4L4 13L-11 10Z',
  'M-12 -2C-14 -12 2 -16 8 -9C16 -9 15 6 8 9C3 16 -10 13 -9 5C-15 4 -14 0 -12 -2Z',
  'M-11 -6L0 -12L11 -6L11 6L0 12L-11 6Z M-4 0a4 4 0 1 0 8 0a4 4 0 1 0 -8 0',
]
const TINTS = ['#8a9aa8', '#a58f6d', '#7f8f7a', '#9c8aa3']

type Debris = { x: number; y: number; rot: number; shape: number; tint: string; scale: number }

export function Filter({ seed, done, finish, click }: GameProps) {
  const initial = useMemo(() => {
    const rand = rngFor(seed, 'filter')
    return Array.from({ length: 6 }, (_, i): Debris => ({
      x: 130 + (i % 3) * 88 + between(rand, -14, 14),
      y: 70 + Math.floor(i / 3) * 120 + between(rand, -22, 22),
      rot: between(rand, 0, 360),
      shape: intBelow(rand, SHAPES.length),
      tint: TINTS[intBelow(rand, TINTS.length)],
      scale: between(rand, 1, 1.5),
    }))
  }, [seed])
  const [items, setItems] = useState(initial)
  const [cleared, setCleared] = useState<number[]>([])
  const [active, setActive] = useState<{ id: number; dx: number; dy: number } | null>(null)
  const svgRef = useRef<SVGSVGElement>(null)

  const grab = (id: number) => (e: PointerEvent<SVGGElement>) => {
    if (done || active || !svgRef.current) return
    svgRef.current.setPointerCapture(e.pointerId)
    const p = svgPoint(svgRef.current, e)
    setActive({ id, dx: items[id].x - p.x, dy: items[id].y - p.y })
    click()
  }

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!active || !svgRef.current) return
    const p = svgPoint(svgRef.current, e)
    const x = Math.min(W - 10, p.x + active.dx)
    const y = Math.min(H - 10, Math.max(10, p.y + active.dy))
    setItems(items.map((it, i) => (i === active.id ? { ...it, x, y } : it)))
    if (x > INTAKE_X) return
    const next = [...cleared, active.id]
    setCleared(next)
    setActive(null)
    click()
    if (next.length === items.length) finish()
  }

  return (
    <div className="mg-game">
      <p className="mg-hint">Drag every piece of debris into the intake grille.</p>
      <svg
        ref={svgRef}
        className="mg-surface mg-filter"
        viewBox={`0 0 ${W} ${H}`}
        onPointerMove={move}
        onPointerUp={() => setActive(null)}
        onPointerCancel={() => setActive(null)}
      >
        <rect width={W} height={H} rx="12" className="mg-filter-bay" />
        <g className="mg-filter-intake">
          <rect x="6" y="20" width={INTAKE_X - 12} height={H - 40} rx="8" />
          {Array.from({ length: 9 }, (_, i) => (
            <line key={i} x1="14" x2={INTAKE_X - 14} y1={36 + i * 24} y2={36 + i * 24} />
          ))}
        </g>
        {[0, 1, 2].map((i) => (
          <path key={i} d={`M${INTAKE_X + 30} ${80 + i * 50}l14 -8v16z`} className="mg-filter-arrow" style={{ animationDelay: `${i * 0.3}s` }} />
        ))}
        {items.map((it, i) =>
          cleared.includes(i) ? null : (
            <g
              key={i}
              transform={`translate(${it.x} ${it.y}) rotate(${it.rot}) scale(${it.scale})`}
              className={active?.id === i ? 'mg-filter-debris mg-filter-debris--drag' : 'mg-filter-debris'}
              onPointerDown={grab(i)}
            >
              <circle r="20" className="mg-filter-hit" />
              <path d={SHAPES[it.shape]} fill={it.tint} fillRule="evenodd" />
            </g>
          ),
        )}
      </svg>
      <p className="mg-readout">
        {cleared.length} / {items.length} cleared
      </p>
    </div>
  )
}
