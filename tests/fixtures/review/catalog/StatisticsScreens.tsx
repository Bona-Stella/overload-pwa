import { useState } from 'react'
import { AppShell } from '../../../../src/app/AppShell.tsx'
import { RecordPreview } from '../RecordPreview.tsx'
import { useRecordScreen } from '../record-screen.ts'
import { reviewHome, reviewSample } from '../routine-samples.ts'

const ignore = () => {}

/** The record tab with its statistics, calendar and history over the shared sample account. */
export default function StatisticsScreens() {
  const [sample] = useState(() => reviewSample('normal'))
  const [home] = useState(() => reviewHome(sample))
  const [selected, setSelected] = useState<string>()
  const screen = useRecordScreen()
  return <AppShell authenticated focused={!!selected || screen !== 'summary'} tab="history" onNavigate={ignore}>
    <RecordPreview {...sample} days={home.overview!.plannedDays} selected={selected} onOpen={setSelected} onBack={() => setSelected(undefined)} />
  </AppShell>
}
