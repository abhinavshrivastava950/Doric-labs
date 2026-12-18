import { lazy, Suspense, useMemo, useState } from 'react'
import type { AnalysisResult } from '@/types'
import { isPlanJSON } from './three/planjson.ts'

const HouseViewer = lazy(() => import('./three/viewer/HouseViewer.tsx'))
import './results.css'
import {
  ThreeViewer,
  ThreeViewerPlaceholder,
  StructuralPanel,
  MaterialsPanel,
  CostPanel,
  ReportPanel,
  WallsPanel,
} from '@/components'
import { DimensionsPanel } from '@/components/panels/DimensionsPanel'
import {
  Layers,
  AlertTriangle,
  Package,
  Calculator,
  FileText,
  Ruler,
  Compass,
  Hammer,
} from 'lucide-react'

type TabId =
  'walls' | 'structural' | 'materials' | 'cost' | 'report' | 'dimensions' | 'vastu' | 'foundation'

const TABS: { id: TabId; label: string; icon: React.ReactNode }[] = [
  { id: 'walls', label: 'Walls', icon: <Layers className="w-4 h-4" /> },
  { id: 'structural', label: 'Structure', icon: <AlertTriangle className="w-4 h-4" /> },
  { id: 'materials', label: 'Materials', icon: <Package className="w-4 h-4" /> },
  { id: 'cost', label: 'Cost', icon: <Calculator className="w-4 h-4" /> },
  { id: 'vastu', label: 'Vastu', icon: <Compass className="w-4 h-4" /> },
  { id: 'foundation', label: 'Foundation', icon: <Hammer className="w-4 h-4" /> },
  { id: 'report', label: 'Report', icon: <FileText className="w-4 h-4" /> },
  { id: 'dimensions', label: 'Dims', icon: <Ruler className="w-4 h-4" /> },
]

interface Vastu {
  overall_score: number
  summary: string
  results: {
    compliant: boolean
    room_label: string
    status: string
    description: string
    actual_direction: string
    ideal_direction: string
    recommendation: string
  }[]
}
interface Foundation {
  soil_type: string
  total_footings: number
  safe_count: number
  total_concrete_cum: number
  total_steel_kg: number
  net_sbc_kpa: number
  foundation_depth_m: number
  concrete_grade: string
  steel_grade: string
  footings: {
    footing_id: string
    safe: boolean
    status: string
    size: string
    depth_m: number
    axial_load_kn: number
    gross_pressure_kpa: number
    rebar: string
  }[]
}
interface Area {
  sqm: number
  sqft: number
}
interface Plinth {
  built_up_area: Area
  carpet_area: Area
  super_built_up_sqm: number
  super_built_up_sqft: number
  wall_area_sqm: number
  far: number
  far_status: string
  ground_coverage_percent: number
}

// Optional report fields returned by the original analysis service.
interface ReportExtras {
  geometry_result?: { room_polygons?: unknown[] }
  scene_graph?: { beams?: unknown[]; columns?: unknown[] }
  parse_result?: { rooms?: { label: string; area_m2: number; room_type: string }[] }
  report?: { full_report?: string; executive_summary?: string }
  cost_result?: {
    cost_per_sqm?: number
    budget_total?: number
    premium_total?: number
    category_totals?: { category: string; total_cost: number; percentage: number }[]
  }
  vastu_result?: Vastu
  foundation_result?: Foundation
  plinth_result?: Plinth
  plan?: unknown
}

