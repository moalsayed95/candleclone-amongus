import { useCallback, useEffect, useRef, useState, type ComponentType } from 'react'
import { Align } from './Align'
import { Calibrate } from './Calibrate'
import { Chart } from './Chart'
import { Chute } from './Chute'
import { Comms } from './Comms'
import { Data } from './Data'
import { Filter } from './Filter'
import { Fuel } from './Fuel'
import { Lights } from './Lights'
import { Oxygen } from './Oxygen'
import { Reactor } from './Reactor'
import { Scan } from './Scan'
import { Sequence } from './Sequence'
import { cx, useFlash, useLatest, type GameProps } from './shared'
import { Swipe } from './Swipe'
import { Water } from './Water'
import { Wires } from './Wires'
import './tasks.css'

export type MinigameKind =
  | 'wires' | 'swipe' | 'sequence' | 'fuel' | 'data' | 'align' | 'scan' | 'chart'
  | 'filter' | 'calibrate' | 'chute' | 'water'
  | 'lights' | 'reactor' | 'oxygen' | 'comms'
export type MinigameSound = 'click' | 'success' | 'fail' | 'tick'
export type MinigameProps = {
  kind: MinigameKind
  title: string
  step: number
  steps: number
  seed: number
  data?: {
    switches?: boolean[]
    code?: string
    held?: boolean
    partner?: boolean
    progress?: number
  }
  onComplete: () => void
  onAction?: (value: string) => void
  onClose: () => void
  play?: (sound: MinigameSound) => void
}

const games: Record<MinigameKind, ComponentType<GameProps>> = {
  wires: Wires,
  swipe: Swipe,
  sequence: Sequence,
  fuel: Fuel,
  data: Data,
  align: Align,
  scan: Scan,
  chart: Chart,
  filter: Filter,
  calibrate: Calibrate,
  chute: Chute,
  water: Water,
  lights: Lights,
  reactor: Reactor,
  oxygen: Oxygen,
  comms: Comms,
}

const COMPLETE_DELAY_MS = 600
const EMPTY_DATA: NonNullable<MinigameProps['data']> = {}

export function Minigame(props: MinigameProps) {
  return <Stage key={`${props.kind}:${props.step}:${props.seed}`} {...props} />
}

function Stage({ kind, title, step, steps, seed, data, onComplete, onAction, onClose, play }: MinigameProps) {
  const [done, setDone] = useState(false)
  const [failing, flashFail] = useFlash(420)
  const completeRef = useLatest(onComplete)
  const closeRef = useLatest(onClose)
  const actionRef = useLatest(onAction)
  const playRef = useLatest(play)
  const finished = useRef(false)
  const pending = useRef(false)
  const timer = useRef(0)

  const sound = useCallback((s: MinigameSound) => playRef.current?.(s), [playRef])
  const click = useCallback(() => sound('click'), [sound])
  const fail = useCallback(() => {
    sound('fail')
    flashFail()
  }, [sound, flashFail])
  const action = useCallback((value: string) => actionRef.current?.(value), [actionRef])

  const fire = useCallback(() => {
    if (!pending.current) return
    pending.current = false
    completeRef.current()
  }, [completeRef])

  const finish = useCallback(() => {
    if (finished.current) return
    finished.current = true
    pending.current = true
    setDone(true)
    sound('success')
    timer.current = window.setTimeout(fire, COMPLETE_DELAY_MS)
  }, [fire, sound])

  // If the panel is closed during the success flourish, the step still counts.
  useEffect(
    () => () => {
      window.clearTimeout(timer.current)
      fire()
    },
    [fire],
  )

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return
      e.preventDefault()
      closeRef.current()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closeRef])

  const Game = games[kind]
  return (
    <div className="mg-overlay">
      <section
        className={cx('mg-panel', `mg-kind-${kind}`, failing && 'mg-panel--fail', done && 'mg-panel--done')}
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <header className="mg-head">
          <span className="mg-head-mark" aria-hidden="true" />
          <h2 className="mg-title">{title}</h2>
          {steps > 1 && (
            <span className="mg-step">
              Step {step + 1} of {steps}
            </span>
          )}
          <button type="button" className="mg-close" aria-label="Close" onClick={() => closeRef.current()}>
            ×
          </button>
        </header>
        <div className="mg-body">
          <Game
            seed={seed}
            step={step}
            steps={steps}
            data={data ?? EMPTY_DATA}
            done={done}
            finish={finish}
            fail={fail}
            click={click}
            play={sound}
            onAction={action}
          />
          {done && (
            <div className="mg-complete" role="status">
              <span className="mg-complete-badge">
                <svg viewBox="0 0 24 24" aria-hidden="true">
                  <path d="M5 12.5l4.5 4.5L19 7.5" />
                </svg>
                {steps > 1 && step + 1 < steps ? 'Step complete' : 'Task complete'}
              </span>
            </div>
          )}
        </div>
      </section>
    </div>
  )
}
