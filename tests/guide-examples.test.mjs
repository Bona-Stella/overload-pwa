import assert from 'node:assert/strict'
import test from 'node:test'
import { assignments, suggestedDays, exampleRoutines, exampleSchedule } from '../src/features/guides/routines.ts'
import { recordExamples } from '../src/features/guides/record-examples.ts'

test('a direct rest wins over a suggested routine and drafts belong to one run', () => {
  const routines = exampleRoutines()
  const defaults = suggestedDays(routines)
  const draft = { 0: '', 1: routines[2].id, 2: '', 4: '' }
  assert.deepEqual(assignments(routines, {}), [])
  assert.deepEqual(assignments(routines, {}, defaults).map(row => row.dayOfWeek), [1, 3, 5])
  assert.deepEqual(assignments(routines, draft, defaults), [{ dayOfWeek: 2, routineId: routines[2].id }])
  const schedule = exampleSchedule()
  schedule.presets[0].assignments = assignments(routines, draft, defaults)
  routines[0].name = '다른 실행'
  assert.notEqual(exampleRoutines()[0].name, routines[0].name)
  assert.deepEqual(exampleSchedule().presets[0].assignments, [])
})

test('individual synthetic records, week, muscles and growth agree', () => {
  const { cards, recent, overview, analysis, growth } = recordExamples()
  assert.equal(new Set(cards.map(x => x.row.id)).size, cards.length)
  assert.deepEqual(recent.map(x => x.volume), [1120, 595, 1740])
  const rows = recent.flatMap(x => x.results)
  const sum = rows.reduce((n, s) => n + Number(s.kg) * s.reps, 0)
  assert.equal(String(sum), overview.statistics.summary.volumeLoadKg)
  assert.equal(String(rows.length), analysis.total)
  assert.equal(analysis.plannedTotal, overview.statistics.summary.plannedSets)
  for (const group of [analysis.groups, analysis.muscles, analysis.ppl, analysis.frontBack]) {
    assert.equal(group.reduce((n, row) => n + Number(row.volume), 0), sum)
    assert.equal(group.reduce((n, row) => n + Number(row.actual), 0), rows.length)
  }
  for (const point of growth) {
    const match = cards.find(x => x.row.id === point.sessionId)
    assert.equal(point.approvedWeightKg, match.results[0].kg)
    assert.equal(point.occurredAt, match.row.closedAt)
  }
  cards[0].results[0].reps = 99
  assert.equal(recordExamples().cards[0].results[0].reps, 11)
})


test('deleting a routine releases only its own days before and after saving', () => {
  const routines = exampleRoutines()
  const defaults = suggestedDays(routines)
  for (const removed of routines) {
    const kept = routines.filter(row => row !== removed).reverse()
    for (let mask = 0; mask < 128; mask++) {
      const draft = Object.fromEntries(Array.from({ length: 7 }, (_, i) => i)
        .filter(i => mask & (1 << i)).map(i => [i, '']))
      for (const changes of [draft, { ...draft, 1: removed.id, 3: removed.id, 6: kept[0].id }]) {
        const saved = assignments(routines, changes, defaults)
        assert.deepEqual(assignments(kept, changes, defaults), saved.filter(row => row.routineId !== removed.id))
      }
    }
  }
})

test('activity trend reproduces the seven visible daily totals and each classification', () => {
  const { trendFor, exercises, overview } = recordExamples()
  const all = trendFor('')
  assert.deepEqual(all.days.map(day => Number(day.completedSets)), [0, 3, 0, 2, 0, 3, 0])
  assert.deepEqual(all.days.map(day => Number(day.volumeKg)), [0, 1740, 0, 595, 0, 1120, 0])
  assert.deepEqual(all.totals, { completedSets: '8', volumeKg: '3455' })
  for (const [i, exercise] of exercises.entries()) {
    const trend = trendFor('exercise:' + exercise.standardExerciseId)
    const muscle = overview.actualGroups.byDimension.muscles[i]
    assert.deepEqual(trend.days, trendFor('muscle:' + muscle.muscleId).days)
    assert.deepEqual(trend.days, trendFor('group:' + exercise.regionCode).days)
    assert.equal(trend.totals.volumeKg, muscle.volumeKg)
    assert.equal(trend.totals.completedSets, muscle.participatingSets)
  }
  assert.deepEqual(trendFor('group:CORE').totals, { completedSets: '0', volumeKg: '0' })
})