export default function Results({ data }: { data: AnalysisResult }) {
  const result = data as ReportExtras & AnalysisResult
  // PlanJSON from the API, checked against the shared schema before it reaches the 3D builder.
  const plan = useMemo(() => (isPlanJSON(result.plan) ? result.plan : null), [result.plan])
  const [selectedWallId, setSelectedWallId] = useState<string>()
  const [activeTab, setActiveTab] = useState<TabId>('walls')
  return (
    <div className="analysis-results">
      {/* Left — 3D Viewer + Stats */}
      <div>
        <div
          style={{
            borderRadius: '16px',
            overflow: 'hidden',
            border: '1px solid rgba(255,255,255,0.07)',
            height: '500px',
            position: 'relative',
          }}
        >
          {plan ? (
            <Suspense fallback={<ThreeViewerPlaceholder className="w-full h-full" />}>
              <HouseViewer plan={plan} />
            </Suspense>
          ) : (
            <>
              {result.scene_graph ? (
                <ThreeViewer
                  sceneGraph={result.scene_graph}
                  selectedWallId={selectedWallId}
                  onWallSelect={setSelectedWallId}
                  className="w-full h-full"
                />
              ) : (
                <ThreeViewerPlaceholder className="w-full h-full" />
              )}
              <div
                style={{
                  position: 'absolute',
                  top: '12px',
                  left: '12px',
                  background: 'rgba(5,13,26,0.8)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid rgba(255,255,255,0.1)',
                  borderRadius: '8px',
                  padding: '4px 10px',
                  fontSize: '0.7rem',
                  color: 'var(--color-muted-foreground)',
                }}
              >
                3D View — Click wall/beam/column to inspect
              </div>
            </>
          )}
        </div>

        {/* Quick Stats */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit,minmax(96px,1fr))',
            gap: '8px',
            marginTop: '12px',
          }}
        >
          <StatCard
            label="Walls"
            value={result.geometry_result?.classified_walls?.length ?? 0}
            color="#3b82f6"
          />
          <StatCard
            label="Rooms"
            value={
              result.geometry_result?.rooms?.length ?? result.geometry_result?.room_polygons?.length ?? 0
            }
            color="#22d3ee"
          />
          <StatCard
            label="Integrity"
            value={`${((result.structural_result?.overall_structural_score ?? result.structural_result?.overall_integrity_score ?? 0) * 100).toFixed(0)}%`}
            color="#a78bfa"
          />
          <StatCard label="Beams" value={result.scene_graph?.beams?.length ?? 0} color="#3b82f6" />
          <StatCard
            label="Vastu"
            value={`${result.vastu_result?.overall_score ?? '—'}%`}
            color="#22c55e"
          />
          <StatCard
            label="Est. Cost"
            value={`₹${((result.cost_result?.grand_total ?? 0) / 100000).toFixed(1)}L`}
            color="#f59e0b"
          />
        </div>
        {/* Download Report */}
        <button
          onClick={() => {
            const r = result
            const lines = [
              '═══════════════════════════════════════════════════',
              '  DORIC LABS — Plan Analysis Report',
              '  Generated: ' + new Date().toLocaleString(),
              '═══════════════════════════════════════════════════',
              '',
              '▸ ROOMS DETECTED: ' + (r.parse_result?.rooms?.length ?? 0),
              ...(r.parse_result?.rooms ?? []).map(
                (rm) => `  • ${rm.label} — ${rm.area_m2?.toFixed(1)} m² (${rm.room_type})`,
              ),
              '',
              '▸ STRUCTURAL ANALYSIS',
              `  Walls: ${r.geometry_result?.classified_walls?.length ?? 0}`,
              `  Beams: ${r.scene_graph?.beams?.length ?? 0}`,
              `  Columns: ${r.scene_graph?.columns?.length ?? 0}`,
              `  Integrity Score: ${((r.structural_result?.overall_structural_score ?? 0) * 100).toFixed(0)}%`,
              '',
              '▸ VASTU COMPLIANCE: ' + (r.vastu_result?.overall_score ?? 'N/A') + '%',
              ...(r.vastu_result?.results ?? []).map(
                (v) =>
                  `  ${v.status} ${v.room_label} — ${v.actual_direction} (Ideal: ${v.ideal_direction})`,
              ),
              '',
              '▸ FOUNDATION DESIGN (IS 1904)',
              `  Soil: ${r.foundation_result?.soil_type ?? 'N/A'}`,
              `  Footings: ${r.foundation_result?.total_footings ?? 0} (${r.foundation_result?.safe_count ?? 0} safe)`,
              `  Concrete: ${r.foundation_result?.total_concrete_cum ?? 0} m³`,
              `  Steel: ${r.foundation_result?.total_steel_kg ?? 0} kg`,
              '',
              '▸ PLINTH AREA',
              `  Built-up: ${r.plinth_result?.built_up_area?.sqm?.toFixed(1) ?? 'N/A'} m² (${r.plinth_result?.built_up_area?.sqft?.toFixed(0) ?? 'N/A'} sqft)`,
              `  Carpet: ${r.plinth_result?.carpet_area?.sqm?.toFixed(1) ?? 'N/A'} m²`,
              `  FAR: ${r.plinth_result?.far?.toFixed(2) ?? 'N/A'}`,
              '',
              '▸ COST ESTIMATION',
              `  Grand Total: ₹${(r.cost_result?.grand_total ?? 0).toLocaleString()}`,
              `  Per sqm: ₹${(r.cost_result?.cost_per_sqm ?? 0).toLocaleString()}`,
              `  Budget: ₹${(r.cost_result?.budget_total ?? 0).toLocaleString()}`,
              `  Premium: ₹${(r.cost_result?.premium_total ?? 0).toLocaleString()}`,
              '',
              ...(r.cost_result?.category_totals ?? []).map(
                (c) =>
                  `  ${c.category}: ₹${c.total_cost?.toLocaleString()} (${c.percentage?.toFixed(1)}%)`,
              ),
              '',
              '▸ AI REPORT',
              r.report?.full_report ?? r.report?.executive_summary ?? 'N/A',
              '',
              '═══════════════════════════════════════════════════',
              '  IS 456:2000 | IS 1904:1986 | Vastu Shastra',
              '  Doric Labs · doriclabs.tech',
              '═══════════════════════════════════════════════════',
            ]
            const blob = new Blob([lines.join('\n')], { type: 'text/plain' })
            const url = URL.createObjectURL(blob)
            const a = document.createElement('a')
            a.href = url
            a.download = `doriclabs-report-${new Date().toISOString().slice(0, 10)}.txt`
            a.click()
            URL.revokeObjectURL(url)
          }}
          style={{
            marginTop: '8px',
            width: '100%',
            padding: '10px',
            background: 'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(34,211,238,0.1))',
            border: '1px solid rgba(59,130,246,0.3)',
            borderRadius: '10px',
            color: '#60a5fa',
            fontWeight: 700,
            fontSize: '0.8rem',
            cursor: 'pointer',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: '8px',
            transition: 'all 0.2s',
          }}
          onMouseOver={(e) =>
            (e.currentTarget.style.background =
              'linear-gradient(135deg, rgba(59,130,246,0.25), rgba(34,211,238,0.15))')
          }
          onMouseOut={(e) =>
            (e.currentTarget.style.background =
              'linear-gradient(135deg, rgba(59,130,246,0.15), rgba(34,211,238,0.1))')
          }
        >
          <FileText className="w-4 h-4" /> Download Full Report
        </button>
      </div>

      {/* Right — Tabs Panel */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            background: 'rgba(255,255,255,0.04)',
            border: '1px solid rgba(255,255,255,0.07)',
            borderRadius: '12px',
            padding: '4px',
            gap: '2px',
          }}
        >
          {TABS.map((tab) => (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '3px',
                padding: '7px 4px',
                borderRadius: '8px',
                fontSize: '0.65rem',
                fontWeight: 600,
                transition: 'all 0.2s ease',
                background:
                  activeTab === tab.id
                    ? 'linear-gradient(135deg, rgba(59,130,246,0.2), rgba(34,211,238,0.15))'
                    : 'transparent',
                color: activeTab === tab.id ? '#60a5fa' : 'var(--color-muted-foreground)',
                border:
                  activeTab === tab.id ? '1px solid rgba(59,130,246,0.25)' : '1px solid transparent',
                boxShadow: activeTab === tab.id ? '0 2px 8px rgba(59,130,246,0.15)' : 'none',
                cursor: 'pointer',
              }}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          ))}
        </div>

        <div style={{ maxHeight: '580px', overflowY: 'auto', overflowX: 'hidden' }}>
          {activeTab === 'walls' && (
            <WallsPanel
              geometry={result.geometry_result}
              selectedWallId={selectedWallId}
              onWallSelect={setSelectedWallId}
              parseResult={result.parse_result}
            />
          )}
          {activeTab === 'structural' && <StructuralPanel result={result.structural_result} />}
          {activeTab === 'materials' && <MaterialsPanel result={result.materials_result} />}
          {activeTab === 'cost' && <CostPanel cost={result.cost_result} />}
          {activeTab === 'report' && <ReportPanel report={result.report} />}
          {activeTab === 'vastu' && <VastuPanel data={result.vastu_result} />}
          {activeTab === 'foundation' && (
            <FoundationPanel foundation={result.foundation_result} plinth={result.plinth_result} />
          )}
          {activeTab === 'dimensions' && (
            <DimensionsPanel
              parseResult={result.parse_result}
              classifiedWalls={result.geometry_result?.classified_walls ?? []}
              selectedWallId={selectedWallId}
              onWallSelect={setSelectedWallId}
            />
          )}
        </div>
      </div>
    </div>
  )
}

