import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { between, rngFor } from './rng'
import { svgPoint, svgUnitsPerPixel, type GameProps } from './shared'

const W = 500
const H = 300
const SNAP_PX = 30
const GRAB = 40

type Pt = { x: number; y: number }

export function Chart({ seed, done, finish, click }: GameProps) {
  const { stars, points } = useMemo(() => {
    const rand = rngFor(seed, 'chart')
    const stars = Array.from({ length: 70 }, () => ({ x: rand() * W, y: rand() * H, r: between(rand, 0.4, 1.6) }))
    const points: Pt[] = []
    for (let i = 0; i < 4; i++) {
      let y = between(rand, 50, H - 50)
      if (i > 0 && Math.abs(y - points[i - 1].y) < 50) y = y > H / 2 ? y - 90 : y + 90
      points.push({ x: 60 + i * ((W - 120) / 3), y })
    }
    return { stars, points }
  }, [seed])
  const [reached, setReached] = useState(0)
  const [ship, setShip] = useState<Pt>(points[0])
  const [dragging, setDragging] = useState(false)
  const svgRef = useRef<SVGSVGElement>(null)
  const target = points[Math.min(reached + 1, points.length - 1)]
  const heading = (Math.atan2(target.y - ship.y, target.x - ship.x) * 180) / Math.PI

  const down = (e: PointerEvent<SVGSVGElement>) => {
    if (done || !svgRef.current) return
    const p = svgPoint(svgRef.current, e)
    if (Math.hypot(p.x - ship.x, p.y - ship.y) > GRAB) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setDragging(true)
    click()
  }

  const move = (e: PointerEvent<SVGSVGElement>) => {
    if (!dragging || !svgRef.current) return
    const p = svgPoint(svgRef.current, e)
    const next = points[reached + 1]
    if (next && Math.hypot(p.x - next.x, p.y - next.y) <= SNAP_PX * svgUnitsPerPixel(svgRef.current)) {
      setReached(reached + 1)
      setShip(next)
      click()
      if (reached + 1 === points.length - 1) {
        setDragging(false)
        finish()
      }
      return
    }
    setShip(p)
  }

  const up = () => {
    if (!dragging) return
    setDragging(false)
    setShip(points[reached])
  }

  return (
    <div className="mg-game">
      <p className="mg-hint">Drag the ship along each waypoint in order.</p>
      <svg
        ref={svgRef}
        className="mg-surface mg-chart"
        viewBox={`0 0 ${W} ${H}`}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
      >
        <rect width={W} height={H} className="mg-chart-space" />
        {stars.map((s, i) => (
          <circle key={i} cx={s.x} cy={s.y} r={s.r} className="mg-chart-star" />
        ))}
        {points.slice(1).map((p, i) => (
          <line
            key={i}
            x1={points[i].x}
            y1={points[i].y}
            x2={p.x}
            y2={p.y}
            className={i < reached ? 'mg-chart-leg mg-chart-leg--done' : 'mg-chart-leg'}
          />
        ))}
        {points.map((p, i) => (
          <g key={i} transform={`translate(${p.x} ${p.y})`} className={i <= reached ? 'mg-chart-wp mg-chart-wp--done' : i === reached + 1 ? 'mg-chart-wp mg-chart-wp--next' : 'mg-chart-wp'}>
            <circle r="16" className="mg-chart-wp-halo" />
            <path d="M0 -8L8 0L0 8L-8 0Z" />
            <text y="-22" textAnchor="middle" className="mg-svg-label">
              NAV-{i + 1}
            </text>
          </g>
        ))}
        <g transform={`translate(${ship.x} ${ship.y}) rotate(${heading})`} className="mg-chart-ship">
          <circle r="20" className="mg-chart-ship-grab" />
          <path d="M14 0L-10 -10L-5 0L-10 10Z" />
        </g>
      </svg>
      <p className="mg-readout">
        Waypoint {Math.min(reached + 1, points.length)} of {points.length}
      </p>
    </div>
  )
}
