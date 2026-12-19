import { Moon, Sun } from 'lucide-react'
import type { Lighting, Quality } from '../render/lighting.ts'
import './viewer.css'

interface SettingsProps {
  time: Lighting
  quality: Quality | 'auto'
  automatic: Quality
  onTime?: (time: Lighting) => void
  onQuality?: (quality: Quality | 'auto') => void
}

export function RenderSettings({ time, quality, automatic, onTime, onQuality }: SettingsProps) {
  if (!onTime && !onQuality) return null
  return (
    <details className="render-settings"
      onBlur={event => {
        if (!event.currentTarget.contains(event.relatedTarget)) event.currentTarget.open = false
      }}
      onKeyDown={event => {
        if (event.key === 'Escape') {
          event.currentTarget.open = false
          event.currentTarget.querySelector('summary')?.focus()
        }
      }}>
      <summary aria-label="Lighting and quality" title="Lighting and quality">
        {time === 'day' ? <Sun /> : <Moon />}
      </summary>
      <div>
        {onTime && <label>
          Lighting
          <select value={time} onChange={event => onTime(event.target.value as Lighting)}>
            <option value="day">Golden hour</option>
            <option value="dusk">Dusk</option>
          </select>
        </label>}
        {onQuality && <label>
          Quality
          <select value={quality} onChange={event => onQuality(event.target.value as Quality | 'auto')}>
            <option value="auto">Auto ({automatic})</option>
            <option value="high">High</option>
            <option value="balanced">Balanced</option>
            <option value="low">Low</option>
          </select>
        </label>}
      </div>
    </details>
  )
}
