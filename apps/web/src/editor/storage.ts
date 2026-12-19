import { isProjectPlan, type ProjectPlan } from './adapter.ts'

export function projectStorage(account: string, fileId: string) {
  const key = 'doric:plan:' + JSON.stringify([account, fileId])
  return {
    load(original: ProjectPlan) {
      try {
        const stored = localStorage.getItem(key)
        if (!stored) return { plan: original }
        const plan: unknown = JSON.parse(stored)
        if (!isProjectPlan(plan)) throw new Error('Invalid saved floor plan')
        if (plan.id === original.id && plan.meta.created_at === original.meta.created_at) return { plan }
        return { plan: original }
      } catch (error) {
        console.error('Could not load local edits', error)
        return { plan: original, error: 'Could not load edits on this device. Showing the original plan.' }
      }
    },
    save(plan: ProjectPlan) {
      if (!isProjectPlan(plan)) throw new Error('Invalid edited floor plan')
      localStorage.setItem(key, JSON.stringify(plan))
    },
    clear() {
      localStorage.removeItem(key)
    },
  }
}
