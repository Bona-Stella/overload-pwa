import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { build, loadEnv } from 'vite'
import type { Plugin } from 'vite'
import { appRecoveryPath, isAppVersion } from '../src/pwa/version-policy.ts'
import { releaseHistory } from '../src/pwa/release-notes.ts'
import { workoutDatabaseVersion, workoutResumeFormat } from '../src/pwa/update-write-lock.ts'

const bundledAssets = [
  { name: 'Lucide icons', license: 'ISC / MIT', file: 'Lucide-LICENSE.txt' },
  { name: 'Pretendard Variable', version: '1.3.9', license: 'OFL-1.1', file: 'Pretendard-OFL.txt' },
  { name: 'Google Sans', license: 'OFL-1.1', file: 'Google-Sans-OFL.txt' },
]
const licenseCatalogPath = 'licenses/catalog.json'

/** Cache only the exact public bytes produced by this build, never runtime responses. */
export function appShell(version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version as string,
  diagnostics = process.env.OVERLOAD_BUILD_CLIENT_DIAGNOSTICS === 'true', previewPath?: string): Plugin {
  let directory = ''
  const optional: string[] = []
  if (!isAppVersion(version)) throw new Error('package.json requires a MAJOR.MINOR.PATCH app version')
  return {
    name: 'overload-static-shell',
    config(config, { mode }) {
      const define: Record<string, string> = {
        __OVERLOAD_APP_VERSION__: JSON.stringify(version),
        __OVERLOAD_DIAGNOSTICS_ENABLED__: JSON.stringify(diagnostics),
      }
      if (mode === 'ui-review' && config.envDir === false) {
        // The common review build disables automatic env injection. Import only the public support address.
        const { VITE_SUPPORT_EMAIL } = loadEnv(mode, config.root ?? process.cwd(), 'VITE_SUPPORT_EMAIL')
        define['import.meta.env.VITE_SUPPORT_EMAIL'] = JSON.stringify(VITE_SUPPORT_EMAIL ?? '')
      }
      return { define }
    },
    configResolved(config) {
      if (config.command !== 'build') return
      if (config.base !== '/') throw new Error('PWA deployment requires root scope')
      directory = resolve(config.root, config.build.outDir)
    },
    transformIndexHtml() {
      return [{ tag: 'meta', attrs: { name: 'overload-release', content: `v${version}` }, injectTo: 'head' }]
    },
    async generateBundle(_options, bundle) {
      // Retain every digest. Defer only chunks exclusive to a guide import.
      const examples = new Set(Object.values(bundle).filter(chunk => chunk.type === 'chunk' &&
        /\/features\/guides\/(Home|Routine|Workout|Records)Example\.tsx$/.test(chunk.facadeModuleId?.replaceAll('\\', '/') ?? ''))
        .map(chunk => chunk.fileName))
      if (examples.size) {
        const reachable = (roots: string[], skipExamples: boolean) => {
          const seen = new Set(roots)
          for (const file of seen) {
            const chunk = bundle[file]
            if (chunk?.type !== 'chunk') continue
            for (const dependency of [...chunk.imports, ...chunk.dynamicImports, ...(chunk.viteMetadata?.importedCss ?? [])]) {
              if (!skipExamples || !examples.has(dependency)) seen.add(dependency)
            }
          }
          return seen
        }
        const entries = Object.values(bundle).filter(chunk => chunk.type === 'chunk' && chunk.isEntry).map(chunk => chunk.fileName)
        const essential = reachable(entries, true)
        if (essential.size) for (const name of reachable([...examples], false)) {
          if (!essential.has(name) && name.startsWith('assets/') && /\.(js|css)$/.test(name)) optional.push('/' + name)
        }
      }
      const packageRoots = new Set<string>()
      for (const chunk of Object.values(bundle)) {
        if (chunk.type !== 'chunk') continue
        for (const [module, rendered] of Object.entries(chunk.modules)) {
          const clean = module.replaceAll('\\', '/')
          const marker = '/node_modules/'
          const offset = clean.lastIndexOf(marker)
          if (offset < 0 || !rendered.renderedLength) continue
          const packageParts = clean.slice(offset + marker.length).split('/')
          const name = packageParts.slice(0, packageParts[0].startsWith('@') ? 2 : 1).join('/')
          packageRoots.add(clean.slice(0, offset + marker.length) + name)
        }
      }
      const information = await Promise.all([...packageRoots].sort().map(async root => {
        const { name, version, license } = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'))
        const names = (await readdir(root)).filter(file => /^(?:licen[cs]e|notice|copying)(?:[._-].*)?$/i.test(file)).sort()
        if (!names.length) throw new Error('Missing distributed license for ' + name)
        const documents = await Promise.all(names.map(async file => ({ file, text: await readFile(resolve(root, file), 'utf8') })))
        return { name, version, license: license ?? 'See license text', documents }
      }))
      const assets = await Promise.all(bundledAssets.map(async ({ name, version = null, license, file }) => ({
        name, version, license, documents: [{ file, text: await readFile(new URL('../public/licenses/' + file, import.meta.url), 'utf8') }],
      })))
      this.emitFile({ type: 'asset', fileName: licenseCatalogPath, source: JSON.stringify([...assets, ...information]) })
      this.emitFile({ type: 'asset', fileName: 'licenses/third-party.txt',
        source: ['OVERLOAD third-party notices', bundledAssets.map(({ name, file }) => name + ': ' + file).join('\n'),
          ...information.map(({ name, version, license, documents }) =>
            [name + ' ' + version + ' (' + license + ')', ...documents.map(({ file, text }) => file + '\n' + text)].join('\n\n')),
        ].join('\n\n' + '='.repeat(72) + '\n\n') + '\n' })
    },
    async closeBundle() {
      if (!directory) return
      const manifest = JSON.parse(await readFile(resolve(directory, 'manifest.webmanifest'), 'utf8')) as { icons: { src: string }[] }
      const paths = ['index.html', 'manifest.webmanifest', licenseCatalogPath, ...manifest.icons.map(({ src }) => src.slice(1))]
      const html = await readFile(resolve(directory, 'index.html'), 'utf8')
      // Served directly by the origin even when an older Worker caches / and /index.html.
      await writeFile(resolve(directory, appRecoveryPath.slice(1)), html)
      paths.push(appRecoveryPath.slice(1))
      for (const match of html.matchAll(/<link rel="(?:icon|apple-touch-icon)"[^>]* href="\/(icons\/official-v\d+\/[\w.-]+\.(?:png|ico))"/g)) paths.push(match[1])
      for (const match of html.matchAll(/rel="apple-touch-startup-image" href="\/(startup\/onyx-\d+x\d+\.png)"/g)) paths.push(match[1])
      for (const name of await readdir(resolve(directory, 'assets'))) {
        if (!/\.(js|css|woff2?|svg|png)$/.test(name)) throw new Error('Review new app-shell asset type: ' + name)
        paths.push('assets/' + name)
      }
      const assets = await Promise.all(paths.sort().map(async path => ({ path: '/' + path, sha256: createHash('sha256').update(await readFile(resolve(directory, path))).digest('hex') })))
      const id = createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0, 24)
      const releasePath = resolve(directory, 'release.json')
      const appFiles = [...html.matchAll(/(?:src|href)="(\/assets\/[^" ]+\.(?:js|css))"/g)].map(match => match[1])
      if (!appFiles.some(path => path.endsWith('.js'))) throw new Error('Release metadata requires a built app entry')
      const notes = releaseHistory.find(release => release.version === version)?.notes ?? []
      await writeFile(releasePath, JSON.stringify({ version, id, appFiles, notes }))
      const template = await readFile(new URL('../src/pwa/worker.js', import.meta.url), 'utf8')
      // Bundle the same read-only v4 proof used by the app's version-change transaction.
      const guard = await build({ configFile: false, envDir: false, publicDir: false, logLevel: 'warn',
        build: { write: false, minify: false, lib: { entry: resolve('src/features/workout-online/storage-transition.ts'),
          name: 'workoutStorageTransition', formats: ['iife'], fileName: 'storage-transition' } } })
      if (!Array.isArray(guard) || guard.length !== 1 || !('output' in guard[0])) throw new Error('Missing workout storage transition bundle')
      const chunk = guard[0].output.find(file => file.type === 'chunk')
      if (!chunk) throw new Error('Missing workout storage transition code')
      const shell = { id, version, assets, ...(optional.length && { optional }), appFiles, workoutDatabaseVersion, workoutResumeFormat, previewPath }
      await writeFile(resolve(directory, 'sw.js'), chunk.code + '\n' + template.replace('__SHELL_CONFIG__', JSON.stringify(shell)))
    },
  }
}
