import assert from 'node:assert/strict'

export async function logoutReviewBrowser(driver) {
  const dialog = 'dialog[open]'
  const settings = 'section[aria-label="설정"]:not([hidden])'
  if (await driver.evaluate('!!document.querySelector("dialog[open]")')) {
    throw Error('Review session retained: another confirmation is open')
  }
  if (!await driver.evaluate(`!!document.querySelector(${JSON.stringify(settings)})`)) {
    // Records and other subpages have no bottom navigation. Home always does, and local work stays protected there.
    if (!await driver.evaluate(`!!document.querySelector('nav [data-tab="settings"]')?.checkVisibility()`)) {
      await driver.evaluate("history.replaceState(null, '', '/'); location.reload()")
    }
    await driver.click('설정', 'nav')
  }
  await driver.click('로그아웃', settings)
  const ready = await driver.waitFor(() => driver.evaluate(`(() => {
    const dialog = document.querySelector('dialog[open]')
    if (!dialog?.innerText.includes('로그아웃할까요?')) return null
    if (dialog.innerText.includes('로컬 유지 후 로그아웃') || dialog.innerText.includes('모든 기기에서 로그아웃해요')
      || dialog.innerText.includes('모든 로그인 세션에서 로그아웃해요') || dialog.querySelector('[role="alert"]')) return 'protected'
    return [...dialog.querySelectorAll('button')].some(button => button.textContent.trim() === '로그아웃' && !button.disabled)
      ? 'ready' : null
  })()`), 'review logout confirmation')
  if (ready !== 'ready') throw Error('Review session retained: pending workout data or logout protection')
  await driver.click('로그아웃', dialog)
  await driver.waitFor(async () => {
    const status = await driver.api('GET', '/api/v1/auth/session')
    if (status.status === 401) return true
    assert.equal(status.status, 200, 'Review logout confirmation could not reach the authenticated service')
    if (await driver.evaluate(`!!document.querySelector('dialog[open] [role="alert"]')`)) {
      throw Error('Review session retained: the app reported an unconfirmed logout')
    }
    return false
  }, 'server-confirmed review logout')
}
