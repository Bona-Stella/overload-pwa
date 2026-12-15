import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'
import { loadEnv } from 'vite'
import type { Plugin } from 'vite'
import { isAppVersion } from '../src/pwa/version-policy.ts'
import { releaseHistory } from '../src/pwa/release-notes.ts'
import { workoutResumeFormat } from '../src/pwa/update-write-lock.ts'

/** Cache only the exact public bytes produced by this build, never runtime responses. */
export function appShell(version = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version as string,
  diagnostics = process.env.OVERLOAD_BUILD_CLIENT_DIAGNOSTICS === 'true'): Plugin {
  let directory = ''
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
    async closeBundle() {
      if (!directory) return
      const manifest = JSON.parse(await readFile(resolve(directory, 'manifest.webmanifest'), 'utf8')) as { icons: { src: string }[] }
      const paths = ['index.html', 'manifest.webmanifest', ...manifest.icons.map(({ src }) => src.slice(1))]
      const html = await readFile(resolve(directory, 'index.html'), 'utf8')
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
      await writeFile(resolve(directory, 'sw.js'), template.replace('__SHELL_CONFIG__', JSON.stringify({ id, version, assets, workoutResumeFormat })))
    },
  }
}
