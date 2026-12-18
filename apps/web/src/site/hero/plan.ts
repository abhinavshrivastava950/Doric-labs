// The drafting sheet and model share a 12 × 10 m footprint. Draw at print
// resolution once so the fine lines stay sharp as the camera turns.
export function draftingSheet(size: number) {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = size
  const pen = canvas.getContext('2d')!
  pen.translate(size / 2, size / 2)
  pen.scale(size / 24, size / 24)
  pen.strokeStyle = pen.fillStyle = '#342e26'
  pen.lineWidth = 0.021

  function line(x: number, z: number, u: number, v: number) {
    pen.beginPath()
    pen.moveTo(x, z)
    pen.lineTo(u, v)
    pen.stroke()
  }
  function rect(x: number, z: number, w: number, d: number, radius = 0) {
    pen.beginPath()
    pen.roundRect(x, z, w, d, radius)
    pen.stroke()
  }
  function arc(x: number, z: number, r: number, start = 0, end = 2 * Math.PI) {
    pen.beginPath()
    pen.arc(x, z, r, start, end)
    pen.stroke()
  }
  function axis(dimensions: number[], edge: number, offset: number) {
    const first = dimensions[0],
      last = dimensions.at(-1)!
    pen.save()
    pen.lineWidth = 0.014
    pen.globalAlpha = 0.72
    pen.font = '.25px monospace'
    pen.textAlign = 'center'
    line(first - 0.48, offset, last + 0.5, offset)
    dimensions.forEach((x, i) => {
      line(x, edge, x, offset + 0.34)
      pen.lineWidth = 0.035
      line(x - 0.09, offset + 0.12, x + 0.09, offset - 0.12)
      pen.lineWidth = 0.014
      if (i)
        pen.fillText(
          ((x - dimensions[i - 1]) * 1000).toFixed(),
          (x + dimensions[i - 1]) / 2,
          offset - 0.13,
        )
    })
    pen.restore()
  }
  pen.save()
  pen.globalAlpha = 0.24
  pen.lineWidth = 0.013
  for (const x of [-6, -2.35, 2, 6]) line(x, -8, x, 8.8)
  for (const z of [-5, 0.8, 5]) line(-9.5, z, 9.5, z)
  pen.restore()
  axis([-6, -2.35, 2, 6], 5, 6.05)
  axis([-6, 6], 6, 6.75)
  pen.save()
  pen.rotate(Math.PI / 2)
  axis([-5, 0.8, 5], 6, 7.08)
  pen.rotate(Math.PI)
  axis([-5, -0.8, 5], 6, 7.1)
  pen.restore()

  // Walls, glazing, swing doors and thresholds.
  rect(-6, -5, 12, 10)
  rect(-5.84, -4.84, 11.68, 9.68)
  rect(-6, -4.92, 12, 9.84)
  const wall = (x: number, z: number, w: number, d: number) => pen.fillRect(x, z, w, d)
  for (const x of [-6, -2.42, 1.92, 5.84]) {
    wall(x, 4.84, 0.16, 0.16)
    wall(x, -5, 0.16, 0.16)
  }
  for (const z of [-5, 0.42, 4.35]) {
    wall(-6, z, 0.16, 0.65)
    wall(5.84, z, 0.16, 0.65)
  }
  wall(-6, -5, 12, 0.16)
  wall(-6, 4.84, 0.65, 0.16)
  wall(-2.95, 4.84, 1.1, 0.16)
  wall(1.55, 4.84, 1.2, 0.16)
  wall(5.35, 4.84, 0.65, 0.16)
  wall(-2.42, 1.82, 0.14, 3.18)
  wall(-2.42, -5, 0.14, 5.92)
  wall(1.93, -5, 0.14, 10)
  wall(-6, 0.73, 3.58, 0.14)
  wall(3, 0.73, 3, 0.14)
  wall(-6, -1.35, 2.65, 0.14)
  wall(2, -1.35, 2, 0.14)
  wall(4.9, -1.35, 1.1, 0.14)
  for (const x of [-4.6, -3.8, -0.76, 0.45, 3.6, 4.45]) line(x, 4.84, x, 5)
  for (const z of [-3.5, -2.5, 1.95, 3.22]) line(-6, z, -5.84, z)
  line(-2.42, 1.82, -3.32, 1.82)
  arc(-2.42, 1.82, 0.9, Math.PI, Math.PI * 1.5)
  line(3, 0.87, 3, 1.8)
  arc(3, 0.87, 0.93, Math.PI / 2, Math.PI)
  line(4, -1.35, 4, -2.25)
  arc(4, -1.35, 0.9, -Math.PI / 2, 0)
  line(-3.35, -1.35, -3.35, -2.28)
  arc(-3.35, -1.35, 0.93, -Math.PI / 2, 0)

  // Bedrooms, kitchen, dining and living room.
  for (const z of [-4.8, 0.9]) {
    rect(-5.1, z, 1.82, 2.2, 0.06)
    rect(-5, z + 0.11, 0.76, 0.4, 0.09)
    rect(-4.2, z + 0.11, 0.76, 0.4, 0.09)
    rect(-5.1, z + 0.66, 1.82, 0.17, 0.03)
    for (const x of [-5.72, -3.15]) {
      rect(x, z, 0.48, 0.48)
      arc(x + 0.24, z + 0.24, 0.14)
    }
  }
  rect(-5.8, -1.15, 1.58, 0.69, 0.16)
  rect(-5.8, -0.03, 1.1, 0.62)
  arc(-5.25, 0.27, 0.2)
  rect(-2.2, -4.8, 4, 0.62)
  rect(-2.2, -4.18, 0.62, 2.5)
  rect(-1.16, -4.72, 1, 0.45, 0.04)
  rect(-0.72, -3.12, 2.45, 0.85)
  for (let i = 0; i < 3; i++) arc(-0.3 + i * 0.8, -1.93, 0.19)
  rect(2.1, -4.8, 3.66, 0.62)
  rect(2.15, -3.74, 2.25, 1.84, 0.05)
  rect(2.2, -3.64, 0.48, 0.75, 0.06)
  rect(2.2, -2.8, 0.48, 0.75, 0.06)
  rect(2.85, -3.74, 0.14, 1.84)
  rect(-1, 0.28, 1.94, 0.92, 0.05)
  for (let i = 0; i < 3; i++) {
    for (const z of [-0.18, 1.16]) rect(-0.89 + 0.63 * i, z, 0.45, 0.46, 0.1)
  }
  rect(-1.62, 0.48, 0.47, 0.5, 0.1)
  rect(1.1, 0.48, 0.47, 0.5, 0.1)
  for (let i = 0; i < 7; i++) line(-2.26, 2.1 + i * 0.33, 1.9, 2.1 + i * 0.33)
  rect(2.65, 1.43, 2.6, 2.88)
  rect(2.39, 1.97, 0.89, 2.46, 0.12)
  for (let i = 0; i < 3; i++) rect(2.62, 2.08 + i * 0.74, 0.62, 0.73, 0.09)
  rect(3.28, 3.59, 0.96, 0.84, 0.09)
  arc(4.1, 2.81, 0.46)
  arc(4.54, 3.05, 0.22)
  rect(5.41, 1.76, 0.37, 2.6)
  rect(4.04, 1.23, 0.82, 0.72, 0.18)
  return canvas
}
