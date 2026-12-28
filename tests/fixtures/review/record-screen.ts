import { useScreenHistory } from '../../../src/app/navigation.ts'
import type { RecordScreen } from '../../../src/features/statistics/StatisticsPanel.tsx'
import { scope } from './routine-samples.ts'

/** The record tab's open screen, so the frame can hide the bottom menu outside the main one. */
export const useRecordScreen = () => useScreenHistory<RecordScreen>('records:' + scope.userId + ':' + scope.dataGeneration, 'summary')[0]
