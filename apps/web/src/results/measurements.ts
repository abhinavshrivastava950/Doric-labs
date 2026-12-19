import type { Opening, Room } from '../three/planjson'

const metresPerFoot = 0.3048

export function roomSize({ polygon, area_m2 }: Room) {
  const xs = polygon.map(p => p.x)
  const ys = polygon.map(p => p.y)
  const width = Math.max(...xs) - Math.min(...xs)
  const depth = Math.max(...ys) - Math.min(...ys)
  const area = area_m2 ?? Math.abs(polygon.reduce((sum, p, i) => {
    const next = polygon[(i + 1) % polygon.length]
    return sum + p.x * next.y - next.x * p.y
  }, 0)) / 2
  return {
    area,
    feet: `${(width / metresPerFoot).toFixed(1)} × ${(depth / metresPerFoot).toFixed(1)} ft`,
    metres: `${width.toFixed(2)} × ${depth.toFixed(2)} m`,
  }
}

export function squareFeet(area: number) {
  return Math.round(area / metresPerFoot ** 2).toLocaleString('en-IN')
}

export function openingSchedule(openings: Opening[]) {
  const counts = { D: 0, W: 0, V: 0, O: 0 }
  const occurrences = new Map<string, number>()
  for (const { id } of openings) {
    const mark = id.trim().toUpperCase()
    occurrences.set(mark, (occurrences.get(mark) ?? 0) + 1)
  }
  function allocate(prefix: keyof typeof counts) {
    let code: string
    do {
      code = `${prefix}${++counts[prefix]}`
    } while (occurrences.has(code))
    return code
  }
  const groups = new Map<string, { code: string; label: string; size: string; quantity: number }>()
  for (const { id, type, subtype, width_m, height_m } of openings) {
    const prefix = subtype === 'ventilator' ? 'V' : type === 'door' ? 'D' : type === 'window' ? 'W' : 'O'
    const label = prefix === 'V' ? 'ventilator' : [subtype, type].filter(Boolean).join(' ')
    const mark = id.trim().toUpperCase()
    const supplied = mark[0] === prefix && /^[DWVO]\d*$/.test(mark) && occurrences.get(mark) === 1 ? mark : ''
    const size = `${Math.round(width_m * 1000)} × ${Math.round(height_m * 1000)}`
    const key = `${supplied}/${label}/${size}`
    const existing = groups.get(key)
    if (existing) {
      existing.quantity++
    } else {
      groups.set(key, {
        code: supplied || allocate(prefix),
        label: label[0].toUpperCase() + label.slice(1),
        size,
        quantity: 1,
      })
    }
  }
  return [...groups.values()].sort((a, b) =>
    'DWVO'.indexOf(a.code[0]) - 'DWVO'.indexOf(b.code[0]) || Number(a.code.slice(1)) - Number(b.code.slice(1)))
}
