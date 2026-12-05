import assert from 'node:assert/strict'

const base = process.env.GAME_URL || 'http://127.0.0.1:8765'
const peers = []
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms))
async function waitFor(predicate, description, timeout = 15000) {
  const end = Date.now() + timeout
  while (!predicate()) {
    if (Date.now() > end) throw new Error(`Timed out: ${description}`)
    await sleep(25)
  }
}
async function join(name, room = '', token = '') {
  const peer = { ws: new WebSocket(base.replace(/^http/, 'ws') + '/ws'), state: null, errors: [], welcome: null }
  peer.ws.onopen = () => peer.ws.send(JSON.stringify({ name, room, token }))
  peer.ws.onmessage = event => {
    const message = JSON.parse(event.data)
    if (message.type === 'welcome') peer.welcome = message
    if (message.type === 'state') peer.state = message
    if (message.type === 'error') peer.errors.push(message.message)
  }
  peer.send = command => peer.ws.send(JSON.stringify(command))
  peers.push(peer)
  await waitFor(() => peer.state, `join ${name}`)
  return peer
}
// Walk in straight, legal increments like a real client (the server validates speed and walls).
async function walkTo(peer, x, y) {
  let { x: px, y: py } = peer.state.self
  while (Math.hypot(x - px, y - py) > 2) {
    const d = Math.hypot(x - px, y - py), step = Math.min(8, d)
    px += (x - px) / d * step; py += (y - py) / d * step
    peer.send({ type: 'move', x: px, y: py })
    await sleep(50)
  }
  await waitFor(() => Math.hypot(peer.state.self.x - x, peer.state.self.y - y) < 3, `${peer.state.self.name} arrives`)
}

try {
  const host = await join('TestNova')
  for (const name of ['TestMoss', 'TestPip', 'TestEcho']) await join(name, host.state.code)
  host.send({ type: 'settings', settings: { discussion_time: 0, voting_time: 30, kill_cooldown: 10 } })
  host.send({ type: 'public', flag: true })
  await waitFor(() => host.state.settings.discussion_time === 0 && host.state.public, 'host settings')
  const listing = await fetch(`${base}/rooms`).then(r => r.json())
  assert(listing.some(r => r.code === host.state.code), 'public lobby listed')
  host.send({ type: 'start' })
  await waitFor(() => peers.every(p => p.state.phase === 'intro'), 'countdown then intro', 9000)
  await waitFor(() => peers.every(p => p.state.phase === 'playing'), 'intro then playing', 9000)
  assert.equal(peers.filter(p => p.state.self.role === 'impostor').length, 1)
  for (const p of peers) {
    assert(p.state.self.tasks.length === 4)
    assert(p.state.roster.every(o => o.id === p.state.self.id || !('role' in o) || p.state.self.role === 'impostor'))
  }
  const imp = peers.find(p => p.state.self.role === 'impostor')
  const crew = peers.filter(p => p !== imp)
  const [victim, reporter] = crew
  crew[2].send({ type: 'kill', target: imp.state.self.id })
  await waitFor(() => crew[2].errors.some(e => e.includes('Only impostors')), 'reject forged elimination')
  const tp = imp.state.self.teleport
  imp.send({ type: 'move', x: imp.state.self.x + 600, y: imp.state.self.y })
  await waitFor(() => imp.state.self.teleport > tp, 'server rejects speed hack')
  const [vx, vy] = [victim.state.self.x, victim.state.self.y]
  await walkTo(imp, vx + 50, vy)
  await walkTo(reporter, vx - 60, vy + 40)
  await waitFor(() => imp.state.self.cooldown === 0, 'kill cooldown', 20000)
  imp.send({ type: 'kill', target: victim.state.self.id })
  await waitFor(() => !victim.state.self.alive && victim.state.self.death, 'elimination with kill animation data')
  await waitFor(() => reporter.state.bodies.length === 1, 'body visible to nearby crew')
  victim.send({ type: 'chat', text: 'boo from beyond' })
  await waitFor(() => victim.state.chat.length === 1, 'ghost chat delivered to ghosts')
  await sleep(200)
  assert.equal(reporter.state.chat.length, 0, 'ghost chat hidden from the living')
  reporter.send({ type: 'report', target: victim.state.self.id })
  await waitFor(() => peers.every(p => p.state.phase === 'meeting'), 'synchronized report')
  reporter.send({ type: 'chat', text: 'I saw that. Very subtle.' })
  await waitFor(() => peers.every(p => p.state.chat.some(m => m.text.startsWith('I saw'))), 'meeting chat')
  await waitFor(() => host.state.meeting.stage === 'voting', 'voting opens', 8000)
  peers.filter(p => p.state.self.alive).forEach(p => p.send({ type: 'vote', target: imp.state.self.id }))
  await waitFor(() => peers.every(p => p.state.meeting?.stage === 'reveal'), 'vote reveal')
  assert.equal(host.state.meeting.tally[imp.state.self.id].length, 3)
  await waitFor(() => peers.every(p => p.state.phase === 'ejection'), 'ejection scene', 8000)
  assert.match(host.state.ejection.text, /was an impostor/)
  await waitFor(() => peers.every(p => p.state.phase === 'ended' && p.state.winner === 'crew'), 'crew victory', 10000)
  assert(host.state.roster.every(p => p.role), 'roles revealed at the end')
  host.send({ type: 'reset' })
  await waitFor(() => peers.every(p => p.state.phase === 'lobby'), 'return to lobby')
  const old = crew[1]
  old.ws.close()
  await waitFor(() => host.state.roster.some(p => p.id === old.welcome.id && !p.connected), 'server sees departure')
  const returned = await join(old.state.self.name, host.state.code, old.welcome.token)
  assert.equal(returned.state.self.id, old.welcome.id)
  console.log('PASS: public lobby + host settings; countdown/intro; private roles and tasks; forged kill and speed hack rejected; walk, kill, kill animation data; ghost chat privacy; report; meeting chat; vote reveal; ejection; crew victory; reset; same-seat reconnect.')
} finally {
  peers.forEach(p => p.ws.close())
}
