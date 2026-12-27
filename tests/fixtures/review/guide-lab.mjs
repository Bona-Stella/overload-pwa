// Loopback only. No Preview storage transform, server proxy, API fixtures or credentials.
import { build, loadConfigFromFile, preview } from 'vite'
import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { reviewFixtureEntry } from '../review-server.mjs'

const [mode = 'serve', destination, entry] = process.argv.slice(2)
if (!['serve', 'build', 'study'].includes(mode) || mode !== 'serve' && !destination) throw Error('Use serve or build/study <new directory>')
const outDir = mode === 'serve' ? await mkdtemp(join(tmpdir(), 'guide-lab-')) : destination
const { config } = await loadConfigFromFile({ command: 'build', mode: 'production' })
const graph = {
  name: 'guide-chunk-report',
  async writeBundle(_, bundle) {
    const chunks = Object.values(bundle).filter(item => item.type === 'chunk').map(item => ({
      file: item.fileName, imports: item.imports, lazy: item.dynamicImports,
      css: [...(item.viteMetadata?.importedCss ?? [])],
      modules: Object.entries(item.modules).filter(([, m]) => m.renderedLength)
        .map(([id]) => id.replaceAll('\\', '/').split(process.cwd().replaceAll('\\', '/') + '/').at(-1)),
    }))
    await writeFile(join(outDir, 'chunks.json'), JSON.stringify(chunks, null, 2))
  },
}
await build({ ...config, configFile: false, envDir: false,
  plugins: [...config.plugins, graph, ...(mode === 'study' ? [] : [reviewFixtureEntry(entry === 'settings' ? '/tests/fixtures/review/settings-guide-entry.tsx' : '/tests/fixtures/review/guide-entry.tsx')])],
  build: { outDir, emptyOutDir: false, rolldownOptions: mode === 'study'
    ? { input: { index: 'index.html', guide: 'src/features/guides/GuideRun.tsx' }, preserveEntrySignatures: 'strict' } : {} },
})
if (mode === 'serve') {
  const server = await preview({ configFile: false, build: { outDir }, preview: { host: '127.0.0.1', port: 4293, strictPort: true } })
  server.printUrls()
  process.once('SIGINT', async () => { await server.close(); await rm(outDir, { recursive: true, force: true }) })
}
