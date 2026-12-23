const hex = (b: Uint8Array) => {
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('')
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`
}
const stamp = (b: Uint8Array, version: number) => {
  b[6] = (b[6] & 0x0f) | (version << 4)
  b[8] = (b[8] & 0x3f) | 0x80
  return hex(b)
}

/** Random UUID. randomUUID is missing on plain http, where getRandomValues still works. */
export const uuid = (): string => crypto.randomUUID?.() ?? stamp(crypto.getRandomValues(new Uint8Array(16)), 4)

/**
 * The same name gives the same UUID on every device (version 8, a custom hash).
 * For records that are "the same thing" everywhere: starter exercises, settings, a day's body weight.
 */
export function namedUuid(name: string): string {
  const b = new Uint8Array(16)
  for (let part = 0; part < 4; part++) {
    let h = 0x811c9dc5 ^ Math.imul(part + 1, 0x9e3779b1)
    for (let i = 0; i < name.length; i++) h = Math.imul(h ^ name.charCodeAt(i), 0x01000193)
    h = Math.imul(h ^ (h >>> 16), 0x85ebca6b)
    h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35)
    h ^= h >>> 16
    for (let i = 0; i < 4; i++) b[part * 4 + i] = (h >>> (i * 8)) & 255
  }
  return stamp(b, 8)
}

export const isUuid = (v: unknown): v is string =>
  typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v)
