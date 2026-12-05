export type Seat = { name: string; color: string; room: string; token: string }
const key = 'orbital-alibi-seat'

export function loadSeat(): { seat: Seat | null; error: string } {
  try {
    const raw = sessionStorage.getItem(key)
    if (!raw) return { seat: null, error: '' }
    const value: unknown = JSON.parse(raw)
    if (typeof value !== 'object' || value === null
      || !('name' in value) || typeof value.name !== 'string'
      || !('color' in value) || typeof value.color !== 'string'
      || !('room' in value) || typeof value.room !== 'string'
      || !('token' in value) || typeof value.token !== 'string') {
      return { seat: null, error: 'Saved seat is invalid. Create or join a new room.' }
    }
    return { seat: { name: value.name, color: value.color, room: value.room, token: value.token }, error: '' }
  } catch (error) {
    if (error instanceof SyntaxError || error instanceof DOMException)
      return { seat: null, error: 'Saved seat could not be read. Refresh recovery is unavailable.' }
    throw error
  }
}

export function saveSeat(seat: Seat | null): string {
  try {
    if (seat) sessionStorage.setItem(key, JSON.stringify(seat))
    else sessionStorage.removeItem(key)
    return ''
  } catch (error) {
    if (error instanceof DOMException) return 'Browser storage is unavailable. Reconnect before refreshing this tab.'
    throw error
  }
}
