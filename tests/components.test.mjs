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
const { SettingsMain } = await import('../src/features/settings/SettingsMain.tsx')
const { WeightInput } = await import('../src/components/WeightInput.tsx')
const { RepsInput } = await import('../src/components/RepsInput.tsx')
const noop = () => {}
const html = (Component, props) => renderToStaticMarkup(React.createElement(Component, props))

test('settings main starts with the account summary and keeps unsupported actions disabled', () => {
  const markup = html(SettingsMain, { accountLoading: true, onAccount: noop, onRest: noop, onCatalog: noop, onLogout: noop })
  assert.match(markup, /내 계정.*로그인 방식.*로그인된 기기.*운동 설정.*앱 관리.*루틴 관리.*계정 및 데이터 삭제/s)
  assert.doesNotMatch(markup, /이메일 확인 불가|조회 미지원|data-skeleton/)
  assert.doesNotMatch(markup, /<h[1-6]>/)
  const buttons = markup.match(/<button\b[^>]*>[\s\S]*?<\/button>/g)
  for (const title of ['휴식 타이머 알림', '디로딩 설정', '루틴 가져오기', '루틴 내보내기', '전체 운동 데이터 초기화', '회원 탈퇴']) {
    const button = buttons.find(b => b.includes(title))
    assert.match(button, /disabled/); assert.match(button, /미구현/)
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

test('shared weight control exposes direct decimal input and non-submit step buttons with zero and invalid boundaries', () => {
  const markup = html(WeightInput, { label: '중량', value: '61.3', onChange: noop })
  assert.match(markup, /inputMode="decimal"/i)
  assert.match(markup, /중량 직접 입력/)
  assert.match(markup, /<input aria-label="중량"/)
  assert.match(markup, /value="61\.3"/)
  assert.match(markup, /type="button"[^>]*aria-label="중량 2.5kg 감소"/)
  assert.match(markup, /중량 2.5kg 증가/)
  assert.match(markup, /−2\.5/)
  assert.match(markup, /\+2\.5/)
  const zero = html(WeightInput, { label: '중량', value: '0', onChange: noop })
  assert.match(zero, /aria-label="중량 2.5kg 감소" disabled=""/)
  const blank = html(WeightInput, { label: '중량', value: '', onChange: noop })
  assert.equal([...blank.matchAll(/ disabled=""/g)].length, 2)
})

test('per-set reps control provides named numeric direct input, draft-only step buttons and disabled completed values', () => {
  const render = (value, disabled = false) => html(RepsInput, { ordinal: 2, value, disabled, onChange: noop })
  const markup = render('11')
  assert.match(markup, /type="text" inputMode="numeric" aria-label="2세트 이번 반복 횟수"/)
  assert.match(markup, /type="button"[^>]*aria-label="2세트 1회 감소"/)
  assert.match(markup, /2세트 1회 증가/)
  assert.match(markup, /value="11"/)
  assert.doesNotMatch(markup, /disabled/)
  assert.match(render('1'), /aria-label="2세트 1회 감소" disabled=""/)
  assert.match(render(String(Number.MAX_SAFE_INTEGER)), /aria-label="2세트 1회 증가" disabled=""/)
  for (const value of ['', '.', '0', '-1', '1.5', '9007199254740992']) assert.equal([...render(value).matchAll(/ disabled=""/g)].length, 2)
  assert.equal([...render('11', true).matchAll(/ disabled=""/g)].length, 3)
})
