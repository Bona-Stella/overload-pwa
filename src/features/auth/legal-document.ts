export const legalPaths = { terms: '/terms', privacy: '/privacy' } as const
export type LegalDocument = keyof typeof legalPaths
