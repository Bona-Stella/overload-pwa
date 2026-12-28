import { useState } from 'react'
import type { ReactNode } from 'react'
import { AppShell } from '../../../../src/app/AppShell.tsx'
import { AuthContext, useAccountTier } from '../../../../src/features/auth/context.ts'
import type { AuthController } from '../../../../src/features/auth/controller.ts'
import { LegalScreen } from '../../../../src/features/auth/LegalScreen.tsx'
import { NoticeDetailScreen, NoticeListScreen } from '../../../../src/features/notices/NoticeScreen.tsx'
import type { Notice } from '../../../../src/features/notices/contract.ts'
import { AccountWithdrawalSettings } from '../../../../src/features/settings/AccountWithdrawalSettings.tsx'
import { GuideList } from '../../../../src/features/settings/GuideSettings.tsx'
import { ManufacturerSettings } from '../../../../src/features/settings/ManufacturerSettings.tsx'
import { OpenSourceLicenses } from '../../../../src/features/settings/OpenSourceLicenses.tsx'
import { RoutineExportSettings, RoutineImportSettings } from '../../../../src/features/settings/RoutineFileSettings.tsx'
import { prepareGuide } from '../../../../src/features/guides/guide-run.ts'
import { SettingsMain } from '../../../../src/features/settings/SettingsMain.tsx'
import { SupportSettings } from '../../../../src/features/settings/SupportSettings.tsx'
import { WorkoutResetSettings } from '../../../../src/features/settings/WorkoutResetSettings.tsx'
import { WorkoutApiError } from '../../../../src/features/workout-online/api.ts'
import type { ManufacturerPreferences } from '../../../../src/features/workout-online/manufacturer-preferences.ts'
import type { Manufacturer } from '../../../../src/features/workout-online/types.ts'
import '../../../../src/features/auth/auth.css'
import '../../../../src/features/workout-online/online.css'
import { createPageExample } from '../front18-pages.ts'
import { inquiryMember } from '../inquiry-mock.ts'
import type { InquiryAnswer } from '../inquiry-mock.ts'
import { previewOption } from '../preview-mode.ts'
import { activities, exercises, reviewSample, routineSummary, scope } from '../routine-samples.ts'
import { settingsActions } from '../settings-actions.ts'
import { reviewSettings } from '../workout-model.ts'

const ignore = () => {}
const forever = () => new Promise<never>(ignore)
const wait = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms))
const answers = { ok: true, failed: true, unconfirmed: true, conflict: true, slow: true, empty: true, loading: true, error: true }
const answer = previewOption('answer', answers, 'ok')

const mains = { member: true, workout: true, demo: true, loading: true, failed: true, stale: true, both: true }
function MainScreen() {
  const tier = useAccountTier() ?? 'FREE'
  const state = previewOption('main', mains, 'member')
  const known = { email: 'r•••@e•••.test', loginMethods: state === 'both' ? ['email' as const, 'google' as const] : ['email' as const], deviceCount: 2 }
  return <SettingsMain review tier={tier} publicDemo={state === 'demo'} account={state === 'loading' || state === 'failed' ? undefined : known}
    accountLoading={state === 'loading'} accountIssue={state === 'failed' || state === 'stale' ? '계정 정보를 불러오지 못했어요.' : undefined}
    onRetryAccount={state === 'failed' || state === 'stale' ? ignore : undefined} onReturnToWorkout={state === 'workout' ? ignore : undefined}
    {...settingsActions} unreadNotices {...state === 'demo' ? { onWorkoutReset: undefined, onWithdraw: undefined } : {}} />
}

const inquiries = { sent: true, sending: true, retry: true, soon: true, daily: true, open: true, account: true, guest: true }
function SupportScreen() {
  const [member] = useState(() => {
    const kind = previewOption<InquiryAnswer | 'guest'>('inquiry', inquiries, 'sent')
    return kind === 'guest' ? null : inquiryMember(kind)
  })
  return <AuthContext value={member}><SupportSettings onBack={ignore} /></AuthContext>
}

function GuidesScreen() {
  const [prepare] = useState<typeof prepareGuide>(() => answer === 'slow' ? forever : answer === 'failed'
    ? async () => { throw new TypeError('Preview response unavailable') } : prepareGuide)
  return <GuideList reason={answer === 'conflict' ? '운동 중에는 가이드를 볼 수 없어요.' : null} onBack={ignore} onResult={ignore} prepare={prepare} />
}

