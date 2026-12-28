import { resolve } from 'node:path'
import { defineConfig } from 'vite'
import { overloadViteConfig } from '../../vite.config.ts'

export default defineConfig(config => {
  if (config.command !== 'build') throw Error('Isolated build only')
  return {
    ...overloadViteConfig(config),
    envDir: false,
    resolve: { alias: [{ find: '../guides/entry.ts', replacement: resolve('src/features/guides/useGuides.tsx') }] },
    build: { outDir: 'logs/guide-integration', manifest: true },
  }
})
