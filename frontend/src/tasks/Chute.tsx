import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { clamp, cx, useFrame, type GameProps } from './shared'

const PURGE_MS = 2500
const ENGAGE = 0.85

export function Chute({ done, finish, click }: GameProps) {
  const [pull, setPull] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [progress, setProgress] = useState(0)
  const trackRef = useRef<HTMLDivElement>(null)
  const grab = useRef({ y: 0, pull: 0 })
  const engaged = dragging && pull >= ENGAGE

  useFrame((dt) => setProgress((p) => Math.min(1, p + dt / PURGE_MS)), engaged && !done)

  useEffect(() => {
    if (progress >= 1) finish()
  }, [progress, finish])

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (done) return
    e.currentTarget.setPointerCapture(e.pointerId)
    grab.current = { y: e.clientY, pull }
    setDragging(true)
    click()
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging || !trackRef.current) return
    const travel = trackRef.current.clientHeight * 0.78 || 1
    setPull(clamp(grab.current.pull + (e.clientY - grab.current.y) / travel, 0, 1))
  }
  const release = () => {
    setDragging(false)
    setPull(0)
  }

  return (
    <div className="mg-game">
      <p className="mg-hint">Pull the lever all the way down and hold it until the chute is empty.</p>
      <div className="mg-chute">
        <div className={cx('mg-chute-shaft', engaged && 'mg-chute-shaft--open')} aria-hidden="true">
          <div className="mg-chute-hatch" />
          {Array.from({ length: 6 }, (_, i) => (
            <span
              key={i}
              className="mg-chute-junk"
              style={{ left: `${8 + i * 14}%`, top: `${48 + ((i * 29) % 34)}%`, animationDelay: `${i * 0.18}s`, opacity: 1 - progress }}
            />
          ))}
        </div>
        <div ref={trackRef} className="mg-chute-track">
          <div className="mg-chute-slot" />
          <div
            className={cx('mg-chute-lever', dragging && 'mg-chute-lever--drag', engaged && 'mg-chute-lever--on')}
            style={{ top: `${4 + pull * 78}%` }}
            onPointerDown={down}
            onPointerMove={move}
            onPointerUp={release}
            onPointerCancel={release}
          />
        </div>
      </div>
      <div className="mg-meter">
        <div className="mg-meter-fill" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="mg-readout">{engaged ? 'Purging…' : 'Lever up'} {Math.round(progress * 100)}%</p>
    </div>
  )
}
