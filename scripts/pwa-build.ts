import { createHash } from 'node:crypto'
import { readFile, readdir, rm, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import type { Plugin } from 'vite'

/** Cache only the exact public bytes produced by this build, never runtime responses. */
export function appShell(): Plugin {
  let directory = ''
  let release: string | undefined
  return {
    name: 'overload-static-shell', apply: 'build',
    configResolved(config) {
      if (config.base !== '/') throw new Error('PWA deployment requires root scope')
      directory = resolve(config.root, config.build.outDir)
      const configured = config.env.VITE_OVERLOAD_RELEASE_VERSION
      if (configured && !/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(configured)) throw new Error('Use a release version such as 1.0.3')
      release = configured ? `v${configured}` : undefined
    },
    transformIndexHtml() {
      return release ? [{ tag: 'meta', attrs: { name: 'overload-release', content: release }, injectTo: 'head' }] : []
    },
    async closeBundle() {
      const paths = ['index.html', 'manifest.webmanifest', 'favicon.svg', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png', 'icons/apple-touch-icon.png']
      const html = await readFile(resolve(directory, 'index.html'), 'utf8')
      for (const match of html.matchAll(/rel="apple-touch-startup-image" href="\/(startup\/onyx-\d+x\d+\.png)"/g)) paths.push(match[1])
      for (const name of await readdir(resolve(directory, 'assets'))) {
        if (!/\.(js|css|woff2?|svg|png)$/.test(name)) throw new Error('Review new app-shell asset type: ' + name)
        paths.push('assets/' + name)
      }
      const assets = await Promise.all(paths.sort().map(async path => ({ path: '/' + path, sha256: createHash('sha256').update(await readFile(resolve(directory, path))).digest('hex') })))
      const id = createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0, 24)
      const releasePath = resolve(directory, 'release.json')
      if (release) {
        const appFiles = [...html.matchAll(/(?:src|href)="(\/assets\/[^" ]+\.(?:js|css))"/g)].map(match => match[1])
        if (!appFiles.some(path => path.endsWith('.js'))) throw new Error('Release metadata requires a built app entry')
        await writeFile(releasePath, JSON.stringify({ version: release, appFiles }))
      } else await rm(releasePath, { force: true })
      const template = await readFile(new URL('../src/pwa/worker.js', import.meta.url), 'utf8')
      await writeFile(resolve(directory, 'sw.js'), template.replace('__SHELL_CONFIG__', JSON.stringify({ id, assets })))
    },
  }
}
