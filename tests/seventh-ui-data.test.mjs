import {test} from 'node:test'
import assert from 'node:assert/strict'
import {recordTime,compactRecordTime} from '../src/components/record-time.ts'
test('detail compacts the real record timestamp without inventing missing times',()=>{
 const full=recordTime('2026-11-15T10:00:00Z','Asia/Seoul','2026-11-15')
 assert.equal(full,'2026-11-15 · 일요일 · 19:00')
 assert.equal(compactRecordTime(full),'11/15 · 일 · 19:00')
 assert.equal(compactRecordTime(recordTime(null,'Asia/Seoul','2026-11-15')),'2026-11-15 · 시각 미확인')
})
