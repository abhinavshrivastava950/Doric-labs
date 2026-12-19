import { type Kit, type Parameters, type Point, pose, signs } from './kit.ts'
import { guard } from './railings.ts'

// First riser centred at (0,0,0), up +X. Width is clear between handrails.
export function stair(k: Kit, p: Parameters, kind: string) {
  const height = p.number('height'), tread = p.number('tread'), width = p.number('width')
  const rail = String(p.data.rail), hand = p.number('handrail'), gap = p.number('gap')
  const total = Math.ceil(height/p.number('riser')-1e-10)
  const first = Math.ceil(total/2), last = total-first, r = height/total
  const run = (first-1)*tread, run2 = (last-1)*tread, mid = first*r
  const waist = .15, finish = .022, well = .15, span = width+.15, edge = width/2+.035
  const dog = kind === 'dogleg', turn = kind === 'l_shaped'
  const landingWidth = dog ? span*2+well : span
  const topX = dog ? run : turn ? run+span/2 : run+span
  const topZ = dog ? span+well : turn ? span/2 : 0
  const yaw = dog ? Math.PI : turn ? -Math.PI/2 : 0

  function flight(count: number, x: number, y: number, z: number, rotation: number) {
    const transform = pose(x,y,z,rotation)
    const length = (count-1)*tread
    // Underside parallel to the pitch, 150 mm measured perpendicular to it.
    const vertical = waist*Math.hypot(tread,r)/tread
    const section: Point[] = [[0,-vertical],[length,(count-1)*r-vertical]]
    for (let i=count-2; i>=0; i--) {
      const yTop = (i+1)*r-finish
      section.push([(i+1)*tread,yTop],[i*tread,yTop])
      k.box('stone',tread+.016,finish,span,i*tread+tread/2-.008,yTop+finish/2,0,transform)
      k.box('rubber',.009,.002,span-.025,i*tread+.023,yTop+finish,0,transform)
    }
    k.profile('concrete',section,span,transform)
    // Final riser closes the joint to the landing or upper floor.
    const endHeight = r+vertical-finish
    k.box('concrete',.06,endHeight,span,length+.03,count*r-finish-endHeight/2,0,transform)
    if (y > 0) k.box('stone',.076,finish,span,length+.022,count*r-finish/2,0,transform)
    for (const side of signs) {
      guard(k,rail,length,hand,gap,transform.clone().multiply(pose(0,r,side*edge)),length*r/tread,r)
    }
  }
  flight(first,0,0,0,0)
  flight(last,topX,mid,topZ,yaw)
  const centreZ = (landingWidth-span)/2
  k.box('concrete',span,waist,landingWidth,run+span/2,mid-finish-waist/2,centreZ)
  k.box('stone',span,finish,landingWidth,run+span/2,mid-finish/2,centreZ)

  const rearX = run+span
  const landingRail = (x: number,z: number,length: number,rotation = 0) =>
    guard(k,rail,length,hand,gap,pose(x,mid,z,rotation))
  landingRail(run,-edge,span)
  if (dog) {
    landingRail(run,topZ+edge,span)
    landingRail(rearX,-edge,topZ+2*edge,-Math.PI/2)
    landingRail(run,edge,topZ-2*edge,-Math.PI/2)
  } else if (turn) {
    landingRail(rearX,-edge,span/2+edge,-Math.PI/2)
  } else landingRail(run,edge,span)
  // Short newels connect the landing rail to the next flight's raised centreline.
  for (const s of signs) {
    k.box(rail === 'wood' ? 'wood' : rail === 'glass' ? 'stainless' : 'ms',.05,hand+r,.05,
      0,(hand+r)/2,s*edge,pose(topX,mid,topZ,yaw))
  }
  k.group.userData.stair = {
    riser:r, flights:[first,last], tread, width, waist, landing:span,
    footprint:[rearX+(dog || turn ? 0 : run2),landingWidth+(turn ? run2 : 0)],
    exit:[topX+Math.cos(yaw)*run2,height,topZ-Math.sin(yaw)*run2],
  }
}
