import type { MapData, Point } from '../types'

export const toPercent = (map: MapData, [x, y]: Point) => ({
  left: `${(x / (map.cols * map.tile)) * 100}%`, top: `${(y / (map.rows * map.tile)) * 100}%`,
})
