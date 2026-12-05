import { useCallback, useEffect, useRef, useState, type PointerEvent } from 'react'
import { cx, useLatest, type GameProps } from './shared'

export function Reactor({ data, click, onAction }: GameProps) {
  const [pressing, setPressing] = useState(false)
  const holding = useRef(false)
  const actionRef = useLatest(onAction)
  const held = !!data.held
  const partner = !!data.partner

  const release = useCallback(() => {
    if (!holding.current) return
    holding.current = false
    setPressing(false)
    actionRef.current('release')
  }, [actionRef])

  useEffect(
    () => () => {
      if (!holding.current) return
      holding.current = false
      actionRef.current('release')
    },
    [actionRef],
  )

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (holding.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    holding.current = true
    setPressing(true)
    click()
    actionRef.current('hold')
  }

  // Pointer capture suppresses pointerleave, so treat sliding off the pad as letting go.
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!holding.current) return
    const r = e.currentTarget.getBoundingClientRect()
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) release()
  }

  const status = !held ? 'Place your hand on the scanner' : partner ? 'Sync achieved' : 'Waiting for second scanner…'

  return (
    <div className="mg-game">
      <p className={cx('mg-reactor-status', held && partner && 'mg-reactor-status--sync')} role="status">
        {status}
      </p>
      <div
        className={cx('mg-reactor-pad', (pressing || held) && 'mg-reactor-pad--active', held && partner && 'mg-reactor-pad--sync')}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={release}
        onPointerCancel={release}
        onPointerLeave={release}
        onLostPointerCapture={release}
        onContextMenu={(e) => e.preventDefault()}
      >
        <svg viewBox="0 0 200 200" aria-hidden="true">
          <path d="M100 8L180 54V146L100 192L20 146V54Z" className="mg-reactor-hex" />
          {[22, 36, 50, 64].map((r) => (
            <path key={r} d={`M${100 - r} 108a${r} ${r} 0 0 1 ${r * 2} 0`} className="mg-reactor-ridge" />
          ))}
          <circle cx="100" cy="108" r="8" className="mg-reactor-ridge" />
          <rect x="34" y="96" width="132" height="5" rx="2.5" className="mg-reactor-sweep" />
        </svg>
      </div>
      <div className="mg-reactor-lamps">
        <span className={cx('mg-reactor-lamp', held && 'mg-reactor-lamp--on')}>Your scanner</span>
        <span className={cx('mg-reactor-lamp', partner && 'mg-reactor-lamp--on')}>Second scanner</span>
      </div>
    </div>
  )
}
