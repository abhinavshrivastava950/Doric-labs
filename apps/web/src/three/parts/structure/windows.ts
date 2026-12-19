import { type Kit, type Parameters, type Slot, pose, signs } from './kit.ts'
import { grill } from './grills.ts'

export function frameSlot(name: string | number | boolean) {
  if (name === 'wood' || name === 'uPVC' || name === 'aluminium') return name
  throw new TypeError('Unknown frame finish')
}

// The two balcony leaves and sliding window sashes use the same interlock.
export function glazing(k: Kit, frame: Slot, w: number, h: number, tracks: number,
  travel: number, balcony = false) {
  const f = frame === 'aluminium' ? .036 : .048, d = tracks === 3 ? .126 : .1
  const face = balcony ? .064 : f, a = w-2*f, b = h-2*f
  k.frame(frame,w,h,f,d,0,h/2,0)
  const count = Math.max(2,tracks)
  const sw = tracks ? (a+(count-1)*face)/count : a/2-.002
  for (let i=0; i<count; i++) {
    const side = i ? 1 : -1, z = (i-(count-1)/2)*.04
    const transform = tracks
      ? pose((a-sw)/2-(count-1-i)*(sw-face)*(1-travel),h/2,z)
      : pose(side*a/2,h/2,-.023,-side*travel*Math.PI/180).multiply(pose(-side*sw/2,0,0))
    k.frame(frame,sw,b,face,.036,0,0,0,transform)
    k.frame('rubber',sw-2*face,b-2*face,.006,.017,0,0,0,transform)
    k.box('glass',sw-2*face-.012,b-2*face-.012,.006,0,0,0,transform)
    if (k.style === 'classic') {
      for (const sign of signs) k.box(frame,sw-2*face,.021,.023,0,sign*b*.19,0,transform)
      k.box(frame,.019,b-2*face,.024,0,0,.002,transform)
    }
    if (tracks) {
      for (const sign of signs) k.box(frame,a,.008,.012,0,h/2+sign*(b/2-.004),z)
    }
    if (!tracks || i === 0 || i === count-1) {
      const x = (tracks ? side : -side)*(sw-face)/2
      const y = balcony ? 1.05-h/2 : 0
      k.box(k.hardware,.022,balcony ? .26 : .11,.018,x,y,tracks ? side*.026 : -.026,transform)
    }
  }
}

export function windowPart(k: Kit, p: Parameters, kind: string) {
  const w = p.number('width'), h = p.number('height')
  const tracks = kind === 'casement' ? 0 : kind === 'sliding2' ? 2 : 3
  glazing(k,frameSlot(p.data.frame),w,h,tracks,p.number(tracks ? 'slide' : 'angle'))
  if (p.data.pattern !== 'none') {
    grill(k,String(p.data.pattern),w,h,p.number('gap'),!!p.data.openable,p.number('grillAngle'),.09)
  }
}
