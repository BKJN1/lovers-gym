// Генерирует иконки приложения без зависимостей: npm-скрипт не нужен, запуск — node scripts/icons.mjs
import { writeFileSync } from 'node:fs'
import { deflateSync } from 'node:zlib'

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (buf) => {
  let c = 0xffffffff
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type, data) => {
  const len = Buffer.alloc(4)
  len.writeUInt32BE(data.length)
  const td = Buffer.concat([Buffer.from(type), data])
  const c = Buffer.alloc(4)
  c.writeUInt32BE(crc(td))
  return Buffer.concat([len, td, c])
}

// Иконка «Гриф»: оранжевая штанга по диагонали на графите. Координаты — в системе 0..100, как в icon.svg.
const BG = [0x12, 0x13, 0x14]
const FG = [0xff, 0x7a, 0x1a]
const ANGLE = (-40 * Math.PI) / 180
// [x, y, w, h, радиус скругления]
const RECTS = [
  [18, 47, 64, 6, 2],
  [20, 31, 9, 38, 3],
  [30, 36, 6, 28, 2],
  [71, 31, 9, 38, 3],
  [64, 36, 6, 28, 2],
]
function inRound(px, py, [x, y, w, h, r]) {
  if (px < x || px > x + w || py < y || py > y + h) return false
  const cx = Math.min(Math.max(px, x + r), x + w - r)
  const cy = Math.min(Math.max(py, y + r), y + h - r)
  return (px - cx) ** 2 + (py - cy) ** 2 <= r * r
}
function covered(u, v) {
  // точку поворачиваем обратно, чтобы проверять по неповёрнутым прямоугольникам
  const dx = u - 50
  const dy = v - 50
  const c = Math.cos(-ANGLE)
  const s = Math.sin(-ANGLE)
  const x = 50 + dx * c - dy * s
  const y = 50 + dx * s + dy * c
  return RECTS.some((r) => inRound(x, y, r))
}

function png(size) {
  const SS = 4 // сглаживание: 4×4 проб на пиксель
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      let hit = 0
      for (let i = 0; i < SS; i++)
        for (let j = 0; j < SS; j++) if (covered(((x + (i + 0.5) / SS) / size) * 100, ((y + (j + 0.5) / SS) / size) * 100)) hit++
      const a = hit / (SS * SS)
      const o = y * (size * 3 + 1) + 1 + x * 3
      for (let k = 0; k < 3; k++) raw[o + k] = Math.round(BG[k] * (1 - a) + FG[k] * a)
    }
  }
  const ihdr = Buffer.alloc(13)
  ihdr.writeUInt32BE(size, 0)
  ihdr.writeUInt32BE(size, 4)
  ihdr[8] = 8
  ihdr[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}

const out = new URL('../public/', import.meta.url)
for (const [name, size] of [['icon-192-v2.png', 192], ['icon-512-v2.png', 512], ['apple-touch-icon-v2.png', 180]]) writeFileSync(new URL(name, out), png(size))
writeFileSync(
  new URL('icon-v2.svg', out),
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" rx="22" fill="#121314"/><g transform="rotate(-40 50 50)" fill="#FF7A1A">${RECTS.map(([x, y, w, h, r]) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`).join('')}</g></svg>`,
)
console.log('icons ok')
