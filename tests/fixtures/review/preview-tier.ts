import type { AccountTier } from '../../../src/features/auth/api.ts'
import { useAccountTier } from '../../../src/features/auth/context.ts'

export const reviewTiers = ['TEST', 'FREE', 'PLUS'] as const

export function previewTier(query: URLSearchParams): AccountTier {
  const tier = query.get('tier')
  return tier === 'TEST' || tier === 'PLUS' ? tier : 'FREE'
}

export function usePreviewHref() {
  const tier = useAccountTier() ?? 'FREE'
  return (search = '') => {
    const query = new URLSearchParams(search)
    if (tier !== 'FREE') query.set('tier', tier)
    return '?' + query.toString()
  }
}
