import react from '@vitejs/plugin-react'
import { BlockList } from 'node:net'
import { networkInterfaces } from 'node:os'
import { createLogger, defineConfig, loadEnv } from 'vite'
import type { ConfigEnv, Plugin, ProxyOptions, UserConfig } from 'vite'
import { appShell } from './scripts/pwa-build.ts'
import { reviewTrace } from './scripts/catalog-review-trace.ts'
import { refreshIcon } from './src/components/icons/refresh.ts'

function settingsReloadIcon(): Plugin {
  const { path, width, strokeWidth, lineCap, lineJoin, viewBox = 24 } = refreshIcon
  return {
    name: 'overload-settings-reload-icon',
    transformIndexHtml: html => html.replace('<!-- settings-reload-icon -->',
      `<svg width="${width}" height="${width}" viewBox="0 0 ${viewBox} ${viewBox}" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" stroke-linecap="${lineCap}" stroke-linejoin="${lineJoin}" aria-hidden="true" data-feedback-icon="syncing" data-feedback-spinning><path d="${path}"/></svg>`),
  }
}

function reviewAccess(lanIp: string | undefined, hasBackend: boolean): Plugin {
  const addresses = new BlockList()
  addresses.addSubnet('127.0.0.0', 8, 'ipv4')
  if (lanIp) {
    const lan = Object.values(networkInterfaces()).flat().find(item => item?.family === 'IPv4' && item.address === lanIp)
    if (!lan?.cidr || !/^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(lanIp)) throw new Error('Select a private local IPv4 address for UI review')
    addresses.addSubnet(lanIp, Number(lan.cidr.split('/')[1]), 'ipv4')
  }
  return {
    name: 'overload-review-access',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const address = req.socket.remoteAddress?.replace(/^::ffff:/, '')
        if (!address || !addresses.check(address, 'ipv4')) { res.writeHead(403).end(); return }
        const path = new URL(req.url ?? '/', 'http://localhost').pathname
        if (/^\/(tests|__review|routine-preview|rest-audio-preview|common-ui-preview|auth-preview|ui-foundation|demo)(\/|$)/.test(path)) {
          res.writeHead(404).end(); return
        }
        if (!hasBackend && /^\/(api|oauth2)(\/|$)/.test(path)) {
          res.writeHead(503, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }).end('{"code":"REVIEW_API_UNAVAILABLE"}')
          return
        }
        next()
      })
    },
  }
}

export function overloadViteConfig({ command, mode, isPreview }: ConfigEnv, version?: string): UserConfig {
  const review = command === 'serve' && mode === 'ui-review' && !isPreview
  const lanIp = review ? process.env.OVERLOAD_REVIEW_LAN_IP : undefined
  // The LAN review app only connects to a backend selected explicitly by its operator.
  const target = process.env.OVERLOAD_DEV_API_TARGET
    ?? (review ? undefined : loadEnv(mode, process.cwd(), 'OVERLOAD_').OVERLOAD_DEV_API_TARGET ?? 'http://127.0.0.1:8080')
  if (target && !/^http:\/\/(127\.0\.0\.1|localhost):\d{1,5}$/.test(target)) throw new Error('Development proxy requires an explicit loopback HTTP target')
  const traceFile = isPreview && process.env.OVERLOAD_CATALOG_REVIEW_LOG
  const trace = traceFile ? reviewTrace(traceFile, 'pwa-proxy') : undefined
  const logger = trace ? createLogger() : undefined
  if (logger) {
    const logError = logger.error.bind(logger)
    logger.error = (message, options) => {
      if (!message.includes('http proxy error:')) logError(message, options)
    }
  }
  const options: ProxyOptions = { target, configure: trace && (proxy => {
    proxy.on('error', (error, req) => trace.failure('spring_connect_error', error, req))
    proxy.on('proxyRes', (upstream, req) => upstream.on('error', error => trace.failure('spring_response_error', error, req)))
  }) }
  const previewTrace: Plugin = { name: 'overload-catalog-review-trace', configurePreviewServer(server) {
    server.middlewares.use((req, res, next) => { trace?.observe(req, res, server.config.preview.port === 4175); next() })
    server.httpServer.once('listening', () => trace?.write('listening', { port: server.config.preview.port }))
    server.httpServer.once('close', () => trace?.write('closed'))
    process.once('exit', code => trace?.write('process_exit', { code }))
  } }
  const proxy = target ? {
    '/api': options,
    '/oauth2/authorization/google': options,
    '/oauth2/contact/google': options,
    '/oauth2/link/google': options,
  } : undefined
  return {
    customLogger: logger,
    define: { __OVERLOAD_DELOAD_MOTION_REVIEW__: false },
    plugins: [react(), settingsReloadIcon(), appShell(version), ...(review ? [reviewAccess(lanIp, !!target)] : []), ...(trace ? [previewTrace] : [])],
    ...(review ? { cacheDir: 'node_modules/.vite-ui-review' } : {}),
    server: {
      host: review ? (lanIp ? '0.0.0.0' : '127.0.0.1') : true,
      port: review ? 4173 : 3000,
      strictPort: true,
      proxy,
      // The review client must not reload when a development socket reconnects.
      ...(review ? {
        hmr: false,
        ws: false,
        fs: {
          deny: [
            // Preserve Vite's default deny patterns for the LAN review server.
            '.env', '.env.*', '*.{crt,pem,key,p12,pfx,cer,der}', '.npmrc', '.yarnrc.yml', '**/.git/**',
            '**/tests/**', '**/logs/**', '**/.local-backups/**',
          ],
        },
        watch: { ignored: ['**/logs/**'] },
      } : {}),
    },
  }
}

export default defineConfig(config => overloadViteConfig(config))
