import { useRef, useState } from 'react'

type Props = { onChange: (x: number, y: number) => void }

export function Joystick({ onChange }: Props) {
  const base = useRef<HTMLDivElement>(null)
  const [knob, setKnob] = useState<[number, number]>([0, 0])
  const update = (event: React.PointerEvent) => {
    const rect = base.current!.getBoundingClientRect()
    const radius = rect.width / 2
    let x = event.clientX - rect.left - radius, y = event.clientY - rect.top - radius
    const length = Math.hypot(x, y)
    if (length > radius) { x = x / length * radius; y = y / length * radius }
    setKnob([x, y])
    const magnitude = Math.min(1, length / radius)
    onChange(magnitude < 0.2 ? 0 : x / radius, magnitude < 0.2 ? 0 : y / radius)
  }
  const stop = () => { setKnob([0, 0]); onChange(0, 0) }
  return <div ref={base} className="joystick" aria-label="Movement joystick" role="application"
    onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); update(e) }}
    onPointerMove={e => { if (e.buttons || e.pointerType === 'touch') update(e) }}
    onPointerUp={stop} onPointerCancel={stop}>
    <div className="knob" style={{ transform: `translate(${knob[0]}px, ${knob[1]}px)` }} />
  </div>
}