const licenses = [
  { name: 'react', version: '19.3.1', license: 'MIT', documents: [{ file: 'LICENSE', text: 'MIT License\n\n미리보기용 예시 문서입니다.' }] },
  { name: 'recharts', version: '3.10.1', license: 'MIT', documents: [{ file: 'LICENSE', text: 'MIT License\n\n미리보기용 예시 문서입니다.' }] },
  { name: 'Pretendard', version: null, license: 'OFL-1.1', documents: [
    { file: 'LICENSE', text: 'SIL Open Font License\n\n미리보기용 예시 문서입니다.' }, { file: 'NOTICE', text: '미리보기용 예시 고지입니다.' }] },
]
function LicenseScreen() {
  const [selected, setSelected] = useState<number>()
  return <OpenSourceLicenses entries={answer === 'loading' || answer === 'error' ? null : licenses} onRetry={answer === 'error' ? ignore : undefined} selected={selected} onOpen={setSelected} onBack={() => setSelected(undefined)} />
}

const notice = (index: number, values: Partial<Notice>): Notice => ({ id: `70000000-0000-4000-8000-${String(index).padStart(12, '0')}`,
  title: '', type: 'GENERAL', importance: 'NORMAL', publishedAt: `2026-12-${20 - index}T09:00:00+09:00`, updatedAt: `2026-12-${20 - index}T09:00:00+09:00`,
  effectiveOn: null, termsVersion: null, privacyVersion: null, revision: 1, read: true, ...values })
const notices = [
  notice(1, { title: '개인정보 처리방침 변경 안내', type: 'POLICY', importance: 'IMPORTANT', read: false, termsVersion: '1.0', privacyVersion: '1.0' }),
  notice(2, { title: '새 버전이 나왔어요', type: 'UPDATE' }),
  notice(3, { title: '루틴 파일로 다른 계정에 루틴을 옮기는 방법과 가져오기 전에 확인할 내용', type: 'GUIDE' }),
]
const noticeBody = '변경되는 내용을 미리 안내해요.\n\n1. 변경 내용\n\n- 문의 내용의 보관 기간을 명시해요.\n- 표현을 이해하기 쉽게 다듬어요.\n\n적용 문서\n\n아래 문서에서 전체 내용을 확인할 수 있어요.'
function NoticesScreen() {
  return <NoticeListScreen items={answer === 'loading' || answer === 'error' ? null : answer === 'empty' ? [] : notices} loading={answer === 'loading'}
    issue={answer === 'error' ? '공지사항을 불러오지 못했어요.' : ''} onBack={ignore} backLabel="설정으로" returnId={null} onOpen={ignore} onRetry={ignore} />
}
function NoticeScreen() {
  const [markRead] = useState(() => async () => { if (answer === 'unconfirmed') throw new TypeError('Preview response unavailable') })
  return <NoticeDetailScreen detail={answer === 'error' || answer === 'loading' ? null : { userId: scope.userId, notice: notices[0], body: noticeBody }}
    issue={answer === 'error' ? '공지 내용을 불러오지 못했어요.' : ''} loading={answer === 'loading'} onBack={ignore} onRetry={ignore} onLegal={ignore} markRead={markRead} />
}

const makers: Manufacturer[] = ['파나타', '해머 스트렝스', '프라임 피트니스', '뉴텍', '디랙스', '테크노짐'].map((name, index) => ({
  id: `81000000-1111-4222-8333-${String(index + 100).padStart(12, '0')}`, name, originRegion: index === 3 || index === 4 ? 'DOMESTIC' : 'FOREIGN',
  englishName: ['Panatta', 'Hammer Strength', 'Prime Fitness', 'Newtech', 'DRAX', 'Technogym'][index] }))
function ManufacturersScreen() {
  const [preferences, setPreferences] = useState<ManufacturerPreferences>({ ...scope, version: '0', useAll: false,
    selectedIds: makers.slice(0, 3).map(maker => maker.id), lockedIds: [makers[0].id], routineCounts: { [makers[0].id]: 2 } })
  return <ManufacturerSettings manufacturers={makers} preferences={preferences} onBack={ignore} onEditingChange={ignore}
    onRead={async () => preferences} onSave={async (base, useAll, selectedIds) => {
      await wait(400)
      if (answer === 'conflict') throw new WorkoutApiError('MANUFACTURER_PREFERENCES_CONFLICT', 409)
      if (answer === 'failed') throw new TypeError('Preview response unavailable')
      const saved = { ...base, useAll, selectedIds, version: String(Number(base.version) + 1) }
      setPreferences(saved)
      return saved
    }} />
}

