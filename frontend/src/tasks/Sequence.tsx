import { useMemo, useState } from 'react'
import { rngFor, shuffled } from './rng'
import { cx, useFlash, type GameProps } from './shared'

const COUNT = 10

export function Sequence({ seed, done, finish, fail, click }: GameProps) {
  const order = useMemo(
    () => shuffled(Array.from({ length: COUNT }, (_, i) => i + 1), rngFor(seed, 'sequence')),
    [seed],
  )
  const [next, setNext] = useState(1)
  const [wrong, flashWrong] = useFlash(500)

  const press = (n: number) => {
    if (done || n < next) return
    if (n !== next) {
      setNext(1)
      flashWrong()
      fail()
      return
    }
    click()
    setNext(n + 1)
    if (n === COUNT) finish()
  }

  return (
    <div className="mg-game">
      <p className="mg-hint">Wake the nodes in order, 1 through 10. A wrong node restarts the boot.</p>
      <div className="mg-seq-pips" aria-hidden="true">
        {Array.from({ length: COUNT }, (_, i) => (
          <span key={i} className={cx('mg-seq-pip', i + 1 < next && 'mg-seq-pip--on', wrong && 'mg-seq-pip--bad')} />
        ))}
      </div>
      <div className={cx('mg-seq-grid', wrong && 'mg-seq-grid--bad')}>
        {order.map((n) => (
          <button
            key={n}
            type="button"
            className={cx('mg-seq-key', n < next && 'mg-seq-key--on')}
            onPointerDown={(e) => {
              e.preventDefault()
              press(n)
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault()
                press(n)
              }
            }}
          >
            {n}
          </button>
        ))}
      </div>
      <p className="mg-readout">{next > COUNT ? 'Boot sequence complete' : `Next node: ${next}`}</p>
    </div>
  )
}
