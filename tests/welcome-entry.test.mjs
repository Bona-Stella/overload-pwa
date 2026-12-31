import assert from 'node:assert/strict'
import { test } from 'node:test'
import { createWelcomeEntry } from '../src/features/auth/welcomeEntry.ts'
import { AuthController } from '../src/features/auth/controller.ts'

const key = 'overload.hasSignedIn'
function storageFixture() {
  const data = new Map()
  return { data, storage: () => ({getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v)}) }
}

test('fresh and returning anonymous visits use the confirmed regular sign-in marker', () => {
  const {data, storage} = storageFixture()
  const entry = createWelcomeEntry(storage)
  assert.equal(entry.anonymousScreen('launch'), 'welcome')
  assert.equal(entry.anonymousScreen('start'), 'login')
  assert.equal(entry.anonymousScreen('backToWelcome'), 'welcome')
  entry.onConfirmedSession('publicDemo')
  assert.equal(data.has(key), false)
  entry.onConfirmedSession('regular')
  assert.equal(data.get(key), '1')
  assert.equal(createWelcomeEntry(storage).anonymousScreen('launch'), 'login')
  assert.equal(entry.anonymousScreen('demoEnded'), 'welcome')
  assert.equal(entry.anonymousScreen('signedOut'), 'login')
})

test('storage denial preserves in-memory preference after confirmed regular sign-in', () => {
  const entry = createWelcomeEntry(() => { throw Error('storage blocked') })
  entry.onConfirmedSession('publicDemo')
  assert.equal(entry.anonymousScreen('launch'), 'welcome')
  entry.onConfirmedSession('regular')
  assert.equal(entry.anonymousScreen('launch'), 'login')
  assert.equal(entry.anonymousScreen('demoEnded'), 'welcome')
})

test('a failed write falls back to memory even if storage reads succeed', () => {
  const entry = createWelcomeEntry(() => ({getItem: () => null, setItem: () => {throw Error('quota')}}))
  entry.onConfirmedSession('regular')
  assert.equal(entry.anonymousScreen('launch'), 'login')
})

test('controller confirms anonymous launch, regular logout and demo logout separately', async () => {
  const {data, storage} = storageFixture()
  const old = Object.getOwnPropertyDescriptor(globalThis, 'window')
  Object.defineProperty(globalThis, 'window', { configurable: true, value: {localStorage: storage()} })
  try {
    let session = null
    const userId = '10000000-1111-4222-8333-000000000001'
    const deviceId = '70000000-1111-4222-8333-000000000005'
    const api = {session: async () => session, refreshCsrf: async () => {}, clearCsrf() {}, logout: async () => {session=null}, loginPublicDemo: async () => {session={userId, tier:'TEST', publicDemoDeviceId:deviceId}}}
    const controller = new AuthController(api, Date.now, () => {}, undefined, undefined, async () => deviceId)
    assert.equal(controller.getSnapshot().status, 'checking')
    await controller.start()
    assert.equal(controller.getSnapshot().anonymousEntry.screen, 'welcome')
    await controller.loginPublicDemo()
    assert.equal(controller.getSnapshot().status, 'authenticated')
    assert.equal(data.has(key), false)
    await controller.logout()
    assert.equal(controller.getSnapshot().anonymousEntry.screen, 'welcome')
    session={userId}
    await controller.restore()
    assert.equal(data.get(key), '1')
    await controller.logout()
    assert.equal(controller.getSnapshot().anonymousEntry.screen, 'login')
    await controller.loginPublicDemo()
    await controller.logout()
    assert.equal(controller.getSnapshot().anonymousEntry.screen, 'welcome')
    assert.equal(data.get(key),'1')
    session={userId}
    await controller.restore()
    session=null
    await controller.restore()
    assert.equal(controller.getSnapshot().anonymousEntry.screen, 'login')
    assert.equal(data.get(key),'1')
  } finally {
    if(old) Object.defineProperty(globalThis,'window',old)
    else delete globalThis.window
  }
})

