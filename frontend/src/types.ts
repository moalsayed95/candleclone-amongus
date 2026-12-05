export type Point = [number, number]
export type Rect = [number, number, number, number]

export type MapData = {
  name: string; tile: number; cols: number; rows: number; grid: string[]
  rooms: { id: string; name: string; rect: Rect }[]
  doors: { room: string; rect: Rect }[]
}

export type World = {
  station: MapData; lobby: MapData
  colors: string[]; hats: string[]; pets: string[]
  vision: number; speed: number; radius: number
  emergency: Point
  vents: Record<string, { room: string; pos: Point; links: string[] }>
  stations: Record<string, { kind: string; room: string; pos: Point }>
  tasks: Record<string, { name: string; kind: string; category: string }>
  consoles: Record<string, { kind: string; room: string; pos: Point; sabotage?: string }>
  cameras: { id: string; name: string; pos: Point }[]
}

export type Look = { color: string; hat: string; pet?: string }

export type Actor = Look & {
  id: string; name: string; pet: string; x: number; y: number
  facing: number; moving: boolean; ghost: boolean; scanning: boolean
}

export type CrewEntry = Look & {
  id: string; name: string; connected: boolean; alive: boolean; role?: string
}

export type TaskView = {
  id: string; name: string; kind: string; category: string
  step: number; steps: number; station: string; done: boolean
}

export type Active = {
  type: 'task' | 'fix' | 'console'; id: string; kind: string; seed: number
  elapsed: number; task?: string; step?: number; steps?: number
}

export type Settings = {
  impostors: number; confirm_ejects: boolean; emergency_meetings: number
  emergency_cooldown: number; discussion_time: number; voting_time: number
  anonymous_votes: boolean; player_speed: number; crew_vision: number
  impostor_vision: number; kill_cooldown: number; kill_distance: 'short' | 'normal' | 'long'
  task_bar: 'always' | 'meetings' | 'never'; visual_tasks: boolean
  common_tasks: number; long_tasks: number; short_tasks: number
}

export type Self = Actor & {
  role: string; alive: boolean; retired: boolean; teleport: number
  tasks: TaskView[]; active: Active | null; vent: string; ventLinks: string[]
  cooldown: number; emergencies: number; emergencyWait: number; vision: number
  death: (Look & { ago: number }) | null
  sabotageWait?: number; doorWait?: Record<string, number>
}

export type Body = { id: string; name: string; color: string; x: number; y: number }

export type Sabotage = {
  kind: 'lights' | 'reactor' | 'oxygen' | 'comms'
  seconds?: number; switches?: boolean[]; held?: string[]; fixed?: string[]; code?: string
}

export type Meeting = {
  stage: 'splash' | 'discussion' | 'voting' | 'reveal'
  seconds: number; caller: string; reported: { name: string; color: string } | null
  voted: string[]; mine: string; tally?: Record<string, string[]>
}

export type ChatMessage = { id: string; name: string; color: string; text: string; ghost: boolean }

export type Consoles = {
  admin?: Record<string, number>
  cams?: { id: string; players: Actor[]; bodies: Body[] }[]
  vitals?: { id: string; name: string; color: string; status: 'alive' | 'dead' | 'away' }[]
}

export type Phase = 'lobby' | 'intro' | 'playing' | 'meeting' | 'ejection' | 'ended'

export type State = {
  type: 'state'; code: string; phase: Phase; host: string; public: boolean; round: number
  settings: Settings; impostorCap: number; countdown: number; phaseSeconds: number
  self: Self; players: Actor[]; roster: CrewEntry[]; bodies: Body[]
  taskbar: number | null; sabotage: Sabotage | null; doors: string[]
  vents: { vent: string; ago: number }[]; camsLive: boolean
  consoles: Consoles | null; meeting: Meeting | null
  ejection: (Partial<Look> & { id: string; name?: string; text: string; sub: string }) | null
  chat: ChatMessage[]; winner: string; reason: string
}

export type Send = (message: Record<string, unknown>) => void

export const RANGES = { use: 95, report: 150, vent: 75 }
export const KILL_DISTANCE = { short: 85, normal: 115, long: 155 }
