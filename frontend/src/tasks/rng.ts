export type Rng = () => number

export function mulberry32(seed: number): Rng {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// Independent stream per mini-game so two games sharing a seed don't mirror each other.
export function rngFor(seed: number, salt: string): Rng {
  let h = 2166136261
  for (let i = 0; i < salt.length; i++) h = Math.imul(h ^ salt.charCodeAt(i), 16777619)
  return mulberry32((seed ^ h) >>> 0)
}

export function between(rand: Rng, min: number, max: number) {
  return min + rand() * (max - min)
}

export function intBelow(rand: Rng, max: number) {
  return Math.floor(rand() * max)
}

export function shuffled<T>(items: readonly T[], rand: Rng): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = intBelow(rand, i + 1)
    ;[out[i], out[j]] = [out[j], out[i]]
  }
  return out
}