function StatCard({ label, value, color }: { label: string; value: string | number; color: string }) {
  return (
    <div
      style={{
        padding: '14px 12px',
        background: `${color}10`,
        border: `1px solid ${color}25`,
        borderRadius: '12px',
        textAlign: 'center',
        borderTop: `2px solid ${color}`,
      }}
    >
      <p style={{ fontSize: '1.3rem', fontWeight: 700, color, marginBottom: '2px' }}>{value}</p>
      <p style={{ fontSize: '0.7rem', color: 'var(--color-muted-foreground)', fontWeight: 500 }}>
        {label}
      </p>
    </div>
  )
}

function VastuPanel({ data }: { data?: Vastu }) {
  if (!data)
    return <div style={{ padding: 16, color: '#999', fontSize: 13 }}>No Vastu data available</div>
  const results = data.results ?? []
  const score = data.overall_score ?? 0
  const scoreColor = score >= 70 ? '#22c55e' : score >= 40 ? '#f59e0b' : '#ef4444'

  return (
    <div style={{ padding: '12px' }}>
      {/* Score header */}
      <div
        style={{
          background: `${scoreColor}10`,
          border: `1px solid ${scoreColor}30`,
          borderRadius: 12,
          padding: '16px',
          textAlign: 'center',
          marginBottom: 12,
        }}
      >
        <p style={{ fontSize: '2rem', fontWeight: 800, color: scoreColor }}>{score}%</p>
        <p style={{ fontSize: 11, color: '#ccc', marginTop: 2 }}>Vastu Shastra Compliance</p>
        <p style={{ fontSize: 10, color: '#888', marginTop: 4 }}>{data.summary}</p>
      </div>

      {/* Rules */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
        {results.map((r, i: number) => (
          <div
            key={i}
            style={{
              background: r.compliant ? 'rgba(34,197,94,0.06)' : 'rgba(239,68,68,0.06)',
              border: `1px solid ${r.compliant ? 'rgba(34,197,94,0.2)' : 'rgba(239,68,68,0.2)'}`,
              borderRadius: 10,
              padding: '10px 12px',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontWeight: 700, fontSize: 12, color: '#e0e0e0' }}>{r.room_label}</span>
              <span
                style={{
                  fontSize: 10,
                  fontWeight: 700,
                  padding: '2px 8px',
                  borderRadius: 6,
                  background: r.compliant ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)',
                  color: r.compliant ? '#22c55e' : '#ef4444',
                }}
              >
                {r.status}
              </span>
            </div>
            <p style={{ fontSize: 10, color: '#aaa', marginTop: 4 }}>{r.description}</p>
            <p style={{ fontSize: 10, color: '#78a0dc', marginTop: 3 }}>
              Direction: <strong>{r.actual_direction}</strong> (Ideal: {r.ideal_direction})
            </p>
            <p style={{ fontSize: 10, color: r.compliant ? '#6ee7a0' : '#fca5a5', marginTop: 2 }}>
              {r.recommendation}
            </p>
          </div>
        ))}
      </div>
      {results.length === 0 && (
        <p style={{ color: '#888', fontSize: 12, textAlign: 'center', padding: 20 }}>
          No rooms with known Vastu rules detected
        </p>
      )}
    </div>
  )
}

