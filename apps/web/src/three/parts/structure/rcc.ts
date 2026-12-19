import { Kit, Parameters, pose, signs, type Materials } from './kit.ts'
import { door } from './doors.ts'

export function rcc(k: Kit, p: Parameters, kind: string, materials: Materials) {
  if (kind === 'column') {
    const [w,d] = String(p.data.section).split('x').map(n => Number(n)/1000)
    const h = p.number('height')
    k.group.userData.wallOffsetZ = (p.data.flush === 'outer' ? -1 : 1)*(d-.23)/2
    k.box('concrete',w,h,d,0,h/2,0)
    if (k.style === 'classic') {
      for (const s of signs) {
        k.box('coping',w,.105,.014,0,h-.0525,s*(d+.014)/2)
        k.box('stone',w,.145,.014,0,.0725,s*(d+.014)/2)
        for (let i=-2; i<=2; i++) k.box('outerPlaster',w*.106,h-.32,.009,i*w*.17,h/2,s*(d+.009)/2)
      }
    }
    return
  }
  const w = p.number('width')
  if (kind === 'beam' || kind === 'plinth') {
    const depth = p.number('depth')
    const slab = kind === 'beam' ? p.number('slab') : 0
    k.group.userData.drop = depth-slab
    k.box('concrete',w,depth-slab,.23,0,-(depth+slab)/2,0)
    if (slab) k.box('coping',w,slab,.23,0,-slab/2,0)
    if (k.style !== 'regular') for (const s of signs) {
      k.box(k.style === 'classic' ? 'coping' : 'stone',w,k.style === 'classic' ? .064 : .017,
        .007,0,-depth+.046,s*.1185)
    }
  } else if (kind === 'lintel') {
    const h = p.number('depth'), d = p.number('thickness')
    k.box('concrete',w,h,d,0,h/2,0)
    k.group.userData.elevation = 2.1
    if (k.style !== 'regular') k.box('coping',w,k.style === 'classic' ? .056 : .016,.019,0,h-.04,d/2+.0095)
  } else if (kind === 'chajja') {
    // X in the section points outside. True recessed drip, 1:20 fall to the nose.
    const a = p.number('projection'), t = p.number('thickness')
    const lift = k.style === 'classic' ? .22 : 0
    k.profile('concrete',[[0,0],[a-.047,0],[a-.047,.014],[a-.03,.014],
      [a-.03,0],[a,0],[a,t*.4],[a-.004,t*.4],[a-.004,t*.65],[a,t*.65],
      [a,t],[0,t+a/20]],w,pose(0,lift,0,-Math.PI/2))
    k.group.userData.elevation = 2.2
    if (k.style === 'classic') {
      for (const s of signs) {
        k.profile('coping',[[0,0],[0,-.22],[.07,-.22],[a*.53,-.07],[a*.65,0]],.09,
          pose(s*(w/2-.1),.22,0,-Math.PI/2))
      }
    }
    if (k.style !== 'regular') {
      k.box('stone',w,t*.25,.003,0,lift+t*.525,a-.0025)
    }
  } else if (kind === 'parapet') {
    const h = p.number('height'), d = p.number('thickness')
    k.box('outerPlaster',w,h-.065,d,0,(h-.065)/2,0)
    k.box('coping',w,.065,d+.06,0,h-.0325,0)
    if (k.style === 'classic') {
      const count = Math.ceil(w/1.25)
      for (let i=0; i<count; i++) k.frame('coping',w/count-.09,h-.27,.038,.025,
        (i+.5)*w/count-w/2,h/2-.02,d/2+.0125)
    }
    if (k.style === 'modern') k.box('stone',w,.06,.012,0,h-.14,d/2+.006)
  } else if (kind === 'mumty') {
    const h = p.number('height'), d = p.number('depth'), clear = h-.15
    const entry = new Kit('Terrace exit',k.style,materials)
    door(entry,new Parameters({ width:.9,height:2.1,packing:.01,thickness:.035,
      hinge:'start',swing_side:'right',angle:0 }),'internal.flush')
    const exit = entry.finish()
    const opening = exit.userData.door.opening[0] as number
    const x = (w-opening)*.19
    exit.position.set(x,0,d/2-.0375)
    k.group.add(exit)
    k.box('outerPlaster',w,clear,.14,0,clear/2,-d/2+.07)
    for (const s of signs) {
      k.box('outerPlaster',.14,clear,d-.28,s*(w/2-.07),clear/2,0)
      const side = (w-opening)/2-s*x
      k.box('outerPlaster',side,clear,.14,s*(w-side)/2,clear/2,d/2-.07)
    }
    k.box('outerPlaster',opening,clear-2.1,.14,x,(clear+2.1)/2,d/2-.07)
    k.box('coping',w+.24,.15,d+.24,0,h-.075,0)
    if (k.style !== 'regular') {
      k.box('stone',w+.09,.05,d+.09,0,clear-.025,0)
      k.box('texturePaint',w*.12,clear-.05,.016,-w*.36,(clear-.05)/2,d/2+.008)
    }
  } else throw new RangeError(kind)
}
