import { useCallback, useEffect, useRef, useState } from 'react'
import { Game } from './game/Game'
import { Bot } from './game/Bot'
import { loadSeat, saveSeat, type Seat } from './seat'
import type { State, World } from './types'
import './index.css'

const colors = ['#ff755f', '#55d6c2', '#ffd16a', '#b79aff', '#70baff', '#f195c4', '#8fe36a', '#ff9f43']
type PublicRoom = { code: string; host: string; players: number; max: number; impostors: number }
// Server close code for a match it had to shut down; mirrors MATCH_FAILED in backend/main.py.
const MATCH_CLOSED = 4001

export default function App() {
  const [recovery] = useState(loadSeat)
  const [name, setName] = useState(recovery.seat?.name ?? '')
  const [code, setCode] = useState('')
  const [color, setColor] = useState(colors[0])
  const [state, setState] = useState<State | null>(null)
  const [world, setWorld] = useState<World | null>(null)
  const [error, setError] = useState(recovery.error)
  const [connection, setConnection] = useState<'offline' | 'connecting' | 'online'>('offline')
  const [saved, setSaved] = useState<Seat | null>(recovery.seat)
  const [rooms, setRooms] = useState<PublicRoom[]>([])
  const socket = useRef<WebSocket | null>(null)

  const send = useCallback((message: Record<string, unknown>) => {
    if (socket.current?.readyState === WebSocket.OPEN) socket.current.send(JSON.stringify(message))
  }, [])

  function connect(options: { reconnect?: boolean; room?: string } = {}) {
    if (socket.current && socket.current.readyState < WebSocket.CLOSING) return
    if (!options.reconnect && !name.trim()) { setError('Pick a callsign first.'); return }
    setError('')
    setConnection('connecting')
    const ws = new WebSocket(`${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`)
    socket.current = ws
    ws.onopen = () => ws.send(JSON.stringify(options.reconnect && saved
      ? saved : { name: name.trim(), color, room: (options.room ?? code).trim().toUpperCase() }))
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      if (message.type === 'welcome') {
        setWorld(message.world)
        setConnection('online')
        const seat = { name: options.reconnect && saved ? saved.name : name.trim(), color, room: message.code, token: message.token }
        setSaved(seat)
        const storageError = saveSeat(seat)
        if (storageError) setError(storageError)
      } else if (message.type === 'state') setState(message)
      else if (message.type === 'error') setError(message.message)
    }
    ws.onclose = (event) => {
      setConnection('offline')
      if (event.code === MATCH_CLOSED) leave()
      if (event.reason) setError(event.reason)
    }
    ws.onerror = () => setError('Could not reach the game server. Check that it is running.')
  }

  function leave() {
    socket.current?.close()
    socket.current = null
    setState(null)
    setSaved(null)
    const storageError = saveSeat(null)
    if (storageError) setError(storageError)
  }

  useEffect(() => {
    if (state) return
    let alive = true
    const load = () => fetch('/rooms').then(r => (r.ok ? r.json() : [])).then(list => { if (alive) setRooms(list) }).catch(() => { if (alive) setRooms([]) })
    load()
    const id = setInterval(load, 4000)
    return () => { alive = false; clearInterval(id) }
  }, [state])

  useEffect(() => {
    if (!error) return
    const id = setTimeout(() => setError(''), 5000)
    return () => clearTimeout(id)
  }, [error])

  const toast = error && <div className="toast" role="alert">{error}<button onClick={() => setError('')} aria-label="Dismiss">×</button></div>

  if (state && world) return <>
    <Game state={state} world={world} send={send} onLeave={leave} />
    {connection === 'offline' && <div className="overlay reconnect"><div className="sheet">
      <strong>Connection lost</strong><p className="fine">Your seat is held for 60 seconds.</p>
      <button className="primary" onClick={() => connect({ reconnect: true })}>Reconnect</button>
      <button className="quiet" onClick={leave}>Leave</button>
    </div></div>}
    {toast}
  </>

  return <main className="landing-page">
    <header><a className="brand" href="/"><span className="brand-mark">O/A</span> ORBITAL ALIBI</a>
      <span className="connection">{connection === 'connecting' ? 'CONNECTING…' : 'LOCAL MULTIPLAYER'}</span></header>
    {toast}
    <section className="landing">
      <div className="intro">
        <span className="eyebrow">ONE STATION. HIDDEN IMPOSTORS. ZERO TRUST.</span>
        <h1>Trust is<br /><em>running low.</em></h1>
        <p>Fix the station, find the saboteurs, vote them out.<br />An original social deduction game for 4–12 players.</p>
        <div className="mini-crew">{colors.slice(0, 5).map((c, i) => <Bot key={c} color={c} hat={['antenna', 'none', 'crown', 'sprout', 'beanie'][i]} size={78} facing={i % 2 ? -1 : 1} />)}</div>
        <div className="intro-meta"><span>4–12 PLAYERS</span><span>1–3 IMPOSTORS</span><span>VENTS · SABOTAGE · MEETINGS</span></div>
      </div>
      <form className="join-card" onSubmit={(e) => { e.preventDefault(); connect() }}>
        <span className="eyebrow">READY FOR DEPARTURE?</span><h2>Find your crew.</h2>
        <div className="suit-preview"><Bot color={color} hat="none" size={72} /><div><strong>{name.trim() || 'Your next alibi'}</strong><span>LOOK INNOCENT. ACT NATURAL.</span></div></div>
        {saved && <button className="quiet" type="button" disabled={connection === 'connecting'} onClick={() => connect({ reconnect: true })}>Resume room {saved.room}</button>}
        <label htmlFor="callsign">YOUR CALLSIGN</label>
        <input id="callsign" maxLength={16} pattern="[A-Za-z0-9 _\-]+" required value={name} onChange={e => setName(e.target.value)} placeholder="e.g. Nova" autoComplete="off" />
        <label>SUIT COLOR <small>CHANGE IT LATER IN THE LOBBY</small></label>
        <div className="colors">{colors.map((c, i) => <button key={c} type="button" aria-label={`Suit ${i + 1}`} aria-pressed={color === c} style={{ background: c }} onClick={() => setColor(c)}>{color === c ? '✓' : ''}</button>)}</div>
        <label htmlFor="room">ROOM CODE <small>OPTIONAL</small></label>
        <input id="room" value={code} maxLength={5} onChange={e => setCode(e.target.value.toUpperCase().replace(/[^A-Z]/g, ''))} placeholder="Leave empty to host a new room" autoComplete="off" />
        <button className="primary" disabled={connection === 'connecting'}>{connection === 'connecting' ? 'Connecting…' : code ? 'Join crew →' : 'Host a room →'}</button>
        <div className="public-rooms">
          <span className="eyebrow">PUBLIC LOBBIES ON THIS SERVER</span>
          {rooms.length === 0 ? <p className="fine">No public lobbies right now. Host one and set it to Public.</p>
            : rooms.map(r => <button type="button" key={r.code} className="room-row" disabled={connection === 'connecting'} onClick={() => connect({ room: r.code })}>
              <strong>{r.host}'s room</strong><span>{r.players}/{r.max}</span><span>{r.impostors} impostor{r.impostors > 1 ? 's' : ''}</span><b>Join</b>
            </button>)}
        </div>
      </form>
    </section>
    <footer><span>Original prototype · Inspired by social deduction games</span><span>LOCAL / LAN</span></footer>
  </main>
}
