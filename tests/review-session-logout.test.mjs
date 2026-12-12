import assert from 'node:assert/strict'
import { test } from 'node:test'
import { logoutReviewBrowser } from './fixtures/review-session-logout.mjs'

function browser({ openDialog = false, confirmation = 'ready', sessionStatus = 401 } = {}) {
  const actions = []
  return {
    actions,
    async evaluate(expression) {
      if (expression === '!!document.querySelector("dialog[open]")') return openDialog
      if (expression.includes('section[aria-label')) return true
      if (expression.includes('로그아웃할까요?')) return confirmation
      return false
    },
    async click(label, scope) { actions.push({ label, scope }) },
    async api(method, path) {
      actions.push({ method, path })
      return { status: sessionStatus }
    },
    async waitFor(check, label) {
      const result = await check()
      if (!result) throw Error('Not confirmed: ' + label)
      return result
    },
  }
}

test('review cleanup uses the current-browser logout and requires the server to reject authentication', async () => {
  const driver = browser()
  await logoutReviewBrowser(driver)
  assert.deepEqual(driver.actions, [
    { label: '로그아웃', scope: 'section[aria-label="설정"]:not([hidden])' },
    { label: '로그아웃', scope: 'dialog[open]' },
    { method: 'GET', path: '/api/v1/auth/session' },
  ])
  await assert.rejects(logoutReviewBrowser(browser({ sessionStatus: 200 })), /server-confirmed/)
})

test('review cleanup does not submit a protected or already open confirmation', async () => {
  const protectedBrowser = browser({ confirmation: 'protected' })
  await assert.rejects(logoutReviewBrowser(protectedBrowser), /pending workout data/)
  assert.equal(protectedBrowser.actions.length, 1)
  const confirmation = browser({ openDialog: true })
  await assert.rejects(logoutReviewBrowser(confirmation), /another confirmation is open/)
  assert.deepEqual(confirmation.actions, [])
})
