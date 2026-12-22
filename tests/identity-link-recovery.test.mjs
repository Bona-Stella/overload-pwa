import assert from 'node:assert/strict'
import { test } from 'node:test'
import { AuthController } from '../src/features/auth/controller.ts'

test('a pending Google signup never establishes a session on its own, and cancellation clears the intent', async () => {
  const signup = { attemptId:'fixture', link:true, maskedEmail:'a•••@e•••.test' }
  const calls=[]
  const api = {
    refreshCsrf:async()=>{}, session:async()=>null, googleSignup:async()=>signup,
    requestOtp:async(_,intent)=>{ calls.push(intent);return {challengeId:'id'} },
    cancelGoogleSignup:async id=>calls.push(id),
  }
  const controller=new AuthController(api)
  await controller.start('signup')
  assert.equal(controller.getSnapshot().status,'anonymous')
  assert.deepEqual(calls,[])
  await Promise.all([controller.requestOtp(''),controller.requestOtp('')])
  await controller.cancelOtp()
  assert.deepEqual(calls,[signup,'fixture'])
  assert.equal(controller.getSnapshot().signup,undefined)
  assert.equal(controller.getSnapshot().challenge,null)
})

test('a completed Google signup cannot return as a pending signup after logout', async () => {
  const signup = { attemptId: 'fixture', link: true, maskedEmail: 'a•••@e•••.test' }
  let session = null
  const api = {
    refreshCsrf: async () => {}, session: async () => session, googleSignup: async () => signup,
    requestOtp: async () => ({ challengeId: 'id' }),
    verifyOtp: async () => { session = { userId: 'member', tier: 'FREE' } },
    logout: async () => { session = null },
  }
  const controller = new AuthController(api, undefined, undefined, undefined, undefined, async () => 'device')
  await controller.start('signup')
  await controller.requestOtp('')
  await controller.verifyOtp('123456')
  assert.equal(controller.getSnapshot().status, 'authenticated')
  assert.equal(controller.getSnapshot().signup, undefined)
  await controller.logout()
  assert.equal(controller.getSnapshot().status, 'anonymous')
  assert.equal(controller.getSnapshot().signup, undefined)
})