function FoundationPanel({ foundation, plinth }: { foundation?: Foundation; plinth?: Plinth }) {
  if (!foundation && !plinth)
    return <div style={{ padding: 16, color: '#999', fontSize: 13 }}>No foundation data</div>

  return (
    <div style={{ padding: '12px' }}>
      {/* Plinth Area */}
      {plinth && (
        <div
          style={{
            background: 'rgba(59,130,246,0.06)',
            border: '1px solid rgba(59,130,246,0.2)',
            borderRadius: 12,
            padding: 14,
            marginBottom: 12,
          }}
        >
          <h3 style={{ fontSize: 13, fontWeight: 700, color: '#60a5fa', marginBottom: 10 }}>
            📐 Plinth Area Calculation
          </h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, fontSize: 11 }}>
            {[
              [
                'Built-up Area',
                `${plinth.built_up_area?.sqm?.toFixed(1)} m² (${plinth.built_up_area?.sqft?.toFixed(0)} sqft)`,
              ],
              [
                'Carpet Area',
                `${plinth.carpet_area?.sqm?.toFixed(1)} m² (${plinth.carpet_area?.sqft?.toFixed(0)} sqft)`,
              ],
              [
                'Super Built-up',
                `${plinth.super_built_up_sqm?.toFixed(1)} m² (${plinth.super_built_up_sqft?.toFixed(0)} sqft)`,
              ],
              ['Wall Area', `${plinth.wall_area_sqm?.toFixed(1)} m²`],
              ['FAR', plinth.far?.toFixed(2)],
              ['Ground Coverage', `${plinth.ground_coverage_percent?.toFixed(1)}%`],
            ].map(([label, val]) => (
              <div key={String(label)}>
                <span style={{ color: '#888' }}>{label}: </span>
                <span style={{ color: '#e0e0e0', fontWeight: 600 }}>{val}</span>
              </div>
            ))}
          </div>
          <p
            style={{
              fontSize: 10,
              marginTop: 8,
              color: plinth.far <= 2.5 ? '#22c55e' : '#ef4444',
              fontWeight: 600,
            }}
          >
            {plinth.far_status}
          </p>
        </div>
      )}

      {/* Foundation Design */}
      {foundation && (
        <>
          <div
            style={{
              background: 'rgba(245,158,11,0.06)',
              border: '1px solid rgba(245,158,11,0.2)',
              borderRadius: 12,
              padding: 14,
              marginBottom: 12,
            }}
          >
            <h3 style={{ fontSize: 13, fontWeight: 700, color: '#f59e0b', marginBottom: 8 }}>
              🏗 Foundation Design (IS 1904)
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 11 }}>
              <div>
                <span style={{ color: '#888' }}>Soil Type: </span>
                <span style={{ color: '#e0e0e0' }}>{foundation.soil_type}</span>
              </div>
              <div>
                <span style={{ color: '#888' }}>SBC: </span>
                <span style={{ color: '#e0e0e0' }}>{foundation.net_sbc_kpa} kPa</span>
              </div>
              <div>
                <span style={{ color: '#888' }}>Depth: </span>
                <span style={{ color: '#e0e0e0' }}>{foundation.foundation_depth_m}m</span>
              </div>
              <div>
                <span style={{ color: '#888' }}>Grade: </span>
                <span style={{ color: '#e0e0e0' }}>
                  {foundation.concrete_grade} + {foundation.steel_grade}
                </span>
              </div>
              <div>
                <span style={{ color: '#888' }}>Concrete: </span>
                <span style={{ color: '#e0e0e0' }}>{foundation.total_concrete_cum} m³</span>
              </div>
              <div>
                <span style={{ color: '#888' }}>Steel: </span>
                <span style={{ color: '#e0e0e0' }}>{foundation.total_steel_kg} kg</span>
              </div>
            </div>
          </div>

          <h4 style={{ fontSize: 12, fontWeight: 700, color: '#ccc', marginBottom: 8 }}>
            Footings ({foundation.safe_count}/{foundation.total_footings} safe)
          </h4>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {(foundation.footings ?? []).slice(0, 10).map((f) => (
              <div
                key={f.footing_id}
                style={{
                  background: f.safe ? 'rgba(34,197,94,0.05)' : 'rgba(239,68,68,0.05)',
                  border: `1px solid ${f.safe ? 'rgba(34,197,94,0.15)' : 'rgba(239,68,68,0.15)'}`,
                  borderRadius: 8,
                  padding: '8px 10px',
                  fontSize: 10,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ fontWeight: 700, color: '#e0e0e0' }}>{f.footing_id}</span>
                  <span style={{ color: f.safe ? '#22c55e' : '#ef4444', fontWeight: 700 }}>
                    {f.status}
                  </span>
                </div>
                <div style={{ color: '#aaa', marginTop: 3 }}>
                  {f.size} · Depth: {f.depth_m}m · Load: {f.axial_load_kn} kN · Pressure:{' '}
                  {f.gross_pressure_kpa} kPa
                </div>
                <div style={{ color: '#78a0dc', marginTop: 2 }}>{f.rebar}</div>
              </div>
            ))}
          </div>
        </>
      )}
    </div>
  )
}
