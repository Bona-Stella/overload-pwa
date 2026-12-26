import { AuthenticationReviewContent } from './AuthenticationReview.tsx'
import { PwaStatusReview } from './AppManagementReview.tsx'

export function Front18Account({ onBack }: { onBack: () => void }) {
  return <AuthenticationReviewContent initial="account" onBack={onBack} />
}

export function Front18Pwa({ onBack }: { onBack: () => void }) {
  return <PwaStatusReview onBack={onBack} />
}
