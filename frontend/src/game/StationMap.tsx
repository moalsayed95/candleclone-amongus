import { useEffect, useRef, type ReactNode } from 'react'
import type { MapData, Point } from '../types'
import { toPercent } from './mapUtil'

type Marker = { pos: Point; color: string; label?: string; pulse?: boolean }
type Props = { map: MapData; markers?: Marker[]; closed?: string[]; children?: ReactNode; showLabels?: boolean }

export function StationMap({ map, markers = [], closed = [], children, showLabels = true }: Props) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current, c = canvas?.getContext('2d')
    if (!canvas || !c) return
    const scale = 12
    canvas.width = map.cols * scale
    canvas.height = map.rows * scale
    c.clearRect(0, 0, canvas.width, canvas.height)
    c.fillStyle = '#7b8287'
    map.grid.forEach((row, r) => { for (let col = 0; col < row.length; col++) if (row[col] === '1') c.fillRect(col * scale, r * scale, scale + 0.5, scale + 0.5) })
    c.fillStyle = '#b3bcc1'
    for (const room of map.rooms) { const [x, y, w, h] = room.rect; c.fillRect(x * scale, y * scale, w * scale, h * scale) }
    c.strokeStyle = '#15171b'; c.lineWidth = 3
    for (const room of map.rooms) { const [x, y, w, h] = room.rect; c.strokeRect(x * scale + 1.5, y * scale + 1.5, w * scale - 3, h * scale - 3) }
    c.fillStyle = '#e4473c'
    for (const door of map.doors) if (closed.includes(door.room)) { const [x, y, w, h] = door.rect; c.fillRect(x * scale, y * scale, w * scale, h * scale) }
  }, [map, closed])
  return <div className="station-map">
    <canvas ref={ref} />
    {showLabels && map.rooms.map(room => {
      const [x, y, w, h] = room.rect
      return <span key={room.id} className="map-label" style={toPercent(map, [(x + w / 2) * map.tile, (y + h / 2) * map.tile])}>{room.name}</span>
    })}
    {markers.map((m, i) => <span key={i} className={`map-marker ${m.pulse ? 'pulse' : ''}`} title={m.label}
      style={{ ...toPercent(map, m.pos), background: m.color }} />)}
    {children}
  </div>
}
