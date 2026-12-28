import type { useGuides as connected } from './useGuides.tsx'

// Only the isolated build resolves this module to the connected implementation.
export const guidesEnabled = false
export const useGuides: typeof connected = () => ({})
