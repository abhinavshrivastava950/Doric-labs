import { LatheGeometry, Matrix4, Vector2 } from 'three'
import { type Kit, type Parameters, pose, type Slot } from './kit.ts'
import { spaces } from './grills.ts'

/** A guard run from local x=0. Rise is measured between first and last nosings. */
export function guard(k: Kit, type: string, length: number, height: number, gap: number,
  base: Matrix4, rise = 0, step = 0) {
  const stone = type === 'concrete', glass = type === 'glass', wood = type === 'wood'
  const material: Slot = stone ? 'coping' : glass ? 'stainless' : wood ? 'wood' : 'ms'
  const cap = stone ? .085 : wood || (glass && k.style === 'classic') ? .055 : .042
  const depth = stone ? .18 : wood ? .064 : .05
  const slope = Math.atan2(rise,length), along = Math.hypot(length,rise)
  const slopeAt = (y: number) => base.clone().multiply(
    new Matrix4().makeRotationZ(slope).setPosition(length/2,y+rise/2,0))
  k.box(glass && k.style === 'classic' ? 'wood' : material,along,cap,depth,0,0,0,slopeAt(height-cap/2))
  if (stone) {
    k.box('stone',length,.095,.16,length/2,.0475,0,base)
    k.box('stone',length,.03,.15,length/2,height-cap-.015,0,base)
  }
  if (glass) {
    const panelWidth = k.style === 'modern' ? 1.12 : k.style === 'classic' ? .8 : .68
    const count = Math.ceil(length/panelWidth)
    for (let i=0; i<count; i++) {
      const x1 = length*i/count+.022, x2 = length*(i+1)/count-.022
      const bottom = .065-step, top = height-cap
      const a = rise*x1/length, b = rise*x2/length
      k.profile('glass',[[x1,a+bottom],[x2,b+bottom],[x2,b+top],[x1,a+top]],.012,base)
    }
    for (let i=0; i<=count; i++) {
      const x = .032+(length-.064)*i/count
      k.box(material,.036,height-cap+step,.036,x,rise*x/length+(height-cap-step)/2,0,base)
      k.box(material,.064,.042,.068,x,rise*x/length+.021-step,0,base)
      if (k.style === 'classic') {
        for (const y of [.11,height-.15]) {
          k.box('brass',.048,.034,.048,x,rise*x/length+y,0,base)
        }
      }
    }
    if (k.style === 'regular') k.box(material,along,.035,.031,0,0,0,slopeAt(.076-step))
    return
  }
  const bar = stone ? .04 : wood ? .024 : .016
  const n = spaces(length,bar,gap)
  const placements = []
  const bottom = stone ? .095 : -step, top = height-cap-(stone ? .03 : 0)
  const h = top-bottom
  for (let i=0; i<n; i++) {
    const x = length*(i+.5)/n, y = rise*x/length+bottom
    if (stone || wood) placements.push(base.clone().multiply(pose(x,y,0)))
    else k.box('ms',bar,h,.02,x,y+h/2,0,base)
  }
  if (stone || wood) {
    const radius = stone ? Math.min(.062,length/n*.44) : .022
    const profile = [[0,0],[1,0],[1,.07],[.72,.1],[.6,.17],[.98,.29],[1,.34],[.89,.39],
      [.49,.5],[.39,.73],[.56,.81],[.78,.84],[.78,.89],[1,.93],[1,1],[0,1]]
    const shape = stone && k.style === 'modern'
      ? [[0,0],[.85,0],[.85,.08],[.46,.46],[.46,.54],[.85,.92],[.85,1],[0,1]]
      : stone && k.style === 'regular'
        ? [[0,0],[.73,0],[.73,.09],[.48,.15],[.48,.85],[.73,.91],[.73,1],[0,1]]
        : profile
    k.repeat(material,new LatheGeometry(shape.map(([r,y]) => new Vector2(
      r ? Math.max(bar/2,r*radius) : 0,y*h)),10),placements)
  } else if (k.style !== 'regular') {
    k.box('ms',along,.02,.028,0,0,0,slopeAt(height-.16))
    if (k.style === 'classic') {
      for (let i=0; i<n; i++) {
        const x = length*(i+.5)/n
        k.box('brass',.049,.049,.027,0,0,0,base.clone().multiply(
          new Matrix4().makeRotationZ(Math.PI/4).setPosition(x,rise*x/length+height-.25,0)))
      }
    }
  }
}

export function railing(k: Kit, p: Parameters, kind: string) {
  const w = p.number('width')
  guard(k,kind,w,p.number('height'),kind === 'glass' ? .1 : p.number('gap'),pose(-w/2,0,0))
}
