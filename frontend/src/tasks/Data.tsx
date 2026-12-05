import { useEffect, useMemo, useState } from 'react'
import { rngFor, shuffled } from './rng'
import { cx, useFrame, type GameProps } from './shared'

const DURATION_MS = 6000
const FILES = [
  'nav_drift.log', 'hull_strain_07.csv', 'crew_roster.dat', 'o2_cycle.bin', 'beacon_pings.log',
  'airlock_audit.txt', 'galley_stock.csv', 'reactor_flux.dat', 'star_catalog_v3.idx', 'maint_queue.json',
  'medbay_vitals.log', 'thruster_trim.cfg', 'comms_handshake.log', 'cargo_manifest.tsv', 'gyro_bias.dat',
  'shift_rota.txt', 'solar_wind.csv', 'door_events.log',
]

export function Data({ seed, step, done, finish, click, play }: GameProps) {
  const upload = step > 0
  const files = useMemo(() => shuffled(FILES, rngFor(seed, `data${step}`)).slice(0, 12), [seed, step])
  const [running, setRunning] = useState(false)
  const [progress, setProgress] = useState(0)
  const fileIdx = Math.min(files.length - 1, Math.floor(progress * files.length))

  useFrame((dt) => setProgress((p) => Math.min(1, p + dt / DURATION_MS)), running && !done)

  useEffect(() => {
    if (running && fileIdx > 0) play('tick')
  }, [fileIdx, running, play])

  useEffect(() => {
    if (progress >= 1) finish()
  }, [progress, finish])

  const from = upload ? 'Datapad' : 'Ops archive'
  const to = upload ? 'Comms array' : 'Datapad'

  return (
    <div className="mg-game">
      <p className="mg-hint">{upload ? 'Upload logs to comms' : 'Download logs'}</p>
      <div className="mg-data-link">
        <Node label={from} active={running} />
        <div className={cx('mg-data-wire', running && !done && 'mg-data-wire--flow')} aria-hidden="true">
          <span />
          <span />
          <span />
        </div>
        <Node label={to} active={progress >= 1} />
      </div>
      <div className="mg-meter" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(progress * 100)}>
        <div className="mg-meter-fill" style={{ width: `${progress * 100}%` }} />
      </div>
      <p className="mg-readout mg-mono">
        {running ? `${upload ? '↑' : '↓'} ${files[fileIdx]} · ${Math.ceil(((1 - progress) * DURATION_MS) / 1000)}s left` : 'Link idle'}
      </p>
      <button
        type="button"
        className="mg-btn"
        disabled={running}
        onClick={() => {
          click()
          setRunning(true)
        }}
      >
        {upload ? 'Upload' : 'Download'}
      </button>
    </div>
  )
}

function Node({ label, active }: { label: string; active: boolean }) {
  return (
    <figure className={cx('mg-data-node', active && 'mg-data-node--on')}>
      <svg viewBox="0 0 48 48" aria-hidden="true">
        <rect x="8" y="6" width="32" height="36" rx="4" />
        <path d="M14 15h20M14 22h20M14 29h12" />
        <circle cx="34" cy="35" r="2.5" />
      </svg>
      <figcaption className="mg-svg-label">{label}</figcaption>
    </figure>
  )
}
