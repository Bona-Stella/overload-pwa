import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

export async function closeChromium(browser, profile, closed) {
  if (browser.exitCode !== null || browser.signalCode !== null) return closed
  let socket
  try {
    const [port, endpoint] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8')).trim().split(/\r?\n/)
    if (!/^\d+$/.test(port) || !endpoint?.startsWith('/devtools/browser/')) throw Error('Missing Chromium endpoint')
    socket = new WebSocket('ws://127.0.0.1:' + port + endpoint)
    await new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(Error('Chromium close did not connect')), 1000)
      socket.addEventListener('open', () => {
        clearTimeout(timer)
        socket.send(JSON.stringify({ id: 1, method: 'Browser.close' }))
        resolve()
      }, { once: true })
      socket.addEventListener('error', () => {
        clearTimeout(timer)
        reject(Error('Chromium close could not connect'))
      }, { once: true })
    })
    await Promise.race([closed, delay(3000, undefined, { ref: false })])
  } catch {
    // The fixture may have exited before opening DevTools.
  } finally {
    socket?.close()
    if (browser.exitCode === null && browser.signalCode === null) browser.kill()
    await closed
  }
}
