import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { MinigameProps, MinigameSound } from './Minigame'

export type MinigameData = NonNullable<MinigameProps['data']>

export type GameProps = {
  seed: number
  step: number
  steps: number
  data: MinigameData
  done: boolean
  finish: () => void
  fail: () => void
  click: () => void
  play: (sound: MinigameSound) => void
  onAction: (value: string) => void
}

export function useLatest<T>(value: T) {
  const ref = useRef(value)
  useLayoutEffect(() => {
    ref.current = value
  })
  return ref
}

export function useFrame(callback: (dt: number, now: number) => void, active = true) {
  const latest = useLatest(callback)
  useEffect(() => {
    if (!active) return
    let id = 0
    let last = performance.now()
    const loop = (now: number) => {
      const dt = Math.min(Math.max(now - last, 0), 250)
      last = now
      latest.current(dt, now)
      id = requestAnimationFrame(loop)
    }
    id = requestAnimationFrame(loop)
    return () => cancelAnimationFrame(id)
  }, [active, latest])
}

export function useFlash(ms = 450): [boolean, () => void] {
  const [on, setOn] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const trigger = useCallback(() => {
    window.clearTimeout(timer.current)
    setOn(true)
    timer.current = window.setTimeout(() => setOn(false), ms)
  }, [ms])
  return [on, trigger]
}

export function svgPoint(svg: SVGSVGElement, e: { clientX: number; clientY: number }) {
  const ctm = svg.getScreenCTM()
  if (!ctm) return { x: 0, y: 0 }
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse())
  return { x: p.x, y: p.y }
}

// viewBox units per CSS pixel
export function svgUnitsPerPixel(svg: SVGSVGElement) {
  const ctm = svg.getScreenCTM()
  return ctm && ctm.a ? 1 / ctm.a : 1
}

export const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v))

export const cx = (...names: (string | false | null | undefined)[]) => names.filter(Boolean).join(' ')
