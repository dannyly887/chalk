// Draws the app icons (a loaded barbell) and writes them as PNG. No image library needed.
import { deflateSync, crc32 as zcrc } from 'node:zlib'
import { writeFileSync } from 'node:fs'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = zcrc ?? ((b) => {
  let c = 0xffffffff
  for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
})
const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16))

// x, y, w, h, radius, colour on a 100-unit canvas
const SHAPES = [
  [8, 47, 84, 6, 3, '#C9D3DB'],
  [27, 22, 11, 56, 3.5, '#FFC629'],
  [62, 22, 11, 56, 3.5, '#FFC629'],
  [18, 31, 7, 38, 3, '#4A90E8'],
  [75, 31, 7, 38, 3, '#E0662F'],
]
const inside = (px, py, [x, y, w, h, r]) => {
  const dx = Math.max(x + r - px, 0, px - (x + w - r))
  const dy = Math.max(y + r - py, 0, py - (y + h - r))
  return px >= x && px <= x + w && py >= y && py <= y + h && dx * dx + dy * dy <= r * r
}
function png(size, { radius = 0, scale = 1 }) {
  const S = 4
  const raw = Buffer.alloc((size * 4 + 1) * size)
  const bg = [0, 0, 100, 100, radius, '#1B2530']
  const layers = SHAPES.map((s) => ({ s, c: hex(s[5]) }))
  const bgc = hex(bg[5])
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      let r = 0, g = 0, b = 0, a = 0
      for (let i = 0; i < S * S; i++) {
        const ux = ((x + ((i % S) + 0.5) / S) / size) * 100
        const uy = ((y + (Math.floor(i / S) + 0.5) / S) / size) * 100
        if (radius && !inside(ux, uy, bg)) continue
        const sx = (ux - 50) / scale + 50
        const sy = (uy - 50) / scale + 50
        let c = bgc
        for (const l of layers) if (inside(sx, sy, l.s)) c = l.c
        r += c[0]; g += c[1]; b += c[2]; a++
      }
      const o = y * (size * 4 + 1) + 1 + x * 4
      if (a) { raw[o] = r / a; raw[o + 1] = g / a; raw[o + 2] = b / a }
      raw[o + 3] = (a / (S * S)) * 255
    }
  }
  const chunk = (type, data) => {
    const body = Buffer.concat([Buffer.from(type), data])
    const len = Buffer.alloc(4); len.writeUInt32BE(data.length)
    const sum = Buffer.alloc(4); sum.writeUInt32BE(crc(body))
    return Buffer.concat([len, body, sum])
  }
  const head = Buffer.alloc(13)
  head.writeUInt32BE(size, 0); head.writeUInt32BE(size, 4); head[8] = 8; head[9] = 6
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', head), chunk('IDAT', deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0)),
  ])
}
writeFileSync('public/icon-192.png', png(192, { radius: 22 }))
writeFileSync('public/icon-512.png', png(512, { radius: 22 }))
writeFileSync('public/icon-maskable-512.png', png(512, { scale: 0.78 }))
writeFileSync('public/apple-touch-icon.png', png(180, { scale: 0.9 }))
