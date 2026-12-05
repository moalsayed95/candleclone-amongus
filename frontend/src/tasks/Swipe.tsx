import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { intBelow, rngFor } from './rng'
import { clamp, cx, type GameProps } from './shared'

const MIN_MS = 700
const MAX_MS = 1600

type Tone = 'idle' | 'good' | 'bad'
type Drag = { grab: number; started: number }

export function Swipe({ seed, done, finish, fail, click }: GameProps) {
  const badgeId = useMemo(() => {
    const rand = rngFor(seed, 'swipe')
    return `${String.fromCharCode(65 + intBelow(rand, 26))}${String.fromCharCode(65 + intBelow(rand, 26))}-${1000 + intBelow(rand, 9000)}`
  }, [seed])
  const trackRef = useRef<HTMLDivElement>(null)
  const badgeRef = useRef<HTMLDivElement>(null)
  const drag = useRef<Drag | null>(null)
  const [x, setX] = useState(0)
  const [dragging, setDragging] = useState(false)
  const [msg, setMsg] = useState<{ text: string; tone: Tone }>({ text: 'Drag your badge through the reader', tone: 'idle' })

  const travel = () => {
    const track = trackRef.current
    const badge = badgeRef.current
    return track && badge ? Math.max(1, track.clientWidth - badge.offsetWidth) : 1
  }

  const reset = (text: string) => {
    drag.current = null
    setDragging(false)
    setX(0)
    setMsg({ text, tone: 'bad' })
    fail()
  }

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (done || x > 2 || !trackRef.current) return
    e.currentTarget.setPointerCapture(e.pointerId)
    drag.current = { grab: e.clientX - trackRef.current.getBoundingClientRect().left, started: 0 }
    setDragging(true)
    setMsg({ text: 'Reading…', tone: 'idle' })
    click()
  }

  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current
    if (!d || !trackRef.current) return
    const max = travel()
    const nx = clamp(e.clientX - trackRef.current.getBoundingClientRect().left - d.grab, 0, max)
    if (!d.started && nx > 3) d.started = performance.now()
    setX(nx)
    if (nx < max) return
    const ms = performance.now() - (d.started || performance.now())
    if (ms < MIN_MS) return reset('Too fast — keep a steady pace')
    if (ms > MAX_MS) return reset('Too slow — keep it moving')
    drag.current = null
    setDragging(false)
    setMsg({ text: 'Badge verified', tone: 'good' })
    finish()
  }

  const up = () => {
    if (!drag.current) return
    if (drag.current.started) reset('Incomplete pass — start again from the left')
    else {
      drag.current = null
      setDragging(false)
      setX(0)
      setMsg({ text: 'Drag your badge through the reader', tone: 'idle' })
    }
  }

  return (
    <div className="mg-game">
      <div className={cx('mg-swipe-screen', `mg-swipe-screen--${msg.tone}`)} role="status">
        {msg.text}
      </div>
      <div ref={trackRef} className="mg-swipe-track">
        <div className="mg-swipe-reader" aria-hidden="true">
          <span className={cx('mg-swipe-led', `mg-swipe-led--${msg.tone}`)} />
          <span className="mg-swipe-slot" />
        </div>
        <div
          ref={badgeRef}
          className={cx('mg-swipe-badge', dragging && 'mg-swipe-badge--drag')}
          style={{ transform: `translateX(${x}px)` }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          <svg viewBox="0 0 40 40" className="mg-swipe-emblem" aria-hidden="true">
            <circle cx="20" cy="20" r="7" />
            <ellipse cx="20" cy="20" rx="17" ry="7" transform="rotate(-25 20 20)" />
          </svg>
          <span className="mg-swipe-badge-text">
            <b>CREW PASS</b>
            <small>{badgeId}</small>
          </span>
          <span className="mg-swipe-stripe" />
        </div>
      </div>
      <p className="mg-hint">Start at the left edge and pull the badge fully past the reader.</p>
    </div>
  )
}
