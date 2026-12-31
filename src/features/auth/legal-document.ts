export const legalPaths = { terms: '/terms', privacy: '/privacy' } as const
export type LegalDocument = keyof typeof legalPaths

export const signupDocuments = { termsVersion: "1.0", privacyNoticeVersion: "1.0" } as const
export const legalEffective = "2027년 1월 2일부터 시행"
