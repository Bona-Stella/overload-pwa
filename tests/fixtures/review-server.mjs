import { createServer } from 'node:http'
import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import react from '@vitejs/plugin-react'
import { build } from 'vite'

// Scope only these modules' storage references to the Preview build. Keep the actual
// generation checks and preference hooks, including their normal behavior in other fixtures.
const reviewPreferences = {
  name: 'review-record-storage',
  transform(code, id) {
    if (!id.endsWith('/weekly-muscle-preferences.ts') && !id.endsWith('/workout-generation.ts')) return
    const source = resolve('tests/fixtures/review/record-storage.ts').replaceAll('\\', '/')
    return 'import { recordStorage } from ' + JSON.stringify(source) + '\n' + code.replace(/\blocalStorage\b/g, 'recordStorage()')
  },
}

export function reviewFixtureEntry(entry = '/tests/fixtures/review/main.tsx') {
  return {
    name: 'overload-review-fixture-entry',
    transformIndexHtml: { order: 'pre', handler(html) {
      const document = html.replace('/src/main.tsx', entry)
      // Isolated preview entries do not mount the authenticated app's startup flow.
      return entry.startsWith('/tests/fixtures/') ? document
        .replace(/<div id="startup-splash"[^>]*>[\s\S]*?<\/div>/, '')
        .replace('<div id="root" inert>', '<div id="root">') : document
    } },
  }
}

/** Previews get their version from package.json, as the product build does in scripts/pwa-build.ts. */
const readAppVersion = async () => JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8')).version

export async function buildReviewHtml(outDir, pages) {
  const root = resolve('scripts/review')
  const previewVersion = await readAppVersion()
  return build({ configFile: false, envDir: false, root, publicDir: false, plugins: [react(), reviewPreferences, {
    name: 'overload-preview-version', transformIndexHtml: () => [{ tag: 'meta', attrs: { name: 'overload-preview-release', content: `v${previewVersion}` }, injectTo: 'head' }],
  }],
    define: { __OVERLOAD_APP_VERSION__: JSON.stringify(previewVersion),
      // A sample address keeps the email fallback visible without the real recipient.
      'import.meta.env.VITE_SUPPORT_EMAIL': JSON.stringify('support@overload.example') },
    build: { outDir, emptyOutDir: false, assetsDir: 'review-assets',
      rolldownOptions: { input: pages.map(page => resolve(root, page)) } },
  })
}

const bundles = new Map()
const types = {
  html: 'text/html; charset=utf-8', js: 'text/javascript', css: 'text/css', png: 'image/png',
  svg: 'image/svg+xml', ico: 'image/x-icon', mp4: 'video/mp4', woff2: 'font/woff2', webmanifest: 'application/manifest+json',
}

export async function createReviewFixtureServer(entry, { plugins = [], extraHtml = [] } = {}) {
  const compile = async () => build({
    configFile: false, envDir: false, publicDir: false, logLevel: 'error',
    define: { __OVERLOAD_APP_VERSION__: JSON.stringify(await readAppVersion()) },
    plugins: [react(), reviewPreferences, reviewFixtureEntry(entry), ...plugins],
    build: {
      write: false, minify: false, cssMinify: false,
      rolldownOptions: { input: ['index.html', ...(entry ? [] : ['scripts/review/common-ui-preview.html']), ...extraHtml] },
    },
  }).then(result => new Map(result.output.map(file => ['/' + file.fileName, file.type === 'chunk' ? file.code : file.source])))
  // Only default inputs are shared; custom plugins and HTML can change the bundle for the same entry.
  const cacheable = plugins.length === 0 && extraHtml.length === 0
  if (cacheable && !bundles.has(entry)) bundles.set(entry, compile())
  const assets = await (cacheable ? bundles.get(entry) : compile())
  const httpServer = createServer(async (request, response) => {
    const path = new URL(request.url ?? '/', 'http://localhost').pathname
    let resolved = path === '/common-ui-preview.html' && assets.has('/scripts/review/common-ui-preview.html')
      ? '/scripts/review/common-ui-preview.html' : path
    let body = assets.get(resolved)
    if (body === undefined && (/^\/icons\/official-v\d+\/[\w.-]+\.(?:png|ico)$/.test(path)
      || path === '/manifest.webmanifest'
      || path === '/otp-login-preview.html')) {
      body = await readFile(path === '/otp-login-preview.html' ? 'scripts/review' + path : 'public' + path).catch(() => undefined)
    }
    if (body === undefined && /^\/docs\/product\/assets\/exercise-icons\/[\w.-]+\.(?:png|svg)$/.test(path)) {
      body = await readFile(path.slice(1)).catch(() => undefined)
    }
    if (body === undefined && !/^\/(api|oauth2|__review)(\/|$)/.test(path) && (path.endsWith('.html') || !path.includes('.'))) {
      resolved = '/index.html'
      body = assets.get(resolved)
    }
    if (body === undefined) return response.writeHead(404).end()
    const type = types[resolved.split('.').at(-1)] ?? 'application/octet-stream'
    if (type === 'video/mp4' && typeof request.headers.range === 'string') {
      const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range)
      const start = Number(range?.[1]), end = Math.min(range?.[2] ? Number(range[2]) : body.length - 1, body.length - 1)
      if (!range || start > end) return response.writeHead(416, { 'Content-Range': 'bytes */' + body.length }).end()
      return response.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${body.length}`,
        'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 }).end(body.subarray(start, end + 1))
    }
    response.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body)
  })
  return { httpServer, listen: () => new Promise((resolve, reject) => {
    httpServer.once('error', reject)
    httpServer.listen(0, '127.0.0.1', resolve)
  }), close: () => new Promise(resolve => httpServer.close(resolve)) }
}
