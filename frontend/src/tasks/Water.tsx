import { useEffect, useState, type PointerEvent } from 'react'
import { cx, useFrame, type GameProps } from './shared'

const FILL_MS = 1000
const PLANTS = 3

export function Water({ done, finish, click }: GameProps) {
  const [picked, setPicked] = useState(false)
  const [pouring, setPouring] = useState(false)
  const [levels, setLevels] = useState(() => Array<number>(PLANTS).fill(0))
  const open = levels.findIndex((l) => l < 1)
  const full = open < 0
  const current = full ? PLANTS - 1 : open

  useFrame((dt) => {
    setLevels((prev) => {
      const i = prev.findIndex((l) => l < 1)
      if (i < 0) return prev
      return prev.map((l, j) => (j === i ? Math.min(1, l + dt / FILL_MS) : l))
    })
  }, pouring && !done)

  useEffect(() => {
    if (full) finish()
  }, [full, finish])

  const down = (e: PointerEvent<HTMLButtonElement>) => {
    if (done) return
    click()
    if (!picked) {
      setPicked(true)
      return
    }
    e.currentTarget.setPointerCapture(e.pointerId)
    setPouring(true)
  }
  const stop = () => setPouring(false)

  return (
    <div className="mg-game">
      <p className="mg-hint">{picked ? 'Hold the can to pour into each planter.' : 'Tap the watering can to pick it up.'}</p>
      <div className="mg-water">
        <div className="mg-water-rail">
          <button
            type="button"
            className={cx('mg-water-can', picked && 'mg-water-can--held', pouring && 'mg-water-can--pour')}
            style={{ left: picked ? `${(current + 0.5) * (100 / PLANTS)}%` : '88%' }}
            aria-label={picked ? 'Hold to pour' : 'Pick up watering can'}
            onPointerDown={down}
            onPointerUp={stop}
            onPointerCancel={stop}
            onLostPointerCapture={stop}
            onContextMenu={(e) => e.preventDefault()}
          >
            <svg viewBox="0 0 64 48" aria-hidden="true">
              <path d="M14 16h28v24a4 4 0 0 1 -4 4h-20a4 4 0 0 1 -4 -4z" className="mg-water-can-body" />
              <path d="M41 22L58 9L62 13L42 32Z" className="mg-water-can-body" />
              <path d="M20 16c0 -10 16 -10 16 0" className="mg-water-can-handle" />
            </svg>
            {pouring && (
              <span className="mg-water-drops" aria-hidden="true">
                <i />
                <i />
                <i />
              </span>
            )}
          </button>
        </div>
        <div className="mg-water-beds">
          {levels.map((l, i) => (
            <figure key={i} className={cx('mg-water-plant', l >= 1 && 'mg-water-plant--full')}>
              <svg viewBox="0 0 60 70" aria-hidden="true">
                <g style={{ transform: `scale(${0.35 + l * 0.65})`, transformOrigin: '30px 48px' }}>
                  <path d="M30 48V22" className="mg-water-stem" />
                  <path d="M30 34c-12 0 -16 -8 -16 -14c8 0 16 4 16 14z" className="mg-water-leaf" />
                  <path d="M30 28c10 0 15 -8 15 -14c-8 0 -15 4 -15 14z" className="mg-water-leaf" />
                  <circle cx="30" cy="18" r={l >= 1 ? 6 : 0} className="mg-water-bloom" />
                </g>
                <path d="M14 48h32l-4 20h-24z" className="mg-water-pot" />
              </svg>
              <div className="mg-meter mg-meter--thin">
                <div className="mg-meter-fill" style={{ width: `${l * 100}%` }} />
              </div>
            </figure>
          ))}
        </div>
      </div>
    </div>
  )
}
