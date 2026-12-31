import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import test from 'node:test'

const page = new URL('../index.html', import.meta.url)
const deploy = new URL('../../overload-server/deploy/production/', import.meta.url)

// HTML parsing turns CRLF into LF before the browser hashes an inline script.
function inlineScriptHashes(html) {
  return [...html.replace(/\r\n?/g, '\n').matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)]
    .filter(([, attributes]) => !/\bsrc=/.test(attributes))
    .map(([, , source]) => `'sha256-${createHash('sha256').update(source).digest('base64')}'`)
}

test('production CSP allows app files and exactly the inline scripts of index.html', {
  skip: !existsSync(deploy) && 'overload-server is not checked out beside this repository',
}, () => {
  const expected = ["'self'", ...inlineScriptHashes(readFileSync(page, 'utf8'))]
  assert.equal(expected.length, 4)
  for (const name of ['Caddyfile.app', 'Caddyfile.images']) {
    const policy = /^\s*Content-Security-Policy "([^"]+)"/m.exec(readFileSync(new URL(name, deploy), 'utf8'))?.[1]
    const sources = policy?.split(';').map(value => value.trim().split(/\s+/)).filter(([directive]) => directive === 'script-src')
    assert.deepEqual(sources, [['script-src', ...expected]], name)
  }
})
