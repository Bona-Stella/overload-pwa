import { accessSync, constants, statSync } from 'node:fs'
import { readFile } from 'node:fs/promises'
import { homedir } from 'node:os'
import { join, resolve } from 'node:path'
import { setTimeout as delay } from 'node:timers/promises'

function isExecutable(path) {
  try {
    accessSync(path, constants.X_OK)
    return statSync(path).isFile()
  } catch {
    return false
  }
}

/** Results must not depend on this computer: its animation setting or how fast its sound device opens. */
export const headless = ['--headless', '--force-prefers-no-reduced-motion', '--disable-audio-output']

/** The port Chrome picked for `--remote-debugging-port=0`. A busy computer can need many seconds to start it. */
export async function devtoolsPort(profile) {
  const deadline = Date.now() + 30_000
  while (Date.now() < deadline) {
    const [port] = (await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')
    if (Number(port)) return Number(port)
    await delay(50)
  }
  throw Error('Chrome did not start within 30 seconds')
}

export function chromeExecutable() {
  const override = process.env.OVERLOAD_CHROME_PATH
  if (override) {
    const path = resolve(override)
    if (!isExecutable(path)) throw Error('OVERLOAD_CHROME_PATH must point to an executable Chrome binary')
    return path
  }

  const { ProgramFiles, 'ProgramFiles(x86)': programFilesX86, LOCALAPPDATA } = process.env
  const candidates = {
    darwin: ['/Applications', join(homedir(), 'Applications')]
      .map(directory => join(directory, 'Google Chrome.app', 'Contents', 'MacOS', 'Google Chrome')),
    win32: [ProgramFiles ?? 'C:/Program Files', programFilesX86 ?? 'C:/Program Files (x86)', LOCALAPPDATA]
      .filter(Boolean)
      .map(directory => join(directory, 'Google', 'Chrome', 'Application', 'chrome.exe')),
  }[process.platform] ?? []
  const path = candidates.find(isExecutable)
  if (!path) throw Error('Google Chrome was not found. Install Chrome or set OVERLOAD_CHROME_PATH to its executable.')
  return path
}
