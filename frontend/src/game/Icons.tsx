type Props = { size?: number }

const ink = { stroke: '#15171b', strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const }

export function UseIcon({ size = 64 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path {...ink} fill="#f4f1e8" d="M20 34V16a4 4 0 0 1 8 0v12V10a4 4 0 0 1 8 0v18V13a4 4 0 0 1 8 0v17-9a4 4 0 0 1 8 0v18c0 12-8 19-18 19-8 0-12-4-16-10l-7-11a4 4 0 0 1 6-5z" />
  </svg>
}

export function ReportIcon({ size = 64 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path {...ink} fill="#e4473c" d="M10 26h10l26-14v40L20 38H10z" />
    <path {...ink} fill="#f4f1e8" d="M16 38l5 16h8l-4-16" />
    <path {...ink} fill="none" d="M52 24c3 2 3 14 0 16" />
  </svg>
}

export function KillIcon({ size = 64 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path {...ink} fill="#ffd54a" d="M36 4L12 36h16l-4 24 26-34H34z" />
  </svg>
}

export function VentIcon({ size = 64 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <rect {...ink} x="6" y="14" width="52" height="36" rx="7" fill="#a2adb4" />
    {[22, 29, 36, 43].map(y => <rect key={y} x="14" y={y - 2} width="36" height="4" rx="2" fill="#4c575f" />)}
  </svg>
}

export function SabotageIcon({ size = 64 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path {...ink} fill="#e4473c" d="M32 6l28 50H4z" />
    <path {...ink} strokeWidth={3} fill="#ffd54a" d="M34 18l-9 18h8l-3 14 11-19h-8z" />
  </svg>
}

export function MapIcon({ size = 30 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path {...ink} fill="#d9dfe3" d="M6 14l16-6 20 6 16-6v42l-16 6-20-6-16 6z" />
    <path {...ink} fill="none" d="M22 8v42M42 14v42" />
  </svg>
}

export function GearIcon({ size = 30 }: Props) {
  const teeth = Array.from({ length: 8 }, (_, i) => i * 45)
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <g fill="#2d3238">{teeth.map(a => <rect key={a} x="27" y="2" width="10" height="16" rx="2" transform={`rotate(${a} 32 32)`} />)}</g>
    <circle cx="32" cy="32" r="20" fill="#2d3238" />
    <circle cx="32" cy="32" r="8" fill="#e6eaed" />
  </svg>
}

export function ChatIcon({ size = 30 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path {...ink} fill="#f4f1e8" d="M8 12h48v32H28l-12 10v-10H8z" />
    <path {...ink} strokeWidth={3.5} fill="none" d="M18 24c4-3 8 3 12 0s8 3 12 0M18 33c4-3 8 3 12 0s8 3 12 0" />
  </svg>
}

export function PaletteIcon({ size = 30 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path {...ink} fill="#e9d7b5" d="M32 6C16 6 6 18 6 32s10 26 24 26c5 0 6-4 4-7s-1-7 4-7h6c8 0 14-5 14-13C58 17 47 6 32 6z" />
    <circle cx="20" cy="26" r="5" fill="#e4473c" /><circle cx="32" cy="18" r="5" fill="#3c6aa0" /><circle cx="44" cy="26" r="5" fill="#6fca5e" />
  </svg>
}

export function SendIcon({ size = 30 }: Props) {
  return <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
    <path {...ink} strokeWidth={3} fill="#2f7be5" d="M6 8l52 24L6 56l10-24z" />
  </svg>
}
