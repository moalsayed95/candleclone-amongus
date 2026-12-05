import { useEffect, useRef } from 'react'
import type { Look } from '../types'
import { drawBot } from './sprites'

type Props = Look & { size?: number; ghost?: boolean; dead?: boolean; facing?: number; className?: string }

export function Bot({ color, hat, size = 64, ghost, dead, facing = 1, className }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current
    const c = canvas?.getContext('2d')
    if (!canvas || !c) return
    const dpr = window.devicePixelRatio || 1
    canvas.width = size * dpr
    canvas.height = size * dpr
    c.setTransform(dpr, 0, 0, dpr, 0, 0)
    c.clearRect(0, 0, size, size)
    const scale = size / 84
    drawBot(c, { color, hat }, size / 2, size * 0.88, { scale, ghost, facing, alpha: dead ? 0.35 : 1, bob: 0 })
  }, [color, hat, size, ghost, dead, facing])
  return <canvas ref={ref} className={className} style={{ width: size, height: size }} aria-hidden="true" />
}
