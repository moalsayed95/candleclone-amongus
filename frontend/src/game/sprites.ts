import type { Look } from '../types'

type BotOptions = {
  facing?: number; walk?: number; ghost?: boolean; scale?: number; alpha?: number
  bob?: number; visorColor?: string
}

export function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16)
  const ch = (v: number) => Math.max(0, Math.min(255, Math.round(v + amount * 255)))
  return `rgb(${ch(n >> 16)},${ch((n >> 8) & 255)},${ch(n & 255)})`
}

export const INK = '#15171b'

function ink(c: CanvasRenderingContext2D, path: Path2D, fill: string, width = 4) {
  c.fillStyle = fill
  c.fill(path)
  c.lineWidth = width
  c.lineJoin = 'round'
  c.strokeStyle = INK
  c.stroke(path)
}

function rounded(x: number, y: number, w: number, h: number, r: number | number[]) {
  const p = new Path2D()
  p.roundRect(x, y, w, h, r)
  return p
}

/** Original boxy maintenance robot, drawn around its feet at (0, 0) in flat inked cartoon style. */
export function drawBot(c: CanvasRenderingContext2D, look: Look, x: number, y: number, o: BotOptions = {}) {
  const facing = o.facing ?? 1, walk = o.walk ?? 0, scale = o.scale ?? 1
  c.save()
  c.translate(x, y)
  c.scale(scale * facing, scale)
  c.globalAlpha *= o.alpha ?? 1
  const bob = o.bob ?? Math.abs(Math.sin(walk * Math.PI)) * -3
  const dark = shade(look.color, -0.22)
  if (!o.ghost) {
    c.fillStyle = '#00000024'
    c.beginPath(); c.ellipse(0, 2, 22, 6, 0, 0, Math.PI * 2); c.fill()
    const swing = Math.sin(walk * Math.PI * 2) * 6
    ink(c, rounded(-16 + swing * 0.4, -16 - Math.max(0, swing) * 0.5, 13, 17, [3, 3, 5, 5]), dark)
    ink(c, rounded(3 - swing * 0.4, -16 - Math.max(0, -swing) * 0.5, 13, 17, [3, 3, 5, 5]), dark)
  }
  c.translate(0, bob)
  ink(c, rounded(-28, -44, 11, 22, 4), dark)
  const body = new Path2D()
  if (o.ghost) {
    body.moveTo(-22, -24)
    body.lineTo(-22, -44)
    body.arcTo(-22, -58, -8, -58, 14)
    body.lineTo(8, -58)
    body.arcTo(22, -58, 22, -44, 14)
    for (let i = 0; i <= 6; i++) body.lineTo(22 - i * (44 / 6), -22 + (i % 2 ? 6 : 0) + Math.sin(walk * 6 + i) * 2)
    body.closePath()
  } else body.roundRect(-22, -58, 44, 46, [14, 14, 9, 9])
  c.fillStyle = look.color
  c.fill(body)
  c.save(); c.clip(body)
  c.fillStyle = dark
  c.beginPath(); c.moveTo(9, -60); c.quadraticCurveTo(4, -34, 12, -8); c.lineTo(26, -8); c.lineTo(26, -60); c.fill()
  c.fillStyle = '#ffffff40'
  c.beginPath(); c.roundRect(-17, -54, 7, 14, 4); c.fill()
  c.restore()
  c.lineWidth = 4; c.lineJoin = 'round'; c.strokeStyle = INK; c.stroke(body)
  const screen = rounded(-13, -51, 31, 19, 7)
  ink(c, screen, '#1d2c36', 3.5)
  c.fillStyle = o.visorColor ?? '#bff6ff'
  if (o.ghost) {
    c.fillRect(-6, -43, 8, 2.5); c.fillRect(7, -43, 8, 2.5)
  } else {
    c.beginPath(); c.arc(-1, -42, 3.4, 0, Math.PI * 2); c.arc(10, -42, 3.4, 0, Math.PI * 2); c.fill()
  }
  c.strokeStyle = '#ffffff55'; c.lineWidth = 2; c.lineCap = 'round'
  c.beginPath(); c.moveTo(-8, -47); c.lineTo(-3, -47); c.stroke()
  ink(c, rounded(-7, -28, 15, 5, 2), '#e8eef2', 2.5)
  drawHat(c, look.hat, -58)
  c.restore()
}

