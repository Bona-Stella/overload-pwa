import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { registerHooks } from 'node:module'
import { test } from 'node:test'
import ts from 'typescript'
import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'

// Use the existing compiler and React server renderer, without adding a test framework.
registerHooks({
  resolve(specifier, context, nextResolve) {
    try { return nextResolve(specifier, context) }
    catch (error) {
      if (!specifier.startsWith('.')) throw error
      for (const extension of ['.ts', '.tsx']) {
        try { return nextResolve(specifier + extension, context) } catch { /* Try the next existing source extension. */ }
      }
      throw error
    }
  },
  load(url, context, nextLoad) {
    if (url.endsWith('.css')) return { format: 'module', source: 'export default ""', shortCircuit: true }
    if (url.endsWith('.tsx')) {
      const source = readFileSync(fileURLToPath(url), 'utf8').replaceAll('import.meta.env.PROD', 'true')
      return { format: 'module', shortCircuit: true, source: ts.transpileModule(source, {
        compilerOptions: { jsx: ts.JsxEmit.ReactJSX, module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2023 },
      }).outputText }
    }
    return nextLoad(url, context)
  },
})
const { version } = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8'))
globalThis.__OVERLOAD_APP_VERSION__ = version
const { GuideList } = await import('../src/features/settings/GuideSettings.tsx')
const { SettingsMain } = await import('../src/features/settings/SettingsMain.tsx')
const { ReleaseHistory } = await import('../src/features/settings/SupportSettings.tsx')
const noop = () => {}
const html = (Component, props) => renderToStaticMarkup(React.createElement(Component, props))

test('the web guide stays available when in-app guides are blocked', () => {
  for (const reason of [null, '운동 중에는 가이드를 볼 수 없어요.']) {
    const markup = html(GuideList, { reason, onBack: noop })
    const links = markup.match(/<a [^>]*>.*?<\/a>/g)
    assert.equal(links?.length, 1)
    assert.ok(markup.indexOf('운동 기록') < markup.indexOf(links[0]))
    assert.match(links[0], /href="https:\/\/overload\.comma\.my\/guide\/"/)
    assert.match(links[0], /target="_blank" rel="noopener noreferrer"/)
    assert.match(links[0], /상세 사용 가이드.*웹에서 보는 기능별 자세한 설명.*overload\.comma\.my\/guide/)
    assert.doesNotMatch(links[0], /disabled|<br|<button/)
    assert.equal((markup.match(/<button [^>]*disabled/g) ?? []).length, reason ? 4 : 0)
  }
})

test('settings main starts with the account summary and keeps unsupported actions disabled', () => {
  const markup = html(SettingsMain, { accountLoading: true, onAccount: noop, onRest: noop, onCatalog: noop, onLogout: noop })
  assert.match(markup, /내 계정.*로그인 방식.*로그인된 기기.*운동 설정.*앱 관리.*루틴 관리.*계정 및 데이터 삭제/s)
  assert.doesNotMatch(markup, /이메일 확인 불가|조회 미지원|data-skeleton/)
  assert.doesNotMatch(markup, /<h[1-6]>/)
  const buttons = markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
  for (const title of ['휴식 타이머 알림', '디로딩 설정', '루틴 가져오기', '루틴 내보내기', '전체 운동 데이터 초기화', '회원 탈퇴']) {
    const button = buttons.find(b => b.includes(title))
    assert.match(button, /disabled/); assert.match(button, title === '루틴 가져오기' ? /이용 불가/ : /미구현/)
  }
  for (const title of ['내 계정', '세트 사이 휴식', '운동 종목 보기', '로그아웃']) assert.doesNotMatch(buttons.find(b => b.includes(title)), /disabled/)
  assert.match(markup, /aria-label="앱 관리".*앱 설치.*설치 안내.*앱 버전.*버전 확인/s)
  const versionButton = buttons.find(button => button.includes('버전 확인'))
  assert.ok(markup.indexOf('>v' + version + '</small>') < markup.indexOf(versionButton))
  assert.equal(markup.split('>v' + version + '</small>').length, 2)
  assert.doesNotMatch(markup, /최신 버전 미확인|\(최신\)/)
  assert.doesNotMatch(markup, /오프라인 준비/)
  assert.doesNotMatch(markup, /합성 데이터|검토용 예시|r\*\*\*@example/)
})

test('the update history stays readable without entries and marks only the running latest version', () => {
  const release = (version, title) => ({ version, date: '2027-01-02', notes: [{ title, items: [title + ' 내용'] }] })
  const one = [release('0.17.0', '첫 배포')], two = [release('0.17.1', '수정'), ...one]
  assert.match(html(ReleaseHistory, { releases: [], latestVersion: '0.17.0' }), /아직 업데이트 내역이 없어요/)
  assert.match(html(ReleaseHistory, { releases: one, latestVersion: '0.17.0' }), /^<section><h3.*v0\.17\.0.*최신.*2027\.01\.02.*첫 배포 내용.*<\/section>$/s)
  // The app does not call its own entry the latest while a newer version waits, or when its version has no entry.
  for (const latestVersion of [undefined, '0.17.1']) assert.doesNotMatch(html(ReleaseHistory, { releases: one, latestVersion }), /최신/)
  const markup = html(ReleaseHistory, { releases: two, latestVersion: '0.17.1' })
  assert.equal(markup.split('최신').length, 2)
  assert.match(markup, /<section>.*최신.*수정 내용.*<\/section><details>.*v0\.17\.0.*첫 배포 내용.*<\/details>/s)
})

test('settings account summary renders provided identity data and an uppercase email initial', () => {
  const markup = html(SettingsMain, {
    tier: 'PLUS', account: { email: 'a•••@e•••.test', loginMethod: 'google', deviceCount: 2 },
    onAccount: noop, onRest: noop, onRestAlerts: noop, onCatalog: noop, onLogout: noop,
  })
  assert.match(markup, /aria-hidden="true">A<\/span>.*내 계정<\/strong><span[^>]+data-tier="PLUS">PLUS<\/span>.*a•••@e•••\.test.*Google.*2대/s)
  const alerts = markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g).find(b => b.includes('휴식 타이머 알림'))
  assert.doesNotMatch(alerts, /disabled|미구현/)
})

test('connected settings exposes the account and exercise catalog without requesting Health', t => {
  t.mock.method(globalThis, 'fetch', () => { throw new Error('Menu must not request Health') })
  const markup = html(SettingsMain, { onAccount: noop, onRest: noop, onCatalog: noop, onLogout: noop })
  for (const label of ['내 계정', '로그인된 기기', '세트 사이 휴식', '운동 종목 보기', '로그아웃']) assert.ok(markup.includes(label))
  assert.doesNotMatch(markup, /서버 연결 진단|로컬 저장 안내/)
  assert.equal(globalThis.fetch.mock.calls.length, 0)
})
