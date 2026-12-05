import { useMemo, useRef, useState, type PointerEvent } from 'react'
import { between, mulberry32, rngFor } from './rng'
import { clamp, cx, useFrame, type GameProps } from './shared'

const TOLERANCE = 3
const LOCK_MS = 1000

export function Comms({ seed, done, finish, click }: GameProps) {
  const { target, start } = useMemo(() => {
    const rand = rngFor(seed, 'comms')
    const target = between(rand, 12, 88)
    const offset = between(rand, 30, 45)
    return { target, start: target > 50 ? target - offset : target + offset }
  }, [seed])
  const [freq, setFreq] = useState(start)
  const [lock, setLock] = useState(0)
  const [dragging, setDragging] = useState(false)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const noise = useRef(mulberry32(seed ^ 0x5eed))
  const grab = useRef({ x: 0, f: 0, width: 1 })
  const diff = Math.abs(freq - target)
  const clarity = 1 - clamp(diff / 40, 0, 1)

  useFrame((dt, now) => {
    setLock((l) => (diff <= TOLERANCE ? Math.min(LOCK_MS, l + dt) : 0))
    if (diff <= TOLERANCE && lock + dt >= LOCK_MS) finish()
    draw(canvasRef.current, clarity, now, noise.current)
  }, !done)

  const down = (e: PointerEvent<HTMLDivElement>) => {
    if (done) return
    e.currentTarget.setPointerCapture(e.pointerId)
    grab.current = { x: e.clientX, f: freq, width: e.currentTarget.clientWidth || 1 }
    setDragging(true)
    click()
  }
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (!dragging) return
    setFreq(clamp(grab.current.f + ((e.clientX - grab.current.x) / grab.current.width) * 100, 0, 100))
  }
  const up = () => setDragging(false)
  const locked = diff <= TOLERANCE

  return (
    <div className="mg-game">
      <p className="mg-hint">Drag the tuner sideways until the carrier wave comes through clean.</p>
      <canvas ref={canvasRef} className={cx('mg-comms-wave', locked && 'mg-comms-wave--lock')} />
      <div className="mg-comms-controls">
        <div
          className={cx('mg-comms-dial', dragging && 'mg-comms-dial--drag')}
          role="slider"
          tabIndex={0}
          aria-label="Frequency"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={Math.round(freq)}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
          onKeyDown={(e) => {
            if (done) return
            const delta = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0
            if (!delta) return
            e.preventDefault()
            setFreq((f) => clamp(f + delta, 0, 100))
          }}
        >
          <svg viewBox="0 0 120 120" aria-hidden="true">
            <circle cx="60" cy="60" r="54" className="mg-comms-bezel" />
            {Array.from({ length: 21 }, (_, i) => (
              <line key={i} x1="60" y1="9" x2="60" y2={i % 5 ? 14 : 18} transform={`rotate(${-135 + i * 13.5} 60 60)`} className="mg-comms-tick" />
            ))}
            <g transform={`rotate(${-135 + freq * 2.7} 60 60)`}>
              <circle cx="60" cy="60" r="38" className="mg-comms-knob" />
              <line x1="60" y1="60" x2="60" y2="26" className="mg-comms-pointer" />
            </g>
          </svg>
        </div>
        <div className="mg-comms-info">
          <p className="mg-mono mg-comms-freq">{(118 + freq * 0.2).toFixed(2)} MHz</p>
          <div className="mg-meter mg-meter--thin" aria-label="Signal strength">
            <div className="mg-meter-fill" style={{ width: `${clarity * 100}%` }} />
          </div>
          <p className={cx('mg-readout', locked && 'mg-readout--good')}>
            {locked ? `Locking… ${Math.round((lock / LOCK_MS) * 100)}%` : clarity > 0.7 ? 'Signal close' : 'Static'}
          </p>
        </div>
      </div>
    </div>
  )
}

function draw(canvas: HTMLCanvasElement | null, clarity: number, now: number, rand: () => number) {
  if (!canvas) return
  const dpr = window.devicePixelRatio || 1
  const w = Math.round(canvas.clientWidth * dpr)
  const h = Math.round(canvas.clientHeight * dpr)
  if (!w || !h) return
  if (canvas.width !== w || canvas.height !== h) {
    canvas.width = w
    canvas.height = h
  }
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.clearRect(0, 0, w, h)
  ctx.strokeStyle = 'rgba(124, 233, 196, 0.12)'
  ctx.lineWidth = dpr
  for (let gx = 0; gx < w; gx += 24 * dpr) {
    ctx.beginPath()
    ctx.moveTo(gx, 0)
    ctx.lineTo(gx, h)
    ctx.stroke()
  }
  const mid = h / 2
  const amp = h * 0.32
  const noiseAmp = (1 - clarity) * h * 0.42
  ctx.strokeStyle = clarity > 0.92 ? '#7ce9c4' : clarity > 0.6 ? '#ffd16a' : '#ff826b'
  ctx.lineWidth = 2 * dpr
  ctx.beginPath()
  const t = now / 400
  for (let x = 0; x <= w; x += 3 * dpr) {
    const phase = (x / w) * Math.PI * 6
    const y = mid + Math.sin(phase + t) * amp * (0.4 + clarity * 0.6) + (rand() - 0.5) * noiseAmp
    if (x === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.stroke()
}