export function drawHat(c: CanvasRenderingContext2D, hat: string, top: number) {
  c.save()
  c.translate(0, top)
  c.lineJoin = 'round'
  c.lineCap = 'round'
  const p = () => new Path2D()
  switch (hat) {
    case 'antenna': {
      c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(4, 0); c.lineTo(8, -14); c.stroke()
      c.strokeStyle = '#c9d6df'; c.lineWidth = 2.5; c.stroke()
      const b = p(); b.arc(8, -17, 5, 0, Math.PI * 2); ink(c, b, '#ff5f6d', 3); break
    }
    case 'beanie': {
      const cap = p(); cap.ellipse(0, 2, 21, 14, 0, Math.PI, 0); cap.closePath(); ink(c, cap, '#3d6fb6', 3.5)
      ink(c, rounded(-23, -3, 46, 8, 3), '#5a8bd3', 3)
      const pom = p(); pom.arc(0, -13, 5.5, 0, Math.PI * 2); ink(c, pom, '#f2f2f2', 3); break
    }
    case 'visor':
      ink(c, rounded(-21, -5, 42, 9, 4), '#2a323b', 3.5)
      ink(c, rounded(-3, -3, 33, 7, 3), '#ffd16a', 3); break
    case 'halo':
      c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); c.ellipse(0, -12, 17, 5.5, 0, 0, Math.PI * 2); c.stroke()
      c.strokeStyle = '#ffe58a'; c.lineWidth = 4; c.stroke(); break
    case 'crown': {
      const k = p(); k.moveTo(-15, 3); k.lineTo(-15, -13); k.lineTo(-7, -4); k.lineTo(0, -16); k.lineTo(7, -4); k.lineTo(15, -13); k.lineTo(15, 3); k.closePath()
      ink(c, k, '#ffcd3c', 3.5)
      const gem = p(); gem.arc(0, -3, 2.8, 0, Math.PI * 2); ink(c, gem, '#e8434f', 2); break
    }
    case 'chef': {
      const puff = p(); puff.arc(-8, -12, 8, 0, Math.PI * 2); puff.arc(4, -16, 9, 0, Math.PI * 2); puff.arc(11, -10, 6.5, 0, Math.PI * 2)
      ink(c, puff, '#f7f7f2', 3.5)
      ink(c, rounded(-13, -8, 26, 11, 2), '#f7f7f2', 3.5); break
    }
    case 'headset':
      c.strokeStyle = INK; c.lineWidth = 8; c.beginPath(); c.arc(0, 8, 23, Math.PI * 1.1, Math.PI * 1.9); c.stroke()
      c.strokeStyle = '#4a515b'; c.lineWidth = 4; c.stroke()
      ink(c, rounded(-27, 5, 8, 14, 3), '#30343b', 3); ink(c, rounded(19, 5, 8, 14, 3), '#30343b', 3); break
    case 'sprout': {
      c.strokeStyle = INK; c.lineWidth = 6; c.beginPath(); c.moveTo(0, 0); c.lineTo(0, -12); c.stroke()
      c.strokeStyle = '#4f9c47'; c.lineWidth = 2.5; c.stroke()
      const leaves = p(); leaves.ellipse(-6, -14, 7, 4, -0.5, 0, Math.PI * 2); leaves.ellipse(6, -14, 7, 4, 0.5, 0, Math.PI * 2)
      ink(c, leaves, '#76d36a', 3); break
    }
    case 'horns':
      for (const s of [-1, 1]) {
        const h = p(); h.moveTo(s * 9, 3); h.quadraticCurveTo(s * 23, -6, s * 19, -19); h.lineTo(s * 14, 1); h.closePath()
        ink(c, h, '#e2dccf', 3)
      }
      break
    case 'party': {
      const cone = p(); cone.moveTo(-11, 3); cone.lineTo(2, -25); cone.lineTo(13, 3); cone.closePath(); ink(c, cone, '#b779ff', 3.5)
      const ball = p(); ball.arc(2, -27, 4, 0, Math.PI * 2); ink(c, ball, '#ffd16a', 2.5); break
    }
    case 'tophat':
      ink(c, rounded(-12, -23, 24, 24, 2), '#25282e', 3.5)
      ink(c, rounded(-19, -1, 38, 6, 2), '#25282e', 3.5)
      c.fillStyle = '#c0392b'; c.fillRect(-10, -7, 20, 4); break
  }
  c.restore()
}

