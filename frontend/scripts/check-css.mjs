// Fails when a rule in src/index.css could leak between the landing page and the game.
import { readFileSync } from 'node:fs'

const FILE = new URL('../src/index.css', import.meta.url)
const SHARED = new Set(['fine', 'warn', 'eyebrow', 'icon', 'primary', 'quiet', 'dot', 'toast', 'overlay', 'sheet', 'reconnect'])
const ROOT = /^\.(landing-page|game)(?![\w-])/

export function parse(css, offset = 0) {
  const nodes = []
  let i = 0
  while (i < css.length) {
    if (/\s/.test(css[i])) { i++; continue }
    if (css.startsWith('/*', i)) { i = css.indexOf('*/', i) + 2; continue }
    const open = css.indexOf('{', i)
    if (open < 0) break
    let depth = 1, close = open + 1
    while (depth && close < css.length) { if (css[close] === '{') depth++; else if (css[close] === '}') depth--; close++ }
    const prelude = css.slice(i, open)
    const body = css.slice(open + 1, close - 1)
    const start = offset + i
    if (prelude.trim().startsWith('@media')) nodes.push(...parse(body, offset + open + 1))
    else if (!prelude.trim().startsWith('@')) nodes.push({ selector: prelude.trim(), start, end: offset + open })
    i = close
  }
  return nodes
}

export function unscoped(selector) {
  return selector.split(',').map(s => s.trim()).filter(s => {
    if (ROOT.test(s)) return false
    const first = s.match(/\.([a-zA-Z][\w-]*)/)
    return first !== null && !SHARED.has(first[1])
  })
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const problems = parse(readFileSync(FILE, 'utf8')).flatMap(rule => unscoped(rule.selector))
  if (problems.length) {
    for (const s of problems) console.error(`index.css: unscoped selector "${s}"`)
    console.error(`\n${problems.length} selector(s) can leak between screens. Prefix landing styles with ".landing-page " and game styles with ".game ".\nOnly add a class to SHARED in scripts/check-css.mjs if both screens really use it.`)
    process.exit(1)
  }
  console.log('index.css: every selector is scoped')
}
