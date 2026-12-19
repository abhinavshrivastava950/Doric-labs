import { type Kit, type Parameters, type Slot, pose, signs } from './kit.ts'
import { infill } from './grills.ts'
import { frameSlot, glazing } from './windows.ts'

export function door(k: Kit, p: Parameters, kind: string, wallDepth?: number) {
  const w = p.number('width'), h = p.number('height')
  if (kind === 'balcony') {
    glazing(k,frameSlot(p.data.frame),w,h,2,p.number('slide'),true)
    return
  }
  const safety = kind === 'safety', main = kind.startsWith('main.')
  const frame: Slot = safety ? 'ms' : kind !== 'bathroom' ? 'wood' : p.data.frame === 'RCC' ? 'concrete' : 'WPC'
  const leaf: Slot = kind !== 'bathroom' ? 'wood' : p.data.shutter === 'PVC' ? 'PVC' : 'WPC'
  const depth = wallDepth ?? (main || safety ? .1 : .075), jamb = .062, packing = p.number('packing')
  const outer = w+2*jamb, d = safety ? .035 : p.number('thickness')
  const side = p.data.swing_side === 'left' ? -1 : 1, hinge = p.data.hinge === 'end' ? 1 : -1
  // Schedule widths between jambs. The 62 mm head sits under the lintel.
  const high = h-jamb, bottom = .008, leafH = high-bottom-.003
  k.group.userData.door = {
    opening: [outer+2*packing,h], frame: [depth,jamb], shutter: [w-.006,leafH,d], handleY: 1.05,
  }
  k.box(frame,outer,jamb,depth,0,h-jamb/2,0)
  for (const s of signs) {
    k.box(frame,jamb,high,depth,s*(w+jamb)/2,high/2,0)
    k.box('plinth',packing,h,Math.max(depth/2,depth-.01),s*(outer+packing)/2,h/2,0)
    k.box(frame,.012,high,.018,s*(w-.012)/2,high/2,side*(depth/2-d-.012))
    // The dark reveal separates the shutter from a matching wood frame at distance.
    k.box('rubber',.006,high,.003,s*(w+.006)/2,high/2,side*(depth+.003)/2)
    if (main && k.style !== 'regular') {
      k.box('panel',.034,high,.01,s*(w+.047)/2,high/2,side*(depth+.01)/2)
    }
    if (k.style === 'classic') {
      for (const face of signs) {
        k.box(frame,.028,high,.014,s*(w+jamb)/2,high/2,face*(depth+.014)/2)
        k.box('trim',.009,high,.016,s*(w+.012)/2,high/2,face*(depth+.016)/2)
      }
      k.box(frame,outer,.03,.014,0,h-.03,s*(depth+.014)/2)
    }
  }
  k.box('rubber',w,.007,.003,0,high+.0035,side*(depth+.003)/2)
  // Pivot at the outer arris so the open shutter clears the stop.
  const pivot = pose(hinge*w/2,0,side*depth/2,hinge*side*p.number('angle')*Math.PI/180)
    .multiply(pose(-hinge*w/2,0,-side*d/2))
  for (const y of [.19,1.05,high-.19]) k.pin(k.hardware,.009,.102,pose(hinge*w/2,y,side*depth/2))
  const cy = bottom+leafH/2
  if (safety) {
    k.frame('ms',w-.006,leafH,.05,d,0,cy,0,pivot)
    k.box('ms',w-.106,.13,d,0,1.05,0,pivot)
    infill(k,k.style === 'modern' ? 'horizontal' : k.style === 'classic' ? 'scroll' : 'grid',
      w-.106,leafH-.1,p.number('gap'),pivot.clone().multiply(pose(0,bottom+.05,0)))
  } else {
    k.box(leaf,w-.006,leafH,d,0,cy,0,pivot)
    for (const s of signs) {
      // A narrow paired leaf may only have room for plain joinery.
      if (w < .45) continue
      const z = s*d/2
      if (kind === 'main.panelled' || (kind === 'bathroom' && k.style === 'classic')) {
        const cols = k.style === 'classic' && w > .50 ? 2 : 1
        const rows = k.style === 'modern' ? 4 : 3
        const pw = (w-.21)/cols, ph = (leafH-.18)/rows
        for (let i=0; i<cols; i++) for (let j=0; j<rows; j++) {
          const x = (i-(cols-1)/2)*pw, y = cy+(j-(rows-1)/2)*ph
          const fill = main ? 'panel' : leaf
          k.box(fill,pw-.045,ph-.05,.012,x,y,z+s*.006,pivot)
          k.frame(main ? 'trim' : 'uPVC',pw-.05,ph-.055,.014,.014,x,y,z+s*.011,pivot)
          if (k.style === 'classic') {
            k.box(leaf,pw-.105,ph-.11,.014,x,y,z+s*.018,pivot)
            k.frame(fill,pw-.125,ph-.13,.009,.009,x,y,z+s*.025,pivot)
          }
        }
      } else if (k.style === 'modern') {
        for (let i=0; i<7; i++) k.box(main ? 'panel' : 'aluminium',.007,leafH,.004,
          hinge*(w/2-.055-.026*i),cy,z+s*.002,pivot)
      } else if (k.style === 'classic') {
        k.frame(main ? 'trim' : 'panel',w-.17,leafH-.18,.012,.006,0,cy,z+s*.003,pivot)
      } else if (kind === 'bathroom') {
        for (let i=0; i<6; i++) k.box('uPVC',.009,leafH-.14,.004,(i-2.5)*.083,cy,z+s*.002,pivot)
      }
    }
  }
  for (const s of signs) {
    const x = -hinge*(w/2-.079), z = s*d/2
    const pull = main && k.style !== 'regular'
    k.box(k.hardware,.043,pull ? .44 : .16,.009,x,1.05,z+s*.005,pivot)
    for (const dy of pull ? [-.16,.16] : [0]) {
      k.box(k.hardware,.019,.019,.046,x,1.05+dy,z+s*.032,pivot)
    }
    if (pull) k.pin(k.hardware,.013,.42,pivot.clone().multiply(pose(x,1.05,z+s*.056)))
    else k.box(k.hardware,.123,.021,.021,x+hinge*.05,1.05,z+s*.056,pivot)
    k.box('rubber',.009,.017,.008,x,pull ? .79 : 1,z+s*.012,pivot)
  }
}
