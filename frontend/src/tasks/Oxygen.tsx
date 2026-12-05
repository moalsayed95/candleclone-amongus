import { useEffect, useRef, useState } from 'react'
import { useLatest, type GameProps } from './shared'

const MAX = 5

export function Oxygen({ data, click, fail, onAction }: GameProps) {
  const [entry, setEntry] = useState('')
  const entryRef = useRef('')
  const code = data.code ?? ''

  const set = (next: string) => {
    entryRef.current = next
    setEntry(next)
  }
  const digit = (d: string) => {
    click()
    if (entryRef.current.length < MAX) set(entryRef.current + d)
  }
  const clear = () => {
    click()
    set('')
  }
  const enter = () => {
    const value = entryRef.current
    if (code && value !== code) fail()
    else click()
    onAction(value)
    set('')
  }

  const keys = useLatest({ digit, clear, enter, back: () => set(entryRef.current.slice(0, -1)) })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (/^[0-9]$/.test(e.key)) keys.current.digit(e.key)
      else if (e.key === 'Enter') keys.current.enter()
      else if (e.key === 'Backspace') keys.current.back()
      else if (e.key === 'Delete') keys.current.clear()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [keys])

  return (
    <div className="mg-game">
      <p className="mg-hint">Enter the filter reset code from the maintenance note.</p>
      <div className="mg-oxy">
        <aside className="mg-oxy-note">
          <span className="mg-oxy-note-pin" aria-hidden="true" />
          <small>Filter reset code</small>
          <b className="mg-mono">{code || '—————'}</b>
          <small>— shift lead</small>
        </aside>
        <div className="mg-oxy-pad">
          <div className="mg-oxy-display mg-mono" aria-live="polite">
            {Array.from({ length: MAX }, (_, i) => (
              <span key={i}>{entry[i] ?? '·'}</span>
            ))}
          </div>
          <div className="mg-oxy-keys">
            {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
              <button key={d} type="button" className="mg-oxy-key" onClick={() => digit(d)}>
                {d}
              </button>
            ))}
            <button type="button" className="mg-oxy-key mg-oxy-key--clear" onClick={clear} aria-label="Clear">
              CLR
            </button>
            <button type="button" className="mg-oxy-key" onClick={() => digit('0')}>
              0
            </button>
            <button type="button" className="mg-oxy-key mg-oxy-key--enter" onClick={enter} aria-label="Enter">
              ENT
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}
