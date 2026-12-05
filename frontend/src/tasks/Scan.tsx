import { useEffect, useMemo } from 'react'
import { intBelow, rngFor } from './rng'
import { clamp, type GameProps } from './shared'

export function Scan({ seed, data, finish }: GameProps) {
  const progress = clamp(data.progress ?? 0, 0, 1)
  const readout = useMemo(() => {
    const rand = rngFor(seed, 'scan')
    return [
      ['Subject', `CX-${100 + intBelow(rand, 900)}`],
      ['Pulse', `${58 + intBelow(rand, 30)} bpm`],
      ['Mass', `${55 + intBelow(rand, 40)} kg`],
      ['Clearance', ['Deck', 'Ops', 'Eng', 'Med'][intBelow(rand, 4)]],
    ]
  }, [seed])

  useEffect(() => {
    if (progress >= 1) finish()
  }, [progress, finish])

  const shown = Math.floor(progress * readout.length * 1.2)

  return (
    <div className="mg-game">
      <div className="mg-scan">
        <svg className="mg-scan-ring" viewBox="0 0 200 200" aria-hidden="true">
          <circle cx="100" cy="100" r="86" className="mg-scan-orbit mg-scan-orbit--a" />
          <circle cx="100" cy="100" r="68" className="mg-scan-orbit mg-scan-orbit--b" />
          <circle cx="100" cy="100" r="50" className="mg-scan-core" />
          <circle
            cx="100"
            cy="100"
            r="96"
            className="mg-scan-progress"
            pathLength={1}
            strokeDasharray={`${progress} 1`}
            transform="rotate(-90 100 100)"
          />
          <rect x="30" y="98" width="140" height="4" rx="2" className="mg-scan-sweep" />
        </svg>
        <dl className="mg-scan-data">
          {readout.map(([k, v], i) => (
            <div key={k}>
              <dt>{k}</dt>
              <dd>{i < shown ? v : '···'}</dd>
            </div>
          ))}
        </dl>
      </div>
      <div className="mg-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <div className="mg-meter-fill" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="mg-readout" role="status">
        {progress >= 1 ? 'Scan accepted' : 'Hold still…'} {Math.round(progress * 100)}%
      </p>
    </div>
  )
}
