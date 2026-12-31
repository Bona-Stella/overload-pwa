import { lazy, Suspense, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { AuthApi } from '../../../src/features/auth/api.ts'
import type { AccountTier } from '../../../src/features/auth/api.ts'
import { AuthContext } from '../../../src/features/auth/context.ts'
import { AuthController } from '../../../src/features/auth/controller.ts'
import { previewTier, reviewTiers } from './preview-tier.ts'
import { scope } from './routine-samples.ts'
import segmented from '../../../src/components/common-ui/SegmentedControl.module.css'
import { Button } from '../../../src/components/ui.tsx'
import PreviewCatalog from './catalog/PreviewCatalog.tsx'
import { SituationFrame } from './catalog/SituationFrame.tsx'
import { findSituation } from './catalog/situations.ts'
import styles from './CommonUiPreview.module.css'

const IconCatalogPreview = lazy(() => import('./IconCatalogPreview.tsx'))
const Front18Review = lazy(() => import('./Front18Review.tsx'))
const AppManagementReview = lazy(() => import('./AppManagementReview.tsx'))
const DropdownFoundationPreview = lazy(() => import('./DropdownFoundationPreview.tsx'))
const ControlFoundationPreview = lazy(() => import('./ControlFoundationPreview.tsx'))
const PwaUpdateReview = lazy(() => import('./PwaUpdateReview.tsx'))
const DeloadReview = lazy(() => import('./DeloadReview.tsx'))
const RoutinePreview = lazy(() => import('./RoutinePreview.tsx'))
const HomeCompletionPreview = lazy(() => import('./HomeCompletionPreview.tsx'))
const RestAudioPreview = lazy(() => import('./RestAudioPreview.tsx'))
const ErrorUxPreview = lazy(() => import('./ErrorUxPreview.tsx'))
const RecordCardsPreview = lazy(() => import('./RecordCardsPreview.tsx'))
const AuthenticationReview = lazy(() => import('./AuthenticationReview.tsx'))
const WelcomePreview = lazy(() => import('./WelcomePreview.tsx'))
const GuideLab = lazy(() => import('./GuideLab.tsx'))
const RecordSpotlight = lazy(() => import('./RecordSpotlight.tsx'))
const WorkoutSpotlight = lazy(() => import('./WorkoutSpotlight.tsx'))
const RoutineSpotlight = lazy(() => import('./RoutineSpotlight.tsx'))
const OnboardingPreview = lazy(() => import('./OnboardingPreview.tsx'))
const ComponentExamples = lazy(() => import('./ComponentExamples.tsx'))
const SettingsScreens = lazy(() => import('./catalog/SettingsScreens.tsx'))
const StatisticsScreens = lazy(() => import('./catalog/StatisticsScreens.tsx'))
const onboardingDescription = '첫 로그인부터 루틴 등록, 일정 설정, 운동 완료까지 사용자 상태별 화면을 확인합니다.'

const reviewController = new AuthController(new AuthApi(async () => { throw new Error('Preview uses fixture responses') }))

export default function CommonUiPreview() {
  const query = new URLSearchParams(location.search)
  const [tier, setTier] = useState(() => previewTier(query))
  const selectTier = (value: AccountTier) => {
    const url = new URL(location.href)
    url.searchParams.set('tier', value)
    history.replaceState(history.state, '', url)
    setTier(value)
  }
  const fixture = query.get('fixture')
  const routineGuide = fixture === 'spotlight-routines'
  const workoutGuide = fixture === 'spotlight-workout'
  const recordGuide = fixture === 'spotlight-records'
  const spotlight = recordGuide || fixture === 'spotlight' || routineGuide || workoutGuide
  useEffect(() => {
    if (fixture !== 'onboarding') return
    const restore = () => setTier(previewTier(new URLSearchParams(location.search)))
    window.addEventListener('popstate', restore)
    return () => window.removeEventListener('popstate', restore)
  }, [fixture])
  const situation = findSituation(query.get('frame'))
  const frame = (content: ReactNode) => situation ? <SituationFrame situation={situation}>{content}</SituationFrame> : content
  if (fixture === 'welcome') return frame(<Suspense fallback={<p role="status">검수 항목을 준비하고 있어요.</p>}><WelcomePreview /></Suspense>)
  const work03 = query.get('work03') === '1' && !query.has('records')
  const Review = query.has('authAccount') ? AuthenticationReview : query.has('app') ? AppManagementReview : query.has('icons') ? IconCatalogPreview
    : fixture === 'record-cards' ? RecordCardsPreview
    : query.has('dropdowns') ? DropdownFoundationPreview : query.has('controls') ? ControlFoundationPreview
      : query.has('front18') ? Front18Review : query.has('updateFrame') ? PwaUpdateReview
        : query.has('deload') ? DeloadReview : fixture === 'routine' && !work03 ? RoutinePreview
          : fixture === 'home-completion' ? HomeCompletionPreview : fixture === 'rest-audio' ? RestAudioPreview
            : query.has('errorFrame') ? ErrorUxPreview
              : query.has('settingsScreen') ? SettingsScreens : query.has('records') ? StatisticsScreens
                : query.has('components') ? ComponentExamples : null
  if (!Review && !work03 && !spotlight && fixture !== 'onboarding' && fixture !== 'guide-lab') return <PreviewCatalog />
  return frame(<AuthContext value={{ state: { ...reviewController.getSnapshot(), status: 'authenticated', userId: scope.userId, tier: spotlight ? 'FREE' : tier }, controller: reviewController }}>
    {fixture === 'guide-lab' ? <Suspense fallback={null}><GuideLab /></Suspense> : fixture === 'onboarding' || spotlight ? <Suspense fallback={<p role="status">검수 항목을 준비하고 있어요.</p>}>
      {recordGuide ? <RecordSpotlight /> : workoutGuide ? <WorkoutSpotlight /> : routineGuide ? <RoutineSpotlight /> : <OnboardingPreview tier={tier} onTier={selectTier} description={onboardingDescription} spotlight={spotlight} />}
    </Suspense> : <>
    {!situation && fixture !== 'record-cards' && !query.has('updateFrame') && !query.has('errorFrame') && <div className={styles.tierBar}>
      <span id="preview-tier-label">검수 계정 등급</span>
      <div className={segmented.segment} data-options="three" role="group" aria-labelledby="preview-tier-label">
        {reviewTiers.map(value => <Button key={value} aria-pressed={tier === value} onClick={() => selectTier(value)}>{value}</Button>)}
      </div>
    </div>}
    {work03 ? <Suspense fallback={<p role="status">검수 항목을 준비하고 있어요.</p>}><RoutinePreview defaultTab="history" /></Suspense> : Review ? <Suspense fallback={<p role="status">검수 항목을 준비하고 있어요.</p>}><Review interactive={fixture === 'home-completion'} /></Suspense> : null}
    </>}
  </AuthContext>)
}
