import { cx, type GameProps } from './shared'

const COUNT = 5

export function Lights({ data, click, onAction }: GameProps) {
  const switches = Array.from({ length: COUNT }, (_, i) => data.switches?.[i] ?? false)
  const live = switches.filter(Boolean).length

  return (
    <div className="mg-game">
      <p className="mg-hint">Flip every breaker on to bring the lighting grid back.</p>
      <div className="mg-lights">
        {switches.map((on, i) => (
          <div key={i} className="mg-lights-col">
            <span className={cx('mg-lights-lamp', on && 'mg-lights-lamp--on')} aria-hidden="true" />
            <button
              type="button"
              role="switch"
              aria-checked={on}
              aria-label={`Breaker ${i + 1}`}
              className={cx('mg-lights-switch', on && 'mg-lights-switch--on')}
              onClick={() => {
                click()
                onAction(String(i))
              }}
            >
              <span className="mg-lights-knob" />
            </button>
            <span className="mg-svg-label">B{i + 1}</span>
          </div>
        ))}
      </div>
      <p className={cx('mg-readout', live === COUNT && 'mg-readout--good')}>
        {live} / {COUNT} circuits live
      </p>
    </div>
  )
}
