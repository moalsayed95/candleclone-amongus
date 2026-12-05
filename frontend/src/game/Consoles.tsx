import { useEffect, useRef } from 'react'
import type { Consoles, Send, State, World } from '../types'
import { Grid } from './geometry'
import { render } from './render'
import { toPercent } from './mapUtil'
import { StationMap } from './StationMap'

function Feed({ grid, world, state, feed, name, pos }: { grid: Grid; world: World; state: State; feed: NonNullable<Consoles['cams']>[number]; name: string; pos: [number, number] }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const layer = useRef(document.createElement('canvas'))
  useEffect(() => {
    const canvas = ref.current, c = canvas?.getContext('2d')
    if (!canvas || !c) return
    const width = canvas.clientWidth || 240, height = canvas.clientHeight || 150, dpr = window.devicePixelRatio || 1
    canvas.width = width * dpr; canvas.height = height * dpr
    render(c, {
      grid, world, state: { ...state, bodies: feed.bodies, vents: [] }, time: performance.now(), camera: pos,
      actors: feed.players.map(p => ({ ...p, walk: 0 })), pets: new Map(), closed: new Set(state.doors),
      vision: 0, fog: false, highlight: '', selfId: '', hideSelf: false,
    }, { width, height, scale: width / 620, dpr }, layer.current)
  }, [grid, world, state, feed, pos])
  return <figure className="feed"><canvas ref={ref} /><figcaption><i className="rec" /> {name}</figcaption></figure>
}

export function ConsoleView({ state, world, grid, send }: { state: State; world: World; grid: Grid; send: Send }) {
  const kind = state.self.active?.kind
  const data = state.consoles
  const close = () => send({ type: 'close' })
  return <div className="overlay console-overlay" role="dialog" aria-label={kind}>
    <div className="console-panel">
      <header><strong>{kind === 'admin' ? 'Operations table' : kind === 'cams' ? 'Security feeds' : 'Vitals monitor'}</strong>
        <button className="icon" onClick={close} aria-label="Close">×</button></header>
      {kind === 'admin' && data?.admin && <StationMap map={world.station}>
        {world.station.rooms.map(room => {
          const count = data.admin?.[room.id] ?? 0
          const [x, y, w, h] = room.rect
          return <div key={room.id} className="admin-dots" style={toPercent(world.station, [(x + w / 2) * 40, (y + h / 2 + 1) * 40])}>
            {Array.from({ length: count }, (_, i) => <i key={i} />)}
          </div>
        })}
      </StationMap>}
      {kind === 'cams' && data?.cams && <div className="feeds">
        {data.cams.map(feed => {
          const cam = world.cameras.find(c => c.id === feed.id)!
          return <Feed key={feed.id} grid={grid} world={world} state={state} feed={feed} name={cam.name} pos={cam.pos} />
        })}
      </div>}
      {kind === 'vitals' && data?.vitals && <div className="vitals">
        {data.vitals.map(v => <div key={v.id} className={`vital ${v.status}`}>
          <span className="dot" style={{ background: v.color }} /><strong>{v.name}</strong>
          <svg viewBox="0 0 100 24" aria-hidden="true"><polyline points={v.status === 'alive' ? '0,12 30,12 38,2 46,22 54,12 100,12' : '0,12 100,12'} /></svg>
          <small>{v.status === 'alive' ? 'OK' : v.status === 'dead' ? 'DEAD' : 'D/C'}</small>
        </div>)}
      </div>}
      {!data && <p className="fine">No signal.</p>}
    </div>
  </div>
}
