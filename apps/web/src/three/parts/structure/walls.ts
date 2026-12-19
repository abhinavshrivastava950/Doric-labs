import { type Kit, type Parameters } from './kit.ts'

// Origin on the raw brick centreline at FFL. Ground is at -plinth.
export function wall(k: Kit, p: Parameters, kind: string) {
  const w = p.number('width'), h = p.number('height'), base = p.number('plinth'), dpc = p.number('dpc')
  const exterior = kind === 'external'
  const d = exterior ? .23 : .115, plaster = exterior ? p.number('plaster') : .012
  const front = d/2 + plaster
  k.box('masonry', w,h,d,0,h/2,0)
  k.box('innerPlaster', w,h,.012,0,h/2,-d/2-.006)
  k.box(exterior ? 'outerPlaster' : 'innerPlaster', w,h,plaster,0,h/2,(d+plaster)/2)
  const finished = d+.012+plaster
  k.box('plinth', w,base-dpc,finished,0,-(base+dpc)/2,(plaster-.012)/2)
  k.box('dpc', w,dpc,finished+.004,0,-dpc/2,(plaster-.012)/2)
  if (k.style === 'classic') {
    const cols = Math.ceil(w/.62)
    for (let i=0; i<cols; i++) for (let row=0; row<2; row++) {
      k.box('stone', w/cols-.008,(base-dpc)/2-.008,.024,
        -w/2+(i+.5)*w/cols,-dpc-(row+.5)*(base-dpc)/2,front+.012)
    }
    k.box('coping', w,.085,.035,0,h-.08,front+.0175)
    k.box('texturePaint', w,.032,.02,0,h-.15,front+.01)
  } else if (k.style === 'modern') {
    const strip = Math.min(w*.44,1.8)
    for (let i=0; i<4; i++) {
      k.box('texturePaint',strip-.008,h/4-.009,.014,w*.33-strip/2,(i+.5)*h/4,front+.007)
    }
  }
  k.group.userData.finishedThickness = finished
}
