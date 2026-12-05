export type Sound =
  | 'step' | 'kill' | 'meeting' | 'report' | 'vote' | 'task' | 'click' | 'success' | 'fail'
  | 'tick' | 'alarm' | 'vent' | 'eject' | 'victory' | 'defeat' | 'start' | 'chat' | 'role' | 'door'

let context: AudioContext | null = null
let muted = localStorage.getItem('orbital-muted') === '1'

export const isMuted = () => muted
export function setMuted(value: boolean) {
  muted = value
  try { localStorage.setItem('orbital-muted', value ? '1' : '0') } catch { /* storage unavailable */ }
}

function ctx() {
  if (!context) context = new AudioContext()
  if (context.state === 'suspended') void context.resume()
  return context
}

function tone(freq: number, start: number, duration: number, type: OscillatorType = 'sine', gain = 0.15, slideTo?: number) {
  const c = ctx(), osc = c.createOscillator(), amp = c.createGain()
  const t = c.currentTime + start
  osc.type = type
  osc.frequency.setValueAtTime(freq, t)
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + duration)
  amp.gain.setValueAtTime(0.0001, t)
  amp.gain.exponentialRampToValueAtTime(gain, t + 0.01)
  amp.gain.exponentialRampToValueAtTime(0.0001, t + duration)
  osc.connect(amp).connect(c.destination)
  osc.start(t)
  osc.stop(t + duration + 0.05)
}

function noise(start: number, duration: number, gain = 0.1, filter = 1200, type: BiquadFilterType = 'lowpass') {
  const c = ctx(), length = Math.ceil(c.sampleRate * duration)
  const buffer = c.createBuffer(1, length, c.sampleRate), data = buffer.getChannelData(0)
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length)
  const src = c.createBufferSource(), f = c.createBiquadFilter(), amp = c.createGain()
  src.buffer = buffer
  f.type = type
  f.frequency.value = filter
  amp.gain.value = gain
  src.connect(f).connect(amp).connect(c.destination)
  src.start(c.currentTime + start)
}

export function play(sound: Sound) {
  if (muted) return
  try {
    switch (sound) {
      case 'step': noise(0, 0.06, 0.05, 500); break
      case 'click': tone(880, 0, 0.05, 'square', 0.05); break
      case 'tick': tone(1400, 0, 0.03, 'square', 0.04); break
      case 'chat': tone(660, 0, 0.06, 'sine', 0.08); tone(990, 0.05, 0.08, 'sine', 0.06); break
      case 'vote': tone(520, 0, 0.08, 'triangle', 0.12); tone(780, 0.07, 0.12, 'triangle', 0.1); break
      case 'success':
      case 'task': [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.07, 0.18, 'triangle', 0.1)); break
      case 'fail': tone(220, 0, 0.18, 'sawtooth', 0.08, 140); break
      case 'kill': noise(0, 0.25, 0.25, 3000, 'highpass'); tone(160, 0, 0.35, 'sawtooth', 0.2, 50); tone(1200, 0, 0.12, 'square', 0.08, 300); break
      case 'vent': noise(0, 0.18, 0.18, 800); tone(90, 0.02, 0.2, 'square', 0.08, 60); break
      case 'door': tone(120, 0, 0.25, 'square', 0.1, 70); noise(0.05, 0.2, 0.15, 400); break
      case 'report':
      case 'meeting':
        for (let i = 0; i < 3; i++) { tone(740, i * 0.32, 0.16, 'square', 0.12); tone(554, i * 0.32 + 0.16, 0.16, 'square', 0.12) }
        break
      case 'alarm': tone(900, 0, 0.22, 'sawtooth', 0.07, 600); break
      case 'eject': noise(0, 1.4, 0.12, 600); tone(300, 0, 1.4, 'sine', 0.08, 60); break
      case 'victory': [392, 523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.12, 0.5, 'triangle', 0.12)); break
      case 'defeat': [392, 349, 311, 262].forEach((f, i) => tone(f, i * 0.18, 0.6, 'sawtooth', 0.07)); break
      case 'start': tone(220, 0, 0.6, 'triangle', 0.12, 880); break
      case 'role': tone(110, 0, 1.2, 'sawtooth', 0.08); tone(165, 0.05, 1.2, 'sawtooth', 0.06); tone(220, 0.1, 1.2, 'triangle', 0.1); break
    }
  } catch { /* audio unavailable */ }
}
