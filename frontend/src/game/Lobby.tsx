import { useState } from 'react'
import type { Send, Settings, State, World } from '../types'
import { Bot } from './Bot'
import { Chat } from './Chat'
import { ChatIcon, GearIcon, PaletteIcon } from './Icons'

type Field = { key: keyof Settings; label: string; kind: 'number'; min: number; max: number; step: number; unit?: string }
  | { key: keyof Settings; label: string; kind: 'bool' }
  | { key: keyof Settings; label: string; kind: 'choice'; options: string[] }

const FIELDS: Field[] = [
  { key: 'impostors', label: 'Impostors', kind: 'number', min: 1, max: 3, step: 1 },
  { key: 'confirm_ejects', label: 'Confirm ejects', kind: 'bool' },
  { key: 'emergency_meetings', label: 'Emergency meetings', kind: 'number', min: 0, max: 9, step: 1 },
  { key: 'emergency_cooldown', label: 'Emergency cooldown', kind: 'number', min: 0, max: 60, step: 5, unit: 's' },
  { key: 'discussion_time', label: 'Discussion time', kind: 'number', min: 0, max: 120, step: 15, unit: 's' },
  { key: 'voting_time', label: 'Voting time', kind: 'number', min: 15, max: 300, step: 15, unit: 's' },
  { key: 'anonymous_votes', label: 'Anonymous votes', kind: 'bool' },
  { key: 'player_speed', label: 'Player speed', kind: 'number', min: 0.5, max: 3, step: 0.25, unit: 'x' },
  { key: 'crew_vision', label: 'Crewmate vision', kind: 'number', min: 0.25, max: 5, step: 0.25, unit: 'x' },
  { key: 'impostor_vision', label: 'Impostor vision', kind: 'number', min: 0.25, max: 5, step: 0.25, unit: 'x' },
  { key: 'kill_cooldown', label: 'Kill cooldown', kind: 'number', min: 10, max: 60, step: 2.5, unit: 's' },
  { key: 'kill_distance', label: 'Kill distance', kind: 'choice', options: ['short', 'normal', 'long'] },
  { key: 'task_bar', label: 'Task bar updates', kind: 'choice', options: ['always', 'meetings', 'never'] },
  { key: 'visual_tasks', label: 'Visual tasks', kind: 'bool' },
  { key: 'common_tasks', label: 'Common tasks', kind: 'number', min: 0, max: 2, step: 1 },
  { key: 'long_tasks', label: 'Long tasks', kind: 'number', min: 0, max: 3, step: 1 },
  { key: 'short_tasks', label: 'Short tasks', kind: 'number', min: 0, max: 5, step: 1 },
]

export function SettingsPanel({ state, send, onClose }: { state: State; send: Send; onClose: () => void }) {
  const host = state.host === state.self.id && state.phase === 'lobby'
  const s = state.settings
  const set = (key: keyof Settings, value: unknown) => send({ type: 'settings', settings: { [key]: value } })
  return <div className="overlay panel-overlay" role="dialog" aria-label="Game settings" onClick={onClose}>
    <div className="sheet" onClick={e => e.stopPropagation()}>
      <header><strong>Game settings</strong><button className="icon" onClick={onClose} aria-label="Close">×</button></header>
      {!host && <p className="fine">Only the host can change these.</p>}
      {state.settings.impostors > state.impostorCap && <p className="warn">With {state.roster.length} players the match will use {state.impostorCap} impostor{state.impostorCap > 1 ? 's' : ''}.</p>}
      <div className="settings-grid">
        {FIELDS.map(f => {
          const value = s[f.key]
          return <label key={f.key} className="setting">
            <span>{f.label}</span>
            {f.kind === 'bool' && <button type="button" className={`toggle ${value ? 'on' : ''}`} disabled={!host} aria-pressed={Boolean(value)} onClick={() => set(f.key, !value)}>{value ? 'On' : 'Off'}</button>}
            {f.kind === 'choice' && <select disabled={!host} value={String(value)} onChange={e => set(f.key, e.target.value)}>{f.options.map(o => <option key={o}>{o}</option>)}</select>}
            {f.kind === 'number' && <span className="stepper">
              <button type="button" disabled={!host || Number(value) <= f.min} onClick={() => set(f.key, Math.max(f.min, +(Number(value) - f.step).toFixed(2)))} aria-label={`Decrease ${f.label}`}>−</button>
              <output>{String(value)}{f.unit ?? ''}</output>
              <button type="button" disabled={!host || Number(value) >= f.max} onClick={() => set(f.key, Math.min(f.max, +(Number(value) + f.step).toFixed(2)))} aria-label={`Increase ${f.label}`}>+</button>
            </span>}
          </label>
        })}
      </div>
    </div>
  </div>
}

