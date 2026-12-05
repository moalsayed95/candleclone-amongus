import { useMemo, useState } from 'react'
import { between, rngFor } from './rng'
import { cx, useFlash, useFrame, type GameProps } from './shared'

const ARC = 50

type Dial = { speed: number; zone: number; start: number }

const polar = (deg: number, r: number) => {
  const a = ((deg - 90) * Math.PI) / 180
  return `${50 + r * Math.cos(a)} ${50 + r * Math.sin(a)}`
}
const arcPath = (from: number, to: number, r: number) => `M${polar(from, r)}A${r} ${r} 0 0 1 ${polar(to, r)}`
const gap = (a: number, b: number) => Math.abs((((a - b) % 360) + 540) % 360 - 180)

export function Calibrate({ seed, done, finish, fail, click }: GameProps) {
  const dials = useMemo(() => {
    const rand = rngFor(seed, 'calibrate')
    return Array.from({ length: 3 }, (_, i): Dial => {
      const zone = between(rand, 0, 360)
      return {
        speed: (i % 2 ? -1 : 1) * between(rand, 90 + i * 25, 150 + i * 35),
        zone,
        start: (zone + between(rand, 90, 270)) % 360,
      }
    })
  }, [seed])
  const [angles, setAngles] = useState(() => dials.map((d) => d.start))
  const [locked, setLocked] = useState([false, false, false])
  const [missFlash, flashMiss] = useFlash(450)
  const [missed, setMissed] = useState(-1)

  useFrame((dt) => {
    setAngles((prev) => prev.map((a, i) => (locked[i] ? a : (a + (dials[i].speed * dt) / 1000 + 360) % 360)))
  }, !done)

  const press = (i: number) => {
    if (done || locked[i]) return
    if (gap(angles[i], dials[i].zone) > ARC / 2) {
      setMissed(i)
      flashMiss()
      fail()
      return
    }
    click()
    const next = locked.map((l, j) => l || j === i)
    setLocked(next)
    if (next.every(Boolean)) finish()
  }

  return (
    <div className="mg-game">
      <p className="mg-hint">Lock each needle while it sweeps through its green arc.</p>
      <div className="mg-cal-row">
        {dials.map((d, i) => (
          <div key={i} className={cx('mg-cal-dial', locked[i] && 'mg-cal-dial--locked', missFlash && missed === i && 'mg-cal-dial--miss')}>
            <svg viewBox="0 0 100 100" aria-hidden="true">
              <circle cx="50" cy="50" r="44" className="mg-cal-face" />
              {Array.from({ length: 24 }, (_, t) => (
                <line key={t} x1="50" y1="9" x2="50" y2={t % 6 ? 13 : 16} transform={`rotate(${t * 15} 50 50)`} className="mg-cal-tick" />
              ))}
              <path d={arcPath(d.zone - ARC / 2, d.zone + ARC / 2, 37)} className="mg-cal-zone" />
              <line x1="50" y1="50" x2="50" y2="12" transform={`rotate(${angles[i]} 50 50)`} className="mg-cal-needle" />
              <circle cx="50" cy="50" r="5" className="mg-cal-hub" />
            </svg>
            <button type="button" className="mg-btn mg-btn--small" disabled={locked[i]} onClick={() => press(i)}>
              {locked[i] ? 'Locked' : 'Lock'}
            </button>
          </div>
        ))}
      </div>
      <p className="mg-readout">{locked.filter(Boolean).length} / 3 gauges tuned</p>
    </div>
  )
}
