import { useState } from 'react'
import type { Send, State } from '../types'
import { Bot } from './Bot'
import { Chat } from './Chat'
import { ChatIcon, ReportIcon } from './Icons'

export function Meeting({ state, send }: { state: State; send: Send }) {
  const m = state.meeting!
  const me = state.self
  const [pick, setPick] = useState('')
  const [chatOpen, setChatOpen] = useState(() => window.innerWidth > 900)
  const [seen, setSeen] = useState(0)
  const canVote = me.alive && !me.retired && m.stage === 'voting' && !m.mine
  const voters = (target: string) => m.tally?.[target] ?? []
  const colorOf = (id: string) => state.roster.find(p => p.id === id)?.color ?? '#9aa7b2'
  const unread = chatOpen ? 0 : Math.max(0, state.chat.length - seen)
  const vote = (target: string) => { send({ type: 'vote', target }); setPick('') }
  const header = m.stage === 'discussion' ? `Discussion ends in ${m.seconds}s`
    : m.stage === 'voting' ? `Voting ends in ${m.seconds}s` : m.stage === 'reveal' ? 'Votes are in' : ''
  return <div className="overlay meeting-overlay">
    <div className={`tablet ${chatOpen ? 'with-chat' : ''}`}>
      <section className="ballot">
        <header>
          <h2>Who is the impostor?</h2>
          <span className={`timer ${m.stage}`}>{header}</span>
        </header>
        {m.reported && <p className="reported"><span className="dot" style={{ background: m.reported.color }} /> {state.roster.find(p => p.id === m.caller)?.name} found {m.reported.name} powered down.</p>}
        <div className="cards">
          {state.roster.map(p => {
            const dead = !p.alive
            const selectable = canVote && !dead
            return <div key={p.id} className={`card ${dead ? 'dead' : ''} ${pick === p.id ? 'picked' : ''} ${m.mine === p.id ? 'mine' : ''}`}>
              <button className="card-main" disabled={!selectable} onClick={() => setPick(pick === p.id ? '' : p.id)}>
                <Bot color={p.color} hat={p.hat} size={46} dead={dead} />
                <span className="card-name" style={{ color: p.role === 'impostor' && me.role === 'impostor' ? '#ff826b' : undefined }}>{p.name}{p.id === me.id ? ' (you)' : ''}</span>
                {p.id === m.caller && <span className="badge megaphone" title={m.reported ? 'Reported the body' : 'Called the meeting'}><ReportIcon size={30} /></span>}
                {m.voted.includes(p.id) && m.stage !== 'reveal' && <span className="badge voted">VOTED</span>}
                {dead && <span className="badge x" aria-label="Out">✕</span>}
              </button>
              {pick === p.id && <div className="confirm"><button className="yes" onClick={() => vote(p.id)} aria-label={`Confirm vote for ${p.name}`}>✓</button><button className="no" onClick={() => setPick('')} aria-label="Cancel">✕</button></div>}
              {m.stage === 'reveal' && <div className="tally">{voters(p.id).map((v, i) => <i key={i} style={{ background: v === 'anonymous' ? '#9aa7b2' : colorOf(v), animationDelay: `${i * 0.25}s` }} />)}</div>}
            </div>
          })}
        </div>
        <footer>
          <div className="skip">
            {pick === 'skip' ? <span className="confirm"><button className="yes" onClick={() => vote('skip')} aria-label="Confirm skip">✓</button><button className="no" onClick={() => setPick('')} aria-label="Cancel">✕</button></span>
              : <button className="skip-button" disabled={!canVote} onClick={() => setPick('skip')}>Skip vote</button>}
            {m.stage === 'reveal' && <div className="tally">{voters('skip').map((v, i) => <i key={i} style={{ background: v === 'anonymous' ? '#9aa7b2' : colorOf(v) }} />)}</div>}
          </div>
          <span className="fine">{!me.alive ? 'Ghosts cannot vote. Chat stays among ghosts.' : m.mine ? 'Vote locked.' : m.stage === 'discussion' ? 'Talk it out. Voting opens soon.' : m.stage === 'voting' ? 'Pick a player or skip.' : ''}</span>
          <button className="chat-toggle" onClick={() => { setChatOpen(!chatOpen); setSeen(state.chat.length) }}><ChatIcon size={26} /> Chat{unread > 0 && <b>{unread}</b>}</button>
        </footer>
      </section>
      {chatOpen && <Chat messages={state.chat} send={send} selfId={me.id} canSend={!me.retired}
        placeholder={me.alive ? 'Make your case…' : 'Ghost chat (only ghosts see this)'} onClose={() => { setChatOpen(false); setSeen(state.chat.length) }} />}
    </div>
  </div>
}