export function Customize({ state, world, send, onClose }: { state: State; world: World; send: Send; onClose: () => void }) {
  const me = state.self
  const taken = new Set(state.roster.filter(p => p.id !== me.id).map(p => p.color))
  const [tab, setTab] = useState<'color' | 'hat' | 'pet'>('color')
  return <div className="overlay panel-overlay" role="dialog" aria-label="Customize" onClick={onClose}>
    <div className="sheet customize" onClick={e => e.stopPropagation()}>
      <header><strong>Customize</strong><button className="icon" onClick={onClose} aria-label="Close">×</button></header>
      <div className="customize-body">
        <div className="preview"><Bot color={me.color} hat={me.hat} size={150} /><strong>{me.name}</strong><small>Pet: {me.pet}</small></div>
        <div>
          <div className="tabs" role="tablist">{(['color', 'hat', 'pet'] as const).map(t => <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)}>{t}</button>)}</div>
          {tab === 'color' && <div className="swatches">{world.colors.map(c => <button key={c} aria-label={`Color ${c}`} aria-pressed={me.color === c} disabled={taken.has(c)} style={{ background: c }} onClick={() => send({ type: 'look', color: c })}>{me.color === c ? '✓' : taken.has(c) ? '×' : ''}</button>)}</div>}
          {tab === 'hat' && <div className="items">{world.hats.map(h => <button key={h} aria-pressed={me.hat === h} onClick={() => send({ type: 'look', hat: h })}><Bot color={me.color} hat={h} size={52} /><span>{h}</span></button>)}</div>}
          {tab === 'pet' && <div className="items">{world.pets.map(p => <button key={p} aria-pressed={me.pet === p} onClick={() => send({ type: 'look', pet: p })}><span className="pet-icon">{{ none: '∅', drone: '🛸', cube: '▣', blob: '●', comet: '☄' }[p] ?? '?'}</span><span>{p}</span></button>)}</div>}
        </div>
      </div>
    </div>
  </div>
}

export function LobbyHud({ state, world, send }: { state: State; world: World; send: Send }) {
  const [panel, setPanel] = useState<'' | 'customize' | 'settings'>('')
  const [chat, setChat] = useState(false)
  const host = state.host === state.self.id
  const count = state.roster.length
  const ready = count >= 4 && state.roster.every(p => p.connected)
  const [copied, setCopied] = useState(false)
  return <>
    <div className="lobby-top">
      <div className="code-chip">
        <span>Room</span><strong>{state.code}</strong>
        <button className="icon" aria-label="Copy room code" onClick={() => { void navigator.clipboard?.writeText(state.code).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1200) }) }}>{copied ? '✓' : '⧉'}</button>
      </div>
      {host ? <button className={`toggle public ${state.public ? 'on' : ''}`} aria-pressed={state.public} onClick={() => send({ type: 'public', flag: !state.public })}>{state.public ? 'Public' : 'Private'}</button>
        : <span className="pill">{state.public ? 'Public' : 'Private'}</span>}
    </div>
    {state.countdown > 0 && <div className="countdown" aria-live="polite">{state.countdown}</div>}
    <div className="lobby-bottom">
      <button className="hud-btn" onClick={() => setPanel('customize')}><PaletteIcon size={40} />Customize</button>
      <button className="hud-btn" onClick={() => setPanel('settings')}><GearIcon size={40} />{host ? 'Settings' : 'Rules'}</button>
      <button className="hud-btn" onClick={() => setChat(!chat)}><ChatIcon size={40} />Chat</button>
      <div className="start-box">
        <span className={`players-count ${count >= 4 ? 'ok' : ''}`}>{count}/12 players</span>
        {host ? <button className="start" disabled={!ready} onClick={() => send({ type: 'start' })}>{state.countdown ? 'Cancel' : 'Start'}</button>
          : <span className="fine">Waiting for host…</span>}
      </div>
    </div>
    {!ready && host && <p className="lobby-hint">{count < 4 ? `Need ${4 - count} more player${4 - count > 1 ? 's' : ''} to launch. Share the room code.` : 'Waiting for disconnected players.'}</p>}
    {chat && <div className="floating-chat"><Chat messages={state.chat} send={send} selfId={state.self.id} canSend placeholder="Say hi to the crew" onClose={() => setChat(false)} /></div>}
    {panel === 'customize' && <Customize state={state} world={world} send={send} onClose={() => setPanel('')} />}
    {panel === 'settings' && <SettingsPanel state={state} send={send} onClose={() => setPanel('')} />}
  </>
}
