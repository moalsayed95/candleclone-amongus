import { useEffect, useRef, useState } from 'react'
import type { ChatMessage, Send } from '../types'
import { SendIcon } from './Icons'

type Props = { messages: ChatMessage[]; send: Send; canSend: boolean; placeholder: string; selfId: string; onClose?: () => void }

export function Chat({ messages, send, canSend, placeholder, selfId, onClose }: Props) {
  const [text, setText] = useState('')
  const log = useRef<HTMLDivElement>(null)
  useEffect(() => { log.current?.scrollTo(0, log.current.scrollHeight) }, [messages.length])
  return <div className="chat">
    <div className="chat-head"><strong>Chat</strong>{onClose && <button className="icon" onClick={onClose} aria-label="Close chat">×</button>}</div>
    <div className="chat-log" ref={log} role="log" aria-label="Chat messages">
      {messages.length === 0 && <p className="chat-empty">No messages yet.</p>}
      {messages.map((m, i) => <p key={i} className={`${m.ghost ? 'ghost' : ''} ${m.id === selfId ? 'mine' : ''}`}>
        <strong><i className="dot" style={{ background: m.color }} />{m.name}{m.ghost ? ' (ghost)' : ''}</strong>{m.text}</p>)}
    </div>
    <form onSubmit={e => { e.preventDefault(); if (text.trim()) { send({ type: 'chat', text }); setText('') } }}>
      <input aria-label="Chat message" maxLength={120} value={text} disabled={!canSend} placeholder={placeholder}
        onChange={e => setText(e.target.value)} onKeyDown={e => e.stopPropagation()} />
      <button disabled={!canSend || !text.trim()} aria-label="Send"><SendIcon size={28} /></button>
    </form>
  </div>
}
