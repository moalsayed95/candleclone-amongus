import { useEffect, useState } from 'react'
import type { Send, State } from '../types'
import { Bot } from './Bot'

/** Seconds since mount; parents remount with a `key` to restart. */
function useElapsed() {
  const [start] = useState(() => performance.now())
  const [now, setNow] = useState(() => performance.now())
  useEffect(() => {
    let frame = 0
    const tick = () => { setNow(performance.now()); frame = requestAnimationFrame(tick) }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [])
  return (now - start) / 1000
}

export function Intro({ state }: { state: State }) {
  const t = useElapsed()
  const me = state.self
  const impostor = me.role === 'impostor'
  const team = impostor ? state.roster.filter(p => p.role === 'impostor') : state.roster
  const count = Math.min(state.settings.impostors, state.impostorCap)
  if (t < 1.8) return <div className="overlay cinematic hush"><p className="hush-text">Quiet now<span>…</span></p><small>Roles are being handed out.</small></div>
  return <div className={`overlay cinematic role-intro ${impostor ? 'impostor' : 'crew'}`}>
    <h1>{impostor ? 'Impostor' : 'Crewmate'}</h1>
    <p>{impostor ? (team.length > 1 ? 'Your accomplices are marked in red.' : 'You work alone. Eliminate the crew.')
      : `${count} impostor${count === 1 ? ' is' : 's are'} hiding aboard.`}</p>
    <div className="lineup">
      {[...team].sort(p => (p.id === me.id ? -1 : 1)).map((p, i) => <div key={p.id} className="lineup-bot" style={{ animationDelay: `${0.1 + i * 0.08}s`, zIndex: p.id === me.id ? 5 : 1 }}>
        <Bot color={p.color} hat={p.hat} size={p.id === me.id ? 120 : 84} />
        <span>{p.name}</span>
      </div>)}
    </div>
  </div>
}

export function Splash({ state }: { state: State }) {
  const m = state.meeting!
  const caller = state.roster.find(p => p.id === m.caller)
  return <div className={`overlay cinematic splash ${m.reported ? 'body' : 'emergency'}`}>
    <div className="splash-band">
      <h1>{m.reported ? 'Body reported' : 'Emergency meeting'}</h1>
      <div className="splash-bots">
        {caller && <Bot color={caller.color} hat={caller.hat} size={110} />}
        {m.reported && <Bot color={m.reported.color} hat="none" size={90} dead />}
      </div>
      <p>{m.reported ? `${caller?.name} found ${m.reported.name}.` : `${caller?.name} pressed the button.`}</p>
    </div>
  </div>
}

export function Ejection({ state }: { state: State }) {
  const e = state.ejection!
  const t = useElapsed()
  const chars = Math.floor(Math.max(0, t - 0.8) * 26)
  const text = e.text.slice(0, chars)
  const sub = chars > e.text.length + 10 ? e.sub : ''
  return <div className="overlay cinematic ejection">
    <div className="starfield" />
    {e.id && e.color && <div className="drifter" style={{ left: `${-10 + t * 18}%`, transform: `rotate(${t * 140}deg)` }}>
      <Bot color={e.color} hat={e.hat ?? 'none'} size={96} />
    </div>}
    <div className="eject-text"><h2>{text}<span className="caret">{chars < e.text.length ? '▌' : ''}</span></h2><p>{sub}</p></div>
  </div>
}

export function Ending({ state, send }: { state: State; send: Send }) {
  const me = state.self
  const won = (state.winner === 'impostor') === (me.role === 'impostor')
  const winners = state.roster.filter(p => p.role === state.winner)
  return <div className={`overlay cinematic ending ${won ? 'victory' : 'defeat'}`}>
    <h1>{won ? 'Victory' : 'Defeat'}</h1>
    <p>{state.reason}</p>
    <div className="lineup">
      {winners.map((p, i) => <div key={p.id} className="lineup-bot" style={{ animationDelay: `${0.2 + i * 0.1}s` }}>
        <Bot color={p.color} hat={p.hat} size={96} ghost={!p.alive} />
        <span>{p.name}</span>
      </div>)}
    </div>
    <p className="fine">{state.winner === 'crew' ? 'Crew' : 'Impostors'}: {winners.map(p => p.name).join(', ')}</p>
    <div className="ending-actions">
      <span>Back to the shuttle in {state.phaseSeconds}s</span>
      {state.host === me.id && <button className="primary" onClick={() => send({ type: 'reset' })}>Return now</button>}
    </div>
  </div>
}

export function KillFlash({ state }: { state: State }) {
  const d = state.self.death
  if (!d || d.ago > 2.6) return null
  return <div className="overlay cinematic kill-flash" aria-live="assertive">
    <div className="kill-stage">
      <div className="attacker"><Bot color={d.color} hat={d.hat} size={130} /></div>
      <div className="bolt" />
      <div className="victim"><Bot color={state.self.color} hat={state.self.hat} size={120} facing={-1} /></div>
    </div>
    <p>You were powered down.</p>
  </div>
}
