export const legalPaths = { terms: '/terms', privacy: '/privacy' } as const
export type LegalDocument = keyof typeof legalPaths

export const signupDocuments = { termsVersion: "1.0", privacyNoticeVersion: "1.0" } as const
/** Replace with the date once the public release day is set. */
export const legalEffective = "서비스 공개일부터 시행"
