import { useState } from 'react'
import theme from '../../../src/app/theme.module.css'
import { Toast } from '../../../src/components/common-ui/Toast.tsx'
import type { ToastMessage } from '../../../src/components/common-ui/Toast.tsx'
import { WelcomeScreen } from '../../../src/features/auth/WelcomeScreen.tsx'

export default function WelcomePreview() {
  const [toast, setToast] = useState<ToastMessage | null>(null)
  const select = (label: string) => setToast(previous => ({
    id: (typeof previous?.id === 'number' ? previous.id : 0) + 1,
    tone: 'info', message: `${label} 선택 · 디자인 검수 중`,
  }))
  return <div className={theme.theme}>
    <WelcomeScreen onStart={() => select('시작하기')} onDemo={() => select('데모 체험하기')}
      onTerms={() => select('이용약관')} onPrivacy={() => select('개인정보 처리방침')} />
    <Toast toast={toast} onDismiss={() => setToast(null)} passThrough />
  </div>
}
