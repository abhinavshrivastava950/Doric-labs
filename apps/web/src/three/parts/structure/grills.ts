import { CatmullRomCurve3, Matrix4, TubeGeometry, Vector3 } from 'three'
import { type Kit, pose, signs } from './kit.ts'

// A clear cell, excluding both perimeter members. Never round the bar count down.
export function spaces(span: number, bar: number, gap: number) {
  return Math.ceil((span+bar)/(gap+bar))
}

export function scrolls(k: Kit, width: number, height: number, base: Matrix4) {
  const cols = Math.max(1,Math.round(width/.205)), rows = Math.max(1,Math.round(height/.37))
  const cell = width/cols, pitch = height/rows
  const points = []
  for (let i=0; i<=16; i++) {
    const a = i/16 * 2*Math.PI, r = .46-i*.021
    points.push(new Vector3(Math.sin(a)*r*cell,(.25-Math.cos(a)*r*.54)*pitch,0))
  }
  const curve = new CatmullRomCurve3(points)
  const tube = new TubeGeometry(curve,18,.006,5,false)
  const placements = []
  for (let i=0; i<cols; i++) for (let j=0; j<rows; j++) {
    const centre = base.clone().multiply(pose((i+.5)*cell-width/2,(j+.5)*pitch,0))
    placements.push(centre,centre.clone().multiply(new Matrix4().makeRotationZ(Math.PI)))
  }
  k.repeat('ms',tube,placements)
}

export function infill(k: Kit, pattern: string, w: number, h: number, gap: number, base: Matrix4) {
  const bar = k.style === 'regular' ? .012 : .01
  const nx = spaces(w,bar,gap), ny = spaces(h,bar,gap)
  const dx = (w+bar)/nx, dy = (h+bar)/ny
  if (pattern === 'jali') {
    // Crossed diagonals with both diamond axes bounded by gap.
    const cols = Math.ceil(w/gap), rows = Math.ceil(h/gap)
    const a = w/cols, b = h/rows
    for (let i=0; i<cols; i++) for (let j=0; j<rows; j++) {
      for (const s of signs) for (const t of signs) {
        const local = new Matrix4().makeRotationZ(-s*t*Math.atan2(b,a))
          .setPosition(-w/2+(i+.5+s*.25)*a,(j+.5+t*.25)*b,0)
        k.box('ms',Math.hypot(a,b)/2+.003,bar,.012,0,0,0,base.clone().multiply(local))
      }
    }
    return
  }
  if (pattern !== 'horizontal') {
    for (let i=1; i<nx; i++) k.box('ms',bar,h,.012,i*dx-(w+bar)/2,h/2,0,base)
  }
  if (pattern === 'grid' || pattern === 'horizontal') {
    for (let i=1; i<ny; i++) k.box('ms',w,bar,.012,0,i*dy-bar/2,.003,base)
  }
  if (pattern === 'geometric') {
    for (let i=0; i+2<nx; i+=2) {
      for (let j=0; j<3; j++) {
        k.frame('ms',dx*1.55,h*.26,bar,.014,(i+1.5)*dx-(w+bar)/2,(j+.5)*h/3,.008,base)
      }
    }
  }
  if (pattern === 'scroll') scrolls(k,w,h,base.clone().multiply(pose(0,0,.012)))
}

export function grill(k: Kit, pattern: string, w: number, h: number, gap: number,
  openable: boolean, degrees: number, z = 0) {
  const face = k.style === 'classic' ? .032 : .024
  const pw = openable ? w/2-.002 : w
  for (const s of openable ? signs : [0]) {
    const pivot = s === 1 ? pose(w/2,0,z,degrees*Math.PI/180).multiply(pose(-pw/2,0,0))
      : pose(s*(w-pw)/2,0,z)
    k.frame('ms',pw,h,face,.025,0,h/2,0,pivot)
    infill(k,pattern,pw-2*face,h-2*face,gap,pivot.clone().multiply(pose(0,face,0)))
    if (s === 1) {
      for (const y of [.2,.8]) k.pin(k.hardware,.011,.075,pose(w/2-.011,y*h,z+.014))
      k.box(k.hardware,.075,.032,.022,-pw/2+.04,h*.45,.021,pivot)
    }
  }
}
