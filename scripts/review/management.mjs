import { createServer } from 'node:net'
import { once } from 'node:events'

const loopback = '127.0.0.1'

export function isPrivateManagementPath(target) {
  if (/^https?:\/\//i.test(target)) {
    try { target = new URL(target).pathname } catch { return false }
  }
  let path = target.split('?', 1)[0]
  for (let attempt = 0; attempt < 3; attempt++) {
    if (!path.startsWith('/')) return false
    const clean = path.replaceAll('\\', '/').replace(/;[^/]*/g, '').replace(/\/{2,}/g, '/')
    const normalized = new URL('http://path.invalid' + clean).pathname
    if (/^\/(actuator|_ops)(\/|$)/i.test(normalized)) return true
    try {
      const decoded = decodeURIComponent(path)
      if (decoded === path) return false
      path = decoded
    } catch {
      return false
    }
  }
  return false
}

export async function selectManagementPort() {
  const listener = createServer().listen({ host: loopback, port: 0, exclusive: true })
  await once(listener, 'listening')
  const { port } = listener.address()
  await new Promise((resolve, reject) => listener.close(error => error ? reject(error) : resolve()))
  return port
}

export async function managementRead(state, endpoint) {
  if (!/^http:\/\/127\.0\.0\.1:\d{4,5}$/.test(state.managementOrigin) ||
      !/^[0-9a-f]{64}$/.test(state.managementKey) ||
      !/^(health\/(liveness|readiness)|metrics(?:\/[a-zA-Z0-9_.-]{1,120})?)$/.test(endpoint)) {
    throw new Error('A private management listener and supported endpoint are required.')
  }
  const response = await fetch(state.managementOrigin + '/actuator/' + endpoint, {
    redirect: 'error', headers: { 'X-Overload-Management-Key': state.managementKey }, signal: AbortSignal.timeout(5000),
  })
  const type = response.headers.get('content-type') ?? ''
  if (!response.headers.get('cache-control')?.includes('no-store') || !/json(?:;|$)/i.test(type)) {
    throw new Error('Private management response was not an Actuator response.')
  }
  return { endpoint, status: response.status, body: await response.json() }
}
