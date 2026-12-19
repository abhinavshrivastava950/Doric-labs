import { type Kit, type Parameters, pose, signs } from './kit.ts'
import { infill, scrolls, spaces } from './grills.ts'

// Street faces +Z. Swing leaves open inward, sliding runback is toward +X.
export function site(k: Kit, p: Parameters, kind: string) {
  const w = p.number('width'), h = p.number('height')
  const classic = k.style === 'classic', modern = k.style === 'modern'
  if (kind === 'pillar') {
    k.box('outerPlaster',w-.09,h-.1,w-.09,0,(h-.1)/2,0)
    k.box('stone',w-.05,.23,w-.05,0,.115,0)
    k.box('coping',w,.065,w,0,h-.0675,0)
    k.box('stone',w-.055,.035,w-.055,0,h-.0175,0)
    if (classic) {
      k.box('coping',w-.04,.05,w-.04,0,h-.15,0)
      k.frame('coping',w-.14,h-.51,.026,.024,0,h/2+.035,(w-.09)/2+.012)
    }
    if (modern) k.box('texturePaint',w*.25,h-.33,.016,0,(h+.13)/2,(w-.09)/2+.008)
    return
  }
  if (kind === 'compound') {
    const top = p.number('grille')
    k.box('plinth',w,.18,.25,0,.09,0)
    k.box('outerPlaster',w,h-.24,.23,0,h/2+.06,0)
    k.box('coping',w,.06,.29,0,h-.03,0)
    if (modern) {
      const count = Math.ceil(w/1.1)
      for (let i=0; i<count; i++) {
        k.box('texturePaint',w/count-.016,h-.33,.018,(i+.5)*w/count-w/2,h/2+.06,.124)
      }
    }
    if (classic) k.frame('coping',w-.14,h-.34,.035,.024,0,h/2+.06,.127)
    if (top > 0) {
      const face = Math.min(.036,top/4)
      k.frame('ms',w,top,face,.038,0,h+top/2,0)
      const a = w-2*face, b = top-2*face
      const n = spaces(a,.015,p.number('gap'))
      for (let i=1; i<n; i++) k.box('ms',.015,b,.02,(i/n-.5)*(a+.015),h+top/2,0)
      if (classic && b > .15) scrolls(k,a,b,pose(0,h+face,.016))
    }
    return
  }
  const sliding = kind === 'sliding', pair = kind === 'swing'
  const leaf = (pair ? w/2 : w)-.014, high = h-.06
  for (const s of pair ? signs : [-1]) {
    const pivot = sliding ? pose(p.number('slide')*w,.06,0)
      : pose(s*w/2,.06,-.034,-s*p.number('angle')*Math.PI/180)
        .multiply(pose(-s*(leaf/2+.007),0,.034))
    k.frame('ms',leaf,high,.065,.068,0,high/2,0,pivot)
    const a = leaf-.13, b = high-.13
    if (modern) {
      const rows = Math.ceil(b/.126)
      for (let i=0; i<rows; i++) {
        k.box('ms',a,b/rows-.014,.034,0,.065+(i+.5)*b/rows,0,pivot)
      }
      const count = Math.max(2,Math.round(a*.28/.086))
      for (let i=0; i<count; i++) {
        k.box('wood',.076,b,.033,s*(a/2-.075-i*.086),high/2,.029,pivot)
      }
    } else if (classic) {
      const base = b*.37
      k.box('panel',a,base,.036,0,.065+base/2,0,pivot)
      k.frame('trim',a-.076,base-.08,.023,.017,0,.065+base/2,.023,pivot)
      k.box('ms',a,.05,.055,0,.065+base,0,pivot)
      infill(k,'scroll',a,b-base,.095,pivot.clone().multiply(pose(0,.065+base,0)))
      k.box('brass',a,.022,.032,0,high-.155,.014,pivot)
    } else {
      const n = spaces(a,.024,.09)
      for (let i=1; i<n; i++) k.box('ms',.024,b,.025,(i/n-.5)*(a+.024),high/2,0,pivot)
      for (const t of signs) k.box('ms',a,.066,.048,0,high/2+t*b*.31,0,pivot)
      k.box('ms',a,.23,.048,0,.18,0,pivot)
    }
    const x = -s*(leaf/2-.055)
    for (const t of signs) {
      k.box(k.hardware,.021,.021,.059,x,.99+t*.116,.056,pivot)
      if (sliding) {
        k.pin('rubber',.054,.044,pivot.clone().multiply(pose(t*leaf*.39,-.006,0)).multiply(
          pose(0,0,0).makeRotationX(Math.PI/2)))
      } else k.pin('ms',.022,.16,pose(s*w/2,h/2+t*h*.32,-.034))
    }
    k.pin(k.hardware,.014,.288,pivot.clone().multiply(pose(x,.99,.083)))
  }
  if (sliding) k.box('stainless',2*w,.012,.028,w/2,.006,0)
}
