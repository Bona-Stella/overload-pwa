import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

const version = JSON.parse(readFileSync('package.json', 'utf8')).version
const release = JSON.parse(readFileSync('dist/release.json', 'utf8'))
const worker = readFileSync('dist/sw.js', 'utf8')
const shell = JSON.parse(worker.match(/^const shell = (\{.*\});?$/m)?.[1] ?? '')
assert.equal(release.version, version)
assert.equal(shell.version, version)
assert.equal(release.id, shell.id)
assert.deepEqual(release.appFiles, shell.appFiles)
for (const asset of shell.assets) {
  assert.ok(asset.path.startsWith('/') && !asset.path.includes('..'))
  const path = resolve('dist', asset.path.slice(1))
  assert.equal(createHash('sha256').update(readFileSync(path)).digest('hex'), asset.sha256, asset.path)
}
console.log(`PWA ${version} / Worker ${shell.id} / ${shell.assets.length} verified assets`)
