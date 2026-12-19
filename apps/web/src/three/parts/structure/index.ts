import catalog from '../catalog-structure.json' with { type: 'json' }
import { Kit, Parameters, neutralMaterials, type Materials, type Style, type Values } from './kit.ts'
import { wall } from './walls.ts'
import { rcc } from './rcc.ts'
import { door } from './doors.ts'
import { windowPart } from './windows.ts'
import { grill } from './grills.ts'
import { ventilator } from './ventilators.ts'
import { stair } from './stairs.ts'
import { railing } from './railings.ts'
import { site } from './site.ts'

export { neutralMaterials, type Materials, type Slot, type Style } from './kit.ts'

type Rule = { default: Values[string], min?: number, max?: number, enum?: Values[string][], source: string }
const rules: Record<string, Rule> = catalog.parameters
const defaults = { modern:neutralMaterials('modern'), classic:neutralMaterials('classic'), regular:neutralMaterials('regular') }

function resolve(params: Record<string, Rule>, input: Values) {
  for (const name of Object.keys(input)) {
    if (!Object.hasOwn(params,name)) throw new RangeError('Unknown parameter ' + name)
  }
  const values: Values = {}
  for (const [name,rule] of Object.entries(params)) {
    const value = Object.hasOwn(input,name) ? input[name] : rule.default
    const valid = rule.enum ? rule.enum.includes(value)
      : typeof value === 'number' && Number.isFinite(value) && value >= rule.min! && value <= rule.max!
    if (!valid) throw new RangeError(name + ' outside ' + rule.source)
    values[name] = value
  }
  return new Parameters(values)
}

/** Pick a catalog entry, then call its generate(params, materials) in local metres.
 * Defaults are shared. Dispose instance buffers and geometry with the scene.
 * The caller places the root using the documented origin and any elevation hint.
 */
export const structureParts = catalog.parts.map(entry => {
  const { id, family } = entry
  const style = entry.style as Style
  const kind = id.split('.').slice(1,-1).join('.')
  const params = Object.fromEntries(Object.entries(entry.params).map(([key,ref]) => [key,rules[ref]]))
  function generate(input: Values = {}, overrides: Materials = {}) {
    const materials = { ...defaults[style], ...overrides }
    const p = resolve(params,input)
    const k = new Kit(id,style,materials)
    k.group.userData.params = p.data
    if (['window','ventilator','grill'].includes(family)) k.group.userData.elevation = 2.1-p.number('height')
    switch (family) {
      case 'wall': wall(k,p,kind); break
      case 'rcc': rcc(k,p,kind,materials); break
      case 'door': door(k,p,kind); break
      case 'window': windowPart(k,p,kind); break
      case 'grill': grill(k,kind,p.number('width'),p.number('height'),p.number('gap'),
        !!p.data.openable,p.number('grillAngle')); break
      case 'ventilator': ventilator(k,p,kind); break
      case 'stair': stair(k,p,kind); break
      case 'railing': railing(k,p,kind); break
      case 'site': site(k,p,kind); break
      default: throw new RangeError(family)
    }
    return k.finish()
  }
  return { ...entry, style, kind, params, generate }
})

export function structurePart(id: string) {
  const part = structureParts.find(part => part.id === id)
  if (!part) throw new RangeError('Unknown structure part ' + id)
  return part
}
