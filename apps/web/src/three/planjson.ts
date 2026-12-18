import Ajv2020 from 'ajv/dist/2020.js'
import addFormats from 'ajv-formats'
import schema from '../../../../packages/plan-schema/planjson.schema.json' with { type: 'json' }

export interface Point { x: number; y: number }
export type Polygon = [Point, Point, Point, ...Point[]]

export interface Level {
  id: string
  name?: string
  elevation_m: number
  height_m: number
  slab_thickness_m?: number
}

export interface Wall {
  id: string
  level_id: string
  start: Point
  end: Point
  thickness_m: number
  height_m?: number | null
  kind: 'exterior' | 'interior' | 'partition'
  confidence?: number
}

export interface Opening {
  id: string
  wall_id: string
  type: 'door' | 'window' | 'opening'
  subtype?: 'single' | 'double' | 'sliding' | 'folding' | 'pocket' | 'casement'
    | 'fixed' | 'ventilator' | 'french' | 'arch'
  position_m: number
  width_m: number
  height_m: number
  sill_m?: number
  hinge?: 'start' | 'end'
  swing_side?: 'left' | 'right'
  confidence?: number
}

export interface Room {
  id: string
  level_id: string
  type: 'living' | 'bedroom' | 'kitchen' | 'dining' | 'bathroom' | 'toilet'
    | 'hall' | 'hallway' | 'foyer' | 'study' | 'pooja' | 'staircase' | 'balcony'
    | 'closet' | 'utility' | 'laundry' | 'garage' | 'great_room' | 'other'
  name?: string
  polygon: Polygon
  area_m2?: number
  confidence?: number
}

export interface PlanJSON {
  schema_version: '1.0.0'
  id: string
  name?: string
  units: 'm'
  source: {
    image_width_px?: number
    image_height_px?: number
    pixels_per_meter: number
    scale_method: 'dimension_text' | 'door_width' | 'room_dimensions' | 'user' | 'default'
    scale_confidence: number
  }
  levels: [Level, ...Level[]]
  walls: Wall[]
  openings: Opening[]
  rooms: Room[]
  stairs?: {
    id: string
    level_id: string
    type: 'straight' | 'l_shaped' | 'u_shaped' | 'spiral'
    polygon: Polygon
    up_direction?: Point
  }[]
  annotations?: {
    text: string
    position: Point
    kind?: 'room_name' | 'dimension' | 'other'
  }[]
  meta: {
    created_at: string
    pipeline_version: string
    llm_calls?: number
    warnings?: string[]
  }
}

// Compile the local contract once. Cross-reference and fit checks belong to the producer.
const ajv = addFormats(new Ajv2020(), ['date-time'])
export const isPlanJSON = ajv.compile<PlanJSON>(schema)
