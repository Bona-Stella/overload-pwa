import { createContext } from 'react'
import type { Scope, UUID } from './types.ts'

export type ManufacturerPreferences = Scope & {
  version: string
  useAll: boolean
  selectedIds: UUID[]
  lockedIds: UUID[]
  routineCounts: Record<UUID, number>
}

export const ManufacturerPreferencesContext = createContext<ManufacturerPreferences | undefined>(undefined)
export const OpenManufacturerSettingsContext = createContext<((trigger: HTMLButtonElement, close: () => void) => void) | undefined>(undefined)