export function drawPet(c: CanvasRenderingContext2D, pet: string, x: number, y: number, t: number, color: string) {
  if (pet === 'none' || !pet) return
  c.save()
  c.translate(x, y + Math.sin(t / 300) * 3)
  c.fillStyle = '#00000024'; c.beginPath(); c.ellipse(0, 4, 10, 3.5, 0, 0, Math.PI * 2); c.fill()
  const p = () => new Path2D()
  switch (pet) {
    case 'drone': {
      c.translate(0, -16)
      c.strokeStyle = INK; c.lineWidth = 3; c.beginPath()
      c.moveTo(-12 + Math.sin(t / 30) * 3, -9); c.lineTo(12 - Math.sin(t / 30) * 3, -9); c.stroke()
      ink(c, rounded(-9, -6, 18, 12, 5), '#c3d0d8', 3)
      const eye = p(); eye.arc(0, 0, 3, 0, Math.PI * 2); ink(c, eye, color, 1.5); break
    }
    case 'cube':
      ink(c, rounded(-9, -18, 18, 18, 3), color, 3)
      ink(c, rounded(-6, -14, 12, 6, 2), '#1d2c36', 2)
      c.fillStyle = '#bff6ff'; c.fillRect(-3.5, -12.5, 2, 2); c.fillRect(1.5, -12.5, 2, 2); break
    case 'blob': {
      const b = p(); b.ellipse(0, -7, 11, 9 + Math.sin(t / 200), 0, 0, Math.PI * 2); ink(c, b, '#7fe0a3', 3)
      c.fillStyle = INK; c.beginPath(); c.arc(-3.5, -9, 1.8, 0, Math.PI * 2); c.arc(3.5, -9, 1.8, 0, Math.PI * 2); c.fill(); break
    }
    case 'comet': {
      c.translate(0, -14)
      c.fillStyle = '#ffb34766'; c.beginPath(); c.moveTo(0, -6); c.lineTo(-19, 0); c.lineTo(0, 6); c.fill()
      const head = p(); head.arc(0, 0, 6.5, 0, Math.PI * 2); ink(c, head, '#ffd16a', 3); break
    }
  }
  c.restore()
}

/** A powered-down robot slumped on the floor: original "body" for reports. */
export function drawBody(c: CanvasRenderingContext2D, color: string, x: number, y: number, t: number) {
  c.save()
  c.translate(x, y)
  c.fillStyle = '#00000024'; c.beginPath(); c.ellipse(0, 4, 32, 9, 0, 0, Math.PI * 2); c.fill()
  c.rotate(-0.08)
  ink(c, rounded(14, -11, 17, 12, 4), shade(color, -0.22))
  ink(c, rounded(-27, -23, 46, 26, [11, 7, 7, 11]), color)
  ink(c, rounded(-23, -19, 17, 15, 5), '#1d2c36', 3)
  c.strokeStyle = '#ff826b'; c.lineWidth = 2.5; c.lineCap = 'round'
  c.beginPath(); c.moveTo(-19, -15.5); c.lineTo(-14.5, -8); c.moveTo(-14.5, -15.5); c.lineTo(-19, -8); c.stroke()
  ink(c, rounded(-2, -27, 11, 5, 2), shade(color, -0.3), 2.5)
  const spark = (t / 140) % 6
  if (spark < 2) {
    c.lineJoin = 'round'
    c.strokeStyle = INK; c.lineWidth = 5; c.beginPath()
    c.moveTo(4, -27); c.lineTo(8, -35); c.lineTo(5, -34); c.lineTo(10, -43); c.stroke()
    c.strokeStyle = '#ffe58a'; c.lineWidth = 2.5; c.stroke()
  }
  c.fillStyle = '#c9d6df55'
  c.beginPath(); c.arc(6 + Math.sin(t / 400) * 3, -35 - (t / 30) % 18, 4 + ((t / 30) % 18) / 6, 0, Math.PI * 2); c.fill()
  c.restore()
}

export function drawName(c: CanvasRenderingContext2D, name: string, x: number, y: number, color = '#f4f8fb') {
  c.save()
  c.font = '700 15px Arial, "Helvetica Neue", Helvetica, sans-serif'
  c.textAlign = 'center'
  c.lineWidth = 4
  c.lineJoin = 'round'
  c.strokeStyle = '#000b'
  c.strokeText(name, x, y)
  c.fillStyle = color
  c.fillText(name, x, y)
  c.restore()
}
