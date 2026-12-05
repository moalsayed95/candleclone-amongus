import { useEffect, useRef, useState, type PointerEvent } from 'react'
import { cx, useFrame, type GameProps } from './shared'

const FILL_MS = 3000

export function Fuel({ step, done, finish, click, play }: GameProps) {
  const [level, setLevel] = useState(0)
  const [holding, setHolding] = useState(false)
  const quarter = useRef(0)
  const loading = step > 0

  useFrame((dt) => setLevel((l) => Math.min(1, l + dt / FILL_MS)), holding && !done)

  useEffect(() => {
    const q = Math.floor(level * 4)
    if (q > quarter.current && level < 1) play('tick')
    quarter.current = q
    if (level >= 1) finish()
  }, [level, finish, play])

  const press = (e: PointerEvent<HTMLButtonElement>) => {
    if (done) return
    e.currentTarget.setPointerCapture(e.pointerId)
    setHolding(true)
    click()
  }
  const release = () => setHolding(false)
  const pct = Math.round(level * 100)

  return (
    <div className="mg-game">
      <p className="mg-hint">{loading ? 'Load the engine' : 'Fill the canister'} — hold the pump; releasing pauses the flow.</p>
      <div className="mg-fuel-rig">
        {loading && <Tank label="Canister" level={1 - level} small />}
        {loading && <div className={cx('mg-fuel-pipe', holding && 'mg-fuel-pipe--flow')} aria-hidden="true" />}
        <Tank label={loading ? 'Engine tank' : 'Canister'} level={level} />
      </div>
      <button
        type="button"
        className={cx('mg-btn', 'mg-btn--hold', holding && 'mg-btn--active')}
        onPointerDown={press}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onContextMenu={(e) => e.preventDefault()}
      >
        {holding ? 'Pumping…' : 'Hold to pump'}
      </button>
      <p className="mg-readout">{pct}% full</p>
    </div>
  )
}

function Tank({ label, level, small }: { label: string; level: number; small?: boolean }) {
  return (
    <figure className={cx('mg-fuel-tank', small && 'mg-fuel-tank--small')}>
      <div className="mg-fuel-glass">
        <div className="mg-fuel-liquid" style={{ height: `${level * 100}%` }} />
        {[0.25, 0.5, 0.75].map((m) => (
          <span key={m} className="mg-fuel-mark" style={{ bottom: `${m * 100}%` }} />
        ))}
      </div>
      <figcaption className="mg-svg-label">{label}</figcaption>
    </figure>
  )
}
