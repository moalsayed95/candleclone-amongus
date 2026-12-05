import { useState } from 'react'
import type { Send, State, World } from '../types'
import type { ReactNode } from 'react'
import { isMuted, setMuted } from './audio'
import { Chat } from './Chat'
import { ChatIcon, GearIcon, KillIcon, MapIcon, ReportIcon, SabotageIcon, UseIcon, VentIcon } from './Icons'
import { SettingsPanel } from './Lobby'
import { StationMap } from './StationMap'

export type Actions = {
  use: { id: string; label: string } | null
  report: string | null
  kill: string | null
  vent: string | null
}

const SABOTAGE_TEXT: Record<string, string> = {
  lights: 'Lights are out. Restore them in the Power Grid.',
  reactor: 'Fusion core unstable! Two crewmates must hold the Fusion Core scanners.',
  oxygen: 'Oxygen depleting! Enter the code at Life Support and Operations.',
  comms: 'Comms sabotaged. Re-sync the dish in Comms.',
}

export function TaskPanel({ state, world }: { state: State; world: World }) {
  const [open, setOpen] = useState(true)
  const me = state.self
  const comms = state.sabotage?.kind === 'comms' && me.role !== 'impostor'
  const roomName = (station: string) => world.station.rooms.find(r => r.id === world.stations[station]?.room)?.name ?? ''
  return <div className="task-panel">
    <div className="taskbar-row">
      {state.taskbar !== null && <div className="taskbar" aria-label="Total tasks completed">
        <i style={{ width: `${(comms ? 0 : state.taskbar) * 100}%` }} /><span>TOTAL TASKS COMPLETED</span>
      </div>}
      <button className="tasks-tab" onClick={() => setOpen(!open)} aria-expanded={open}>Tasks</button>
    </div>
    <div className={`tasks ${open ? '' : 'collapsed'}`}>
      {open && <div className="tasks-list">
        {me.role === 'impostor' && <p className="impostor-note">Sabotage and eliminate the crew.<br /><small>Fake tasks:</small></p>}
        {!me.alive && me.role === 'crew' && <p className="ghost-note">You are a ghost. Finish your tasks to help the crew win.</p>}
        {!me.alive && me.role === 'impostor' && <p className="ghost-note">You are a ghost impostor. You can still sabotage.</p>}
        {state.sabotage && <p className="sabotage-note">{SABOTAGE_TEXT[state.sabotage.kind]}{state.sabotage.seconds !== undefined && <b> {state.sabotage.seconds}s</b>}
          {state.sabotage.kind === 'oxygen' && <small> ({state.sabotage.fixed?.length ?? 0}/2)</small>}
          {state.sabotage.kind === 'reactor' && <small> ({state.sabotage.held?.length ?? 0}/2)</small>}</p>}
        {comms ? <p className="comms-note">Comms Sabotaged</p> : me.tasks.map(t => <p key={t.id} className={t.done ? 'done' : t.step > 0 ? 'partial' : ''}>
          {t.done ? `${t.name}` : `${roomName(t.station)}: ${t.name}`}{t.steps > 1 && ` (${t.step}/${t.steps})`}
        </p>)}
      </div>}
    </div>
  </div>
}

function ActionButton({ label, icon, hotkey, disabled, onClick, cooldown, variant }: { label: string; icon: ReactNode; hotkey: string; disabled: boolean; onClick: () => void; cooldown?: number; variant?: string }) {
  return <button className={`action ${variant ?? ''}`} disabled={disabled} onClick={onClick} aria-label={`${label} (${hotkey})`}>
    <span className="action-icon">{icon}</span>
    <span className="action-label">{label}</span>
    {cooldown ? <span className="cooldown">{cooldown}</span> : null}
    <kbd>{hotkey}</kbd>
  </button>
}

export function ActionBar({ state, actions, act }: { state: State; actions: Actions; act: (name: keyof Actions | 'sabotage') => void }) {
  const me = state.self
  const impostor = me.role === 'impostor'
  if (me.retired) return null
  return <div className="action-bar">
    {me.alive && <ActionButton label="Report" icon={<ReportIcon />} hotkey="R" variant="report" disabled={!actions.report} onClick={() => act('report')} />}
    {impostor && me.alive && <ActionButton label="Vent" icon={<VentIcon />} hotkey="V" variant="vent" disabled={!actions.vent && !me.vent} onClick={() => act('vent')} />}
    {impostor && <ActionButton label="Sabotage" icon={<SabotageIcon />} hotkey="X" variant="sabotage" disabled={false} onClick={() => act('sabotage')} />}
    {impostor && me.alive && <ActionButton label="Kill" icon={<KillIcon />} hotkey="Q" variant="kill" disabled={!actions.kill || me.cooldown > 0 || !!me.vent} cooldown={me.cooldown} onClick={() => act('kill')} />}
    <ActionButton label={actions.use?.label ?? 'Use'} icon={<UseIcon />} hotkey="E" variant="use" disabled={!actions.use} onClick={() => act('use')} />
  </div>
}

export function VentArrows({ state, world, send }: { state: State; world: World; send: Send }) {
  const me = state.self
  if (!me.vent) return null
  const here = world.vents[me.vent].pos
  return <div className="vent-arrows">
    {me.ventLinks.map(link => {
      const [x, y] = world.vents[link].pos
      const angle = Math.atan2(y - here[1], x - here[0])
      const room = world.station.rooms.find(r => r.id === world.vents[link].room)?.name
      return <button key={link} className="vent-arrow" style={{ transform: `translate(${Math.cos(angle) * 110}px, ${Math.sin(angle) * 110}px)` }}
        onClick={() => send({ type: 'vent', target: link })} aria-label={`Vent to ${room}`}>
        <span style={{ transform: `rotate(${angle}rad)` }}>➤</span><small>{room}</small>
      </button>
    })}
  </div>
}