const fileScreen = { active: true, ready: true, busy: false, current: () => true, retryLoad: ignore, onBack: ignore }
function ExportScreen() {
  const [fixture] = useState(createPageExample)
  const [routines] = useState(() => reviewSample('normal').routines.map(routineSummary))
  const unread = answer === 'loading' || answer === 'error'
  return <RoutineExportSettings {...fileScreen} ready={!unread} loadIssue={answer === 'error' ? '연결을 확인하지 못했어요.' : null}
    routines={unread ? undefined : answer === 'empty' ? [] : routines} memoSession={null} activitiesPending={false}
    preview={{ api: fixture.api, scope, definitions: exercises, activities, manufacturers: [] }}
    getRoutineVersion={id => routines.find(routine => routine.id === id)?.version} onPreviewInvalid={ignore}
    exportFile={answer === 'slow' ? forever : async () => { await wait(400); throw new WorkoutApiError('ROUTINE_NOT_FOUND', 404) }} />
}
const memoResults = { VERIFIED: true, SKIPPED_UNVERIFIED: true, NOT_INCLUDED: true }
function ImportScreen() {
  return <RoutineImportSettings {...fileScreen} generation={scope.dataGeneration} onGenerationChange={ignore}
    refreshRoutines={async () => { if (answer === 'unconfirmed') throw new TypeError('Preview response unavailable') }}
    importFile={async (_body, count) => {
      if (answer === 'slow') return forever()
      await wait(400)
      if (answer === 'failed') throw new WorkoutApiError('EXERCISE_NOT_FOUND', 422)
      const memoStatus = previewOption('memo', memoResults, 'NOT_INCLUDED')
      return { routineIds: Array.from({ length: count }, (_, index) => `82000000-1111-4222-8333-${String(index).padStart(12, '0')}`),
        memoStatus, restoredMemoCount: memoStatus === 'VERIFIED' ? 2 : 0, preservedMemoCount: memoStatus === 'VERIFIED' ? 1 : 0 }
    }} />
}

/** The product screens only need the account snapshot, email proof and workout reads from the controller. */
function removalController() {
  const response = (data: unknown) => ({ status: 200, data, contentType: 'application/json', requestId: null })
  return {
    getSnapshot: () => ({ status: 'authenticated', userId: scope.userId, pending: null, accountOpen: false }),
    readEmailOwnership: async () => ({ status: 'VERIFIED', maskedEmail: 'r•••@e•••.test',
      emailProof: { verifiedAt: new Date().toISOString(), validUntil: Date.now() + 600_000 } }),
    workoutRequest: async (_user: string, path: string, method: string) => {
      if (method === 'GET' && path === '/api/v1/workout-settings') return response({ ...reviewSettings, ...scope })
      if (method === 'GET' || answer === 'unconfirmed') throw new WorkoutApiError('NETWORK')
      if (answer === 'slow') return forever()
      await wait(400)
      if (answer === 'failed') throw new WorkoutApiError('WRITE_CONFLICT', 409)
      return response({ dataGeneration: String(BigInt(scope.dataGeneration) + 1n) })
    },
    withdrawAccount: async () => {
      if (answer === 'slow') return forever()
      await wait(400)
      return answer === 'unconfirmed' ? { kind: 'unconfirmed', sameAccount: true } : { kind: 'rejected', code: 'REQUEST_FAILED' }
    },
  } as unknown as AuthController
}
function ResetScreen() {
  const [controller] = useState(removalController)
  const [switchGeneration] = useState(() => async () => answer === 'conflict' ? { cleaned: false } : { cleaned: true, settings: reviewSettings })
  return <WorkoutResetSettings userId={scope.userId} active controller={controller} proofReturn={0} onBack={ignore} onDone={ignore} onExport={ignore}
    onReauthenticate={ignore} onExitGuard={ignore} switchGeneration={switchGeneration} />
}
function WithdrawalScreen() {
  const [controller] = useState(removalController)
  return <AccountWithdrawalSettings userId={scope.userId} active controller={controller} proofReturn={null} onBack={ignore} onExport={ignore}
    onReauthenticate={ignore} onExitGuard={ignore} />
}

const screens = {
  main: MainScreen, support: SupportScreen, guides: GuidesScreen, licenses: LicenseScreen, notices: NoticesScreen, notice: NoticeScreen,
  manufacturers: ManufacturersScreen, export: ExportScreen, import: ImportScreen, reset: ResetScreen, withdrawal: WithdrawalScreen,
  terms: () => <LegalScreen document="terms" onBack={ignore} backLabel="설정으로" />,
  privacy: () => <LegalScreen document="privacy" onBack={ignore} backLabel="설정으로" />,
} satisfies Record<string, () => ReactNode>

/** Settings screens that the app builds from a signed-in account, shown with sample answers. */
export default function SettingsScreens() {
  const name = previewOption('settingsScreen', screens, 'main')
  const Screen = screens[name]
  return <AppShell authenticated tab="settings" focused={name !== 'main'} onNavigate={ignore}><Screen /></AppShell>
}
