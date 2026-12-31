import assert from 'node:assert/strict'
import {test} from 'node:test'
import {AuthApi} from '../src/features/auth/api.ts'

test('the authenticated transport sends bulk DELETE bodies to only the scoped routine routes', async () => {
  const calls = []
  const api = new AuthApi(async (path, request) => {
    calls.push({ path, method: request.method, body: JSON.parse(request.body) })
    return new Response(null, { status: 204 })
  })
  const signal = new AbortController().signal
  const csrf = { generation: 0, headerName: 'X-CSRF-TOKEN', token: 'mock-token' }
  const period = '00000000-0000-4000-8000-000000000001'
  const routines = [{ id: '00000000-0000-4000-8000-000000000002', expectedVersion: '3' }]
  const general = { dataGeneration: '0', routines }
  const deload = { ...general, expectedVersion: '2', requestId: '00000000-0000-4000-8000-000000000003' }
  const path = `/api/v1/deload-periods/${period}/routines`
  await api.workoutRequest('/api/v1/routines', 'DELETE', general, signal, csrf)
  await api.workoutRequest(path, 'DELETE', deload, signal, csrf)
  await assert.rejects(api.workoutRequest(path, 'DELETE', { ...deload, routines: [] }, signal))
  await assert.rejects(api.workoutRequest(path + '?owner=other', 'DELETE', deload, signal))
  assert.deepEqual(calls.map(({ method, body }) => ({ method, body })), [
    { method: 'DELETE', body: general }, { method: 'DELETE', body: deload },
  ])
})
test('classified cardio GET is an explicit authenticated transport route; writes and query variants stay blocked',async()=>{let calls=0;const api=new AuthApi(async()=>{calls++;return new Response(JSON.stringify({activities:[]}),{headers:{'Content-Type':'application/json'}})});const signal=new AbortController().signal;await api.workoutRequest('/api/v1/standard-exercises/cardio-choices','GET',undefined,signal);assert.equal(calls,1);await assert.rejects(api.workoutRequest('/api/v1/standard-exercises/cardio-choices','POST',{},signal));await assert.rejects(api.workoutRequest('/api/v1/standard-exercises/cardio-choices?owner=other','GET',undefined,signal));assert.equal(calls,1)})