export function MapOverlay({ state, world, send, mode, pos, onClose }: { state: State; world: World; send: Send; mode: 'map' | 'sabotage'; pos: [number, number]; onClose: () => void }) {
  const me = state.self
  const comms = state.sabotage?.kind === 'comms' && me.role !== 'impostor'
  const markers = [
    ...(!comms ? me.tasks.filter(t => !t.done && world.stations[t.station]).map(t => ({ pos: world.stations[t.station].pos, color: '#ffd16a', label: t.name })) : []),
    ...(state.sabotage ? Object.values(world.consoles).filter(c => c.sabotage === state.sabotage?.kind).map(c => ({ pos: c.pos, color: '#ff4d4d', label: 'Sabotage', pulse: true })) : []),
    { pos: pos, color: me.color, label: 'You', pulse: true },
  ]
  const sab = (target: string) => send({ type: 'sabotage', target })
  const wait = me.sabotageWait ?? 0
  const SAB_BUTTONS: [string, string, string][] = [['lights', '💡', 'power'], ['reactor', '☢', 'core'], ['oxygen', '🫧', 'life'], ['comms', '📡', 'comms']]
  return <div className="overlay map-overlay" role="dialog" aria-label="Station map" onClick={onClose}>
    <div className={`map-sheet ${mode}`} onClick={e => e.stopPropagation()}>
      <header><strong>{mode === 'sabotage' ? 'Sabotage map' : world.station.name}</strong>
        {mode === 'sabotage' && wait > 0 && <span className="fine">Sabotage ready in {wait}s</span>}
        <button className="icon" onClick={onClose} aria-label="Close map">×</button></header>
      <StationMap map={world.station} markers={markers} closed={state.doors}>
        {mode === 'sabotage' && <>
          {SAB_BUTTONS.map(([kind, icon, room]) => {
            const r = world.station.rooms.find(x => x.id === room)!
            const [x, y, w, h] = r.rect
            return <button key={kind} className="sab-btn" disabled={!!state.sabotage || wait > 0}
              style={{ left: `${((x + w / 2) / world.station.cols) * 100}%`, top: `${((y + h / 2 - 1.2) / world.station.rows) * 100}%` }}
              onClick={() => { sab(kind); onClose() }} aria-label={`Sabotage ${kind}`}>{icon}</button>
          })}
          {[...new Set(world.station.doors.map(d => d.room))].map(room => {
            const r = world.station.rooms.find(x => x.id === room)!
            const [x, y, w, h] = r.rect
            const doorWait = me.doorWait?.[room] ?? 0
            return <button key={room} className="sab-btn door" disabled={doorWait > 0}
              style={{ left: `${((x + w / 2) / world.station.cols) * 100}%`, top: `${((y + h / 2 + 1.2) / world.station.rows) * 100}%` }}
              onClick={() => sab(`door:${room}`)} aria-label={`Close ${r.name} doors`}>{doorWait > 0 ? doorWait : '🚪'}</button>
          })}
        </>}
      </StationMap>
    </div>
  </div>
}

const KEYS: [string, string][] = [['W A S D', 'Move'], ['E', 'Use'], ['R', 'Report'], ['Tab', 'Map'], ['Q', 'Kill'], ['V', 'Vent'], ['X', 'Sabotage']]

export function TopRight({ state, send, onMap, onLeave }: { state: State; send: Send; onMap: () => void; onLeave: () => void }) {
  const [menu, setMenu] = useState(false)
  const [settings, setSettings] = useState(false)
  const [chat, setChat] = useState(false)
  const [muted, setMute] = useState(isMuted())
  const me = state.self
  const ghostChat = state.phase === 'playing' && !me.alive
  return <>
    <div className="top-right">
      {ghostChat && <button className="round" onClick={() => setChat(!chat)} aria-label="Ghost chat"><ChatIcon /></button>}
      {state.phase === 'playing' && <button className="round" onClick={onMap} aria-label="Map (Tab)"><MapIcon /></button>}
      <button className="round gear" onClick={() => setMenu(!menu)} aria-label="Menu"><GearIcon size={40} /></button>
    </div>
    {menu && <div className="overlay menu-overlay" role="dialog" aria-label="Settings" onClick={() => setMenu(false)}>
      <div className="menu" onClick={e => e.stopPropagation()}>
        <header><strong>Settings</strong><button className="close" onClick={() => setMenu(false)} aria-label="Close settings">✕</button></header>
        <div className="menu-body">
          <button className="menu-btn return" onClick={() => setMenu(false)}>Return to game</button>
          <button className="menu-btn" onClick={() => { setMuted(!muted); setMute(!muted) }}>{muted ? 'Sound: off' : 'Sound: on'}</button>
          <button className="menu-btn" onClick={() => { setSettings(true); setMenu(false) }}>Game rules</button>
          <button className="menu-btn leave" onClick={onLeave}>Leave game</button>
        </div>
        <ul className="keys">{KEYS.map(([k, label]) => <li key={label}><kbd>{k}</kbd>{label}</li>)}</ul>
      </div>
    </div>}
    {settings && <SettingsPanel state={state} send={send} onClose={() => setSettings(false)} />}
    {chat && ghostChat && <div className="floating-chat"><Chat messages={state.chat} send={send} selfId={me.id} canSend placeholder="Ghost chat" onClose={() => setChat(false)} /></div>}
  </>
}
