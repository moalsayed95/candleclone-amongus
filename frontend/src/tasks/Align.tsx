import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { between, rngFor } from './rng'
import { clamp, cx, type GameProps } from './shared'

const BAND = 0.12

export function Align({ seed, done, finish, click }: GameProps) {
  const start = useMemo(() => {
    const rand = rngFor(seed, 'align')
    return (rand() < 0.5 ? -1 : 1) * between(rand, 0.45, 0.9)
  }, [seed])
  const [value, setValue] = useState(start)
  const [dragging, setDragging] = useState(false)
  const trackRef = useRef<HTMLDivElement>(null)
  const grab = useRef({ y: 0, v: 0 })
  const inBand = Math.abs(value) <= BAND

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (done) return
    e.currentTarget.setPointerCapture(e.pointerId)
    grab.current = { y: e.clientY, v: value }
    setDragging(true)
    click()
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || !trackRef.current) return
    const h = trackRef.current.clientHeight || 1
    setValue(clamp(grab.current.v + ((e.clientY - grab.current.y) / h) * 2, -1, 1))
  }
  const up = () => {
    if (!dragging) return
    setDragging(false)
    if (inBand) {
      setValue(0)
      finish()
    } else click()
  }

  return (
    <div className="mg-game">
      <p className="mg-hint">Drag the trim handle into the green band and let go.</p>
      <div className="mg-align">
        <svg className="mg-align-view" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="88" className="mg-align-scope" />
          <line x1="12" y1="100" x2="188" y2="100" className="mg-align-guide" />
          <g transform={`rotate(${value * 35} 100 100)`}>
            <path d="M60 82h48l26 -10v56l-26 -10h-48z" className={cx('mg-align-nozzle', inBand && 'mg-align-nozzle--ok')} />
            <path d="M134 86l46 14l-46 14z" className={cx('mg-align-plume', inBand && 'mg-align-plume--ok')} />
          </g>
        </svg>
        <div ref={trackRef} className="mg-align-track">
          <div className="mg-align-band" style={{ top: `${50 - BAND * 50}%`, height: `${BAND * 100}%` }} />
          <div
            className={cx('mg-align-handle', dragging && 'mg-align-handle--drag', inBand && 'mg-align-handle--ok')}
            style={{ top: `${(value + 1) * 50}%` }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={up}
            onPointerCancel={up}
          />
        </div>
      </div>
      <p className="mg-readout">Trim offset {(value * 35).toFixed(1)}°</p>
    </div>
  )
}
