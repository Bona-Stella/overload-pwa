import { bootstrap, scope, session, start, USER, OTHER } from './workout-online-data.mjs'

export function handoffTransport({ post = [], detail = [] } = {}) {
  const root = '/api/v1/workout-sessions', sessionPath = `${root}/${start.id}`
  const calls = []
  let remote = session({ editorDeviceId: OTHER }), transfers = 0
  const json = (body, status = 200) => Response.json(body, { status })
  const timeout = signal => new Promise((_, reject) => {
    signal.addEventListener('abort', () => reject(signal.reason), { once: true })
  })
  const transport = {
    calls,
    sessionOwner: USER,
    network: true,
    current: () => remote,
    transfers: () => transfers,
    async fetch(path, init) {
      const { method, body, signal, headers } = init
      calls.push({ path, method, body })
      if (!transport.network) throw new TypeError('Network disconnected')
      switch (`${method} ${path}`) {
        case 'GET /api/v1/auth/session':
          return transport.sessionOwner ? json({ userId: transport.sessionOwner, tier: 'FREE' }) : json({}, 401)
        case 'GET /api/v1/auth/csrf': return json({ token: 'handoff-fixture-csrf', headerName: 'X-CSRF-TOKEN' })
        case 'GET /api/v1/routines': return json({ ...scope, routines: bootstrap.routines })
        case 'GET /api/v1/standard-exercises/search-data': return json({ schemaVersion: 1, exercises: bootstrap.exercises })
        case 'GET /api/v1/workout-settings/manufacturers': return json({ ...bootstrap.scope, version: '0', useAll: true, selectedIds: [], lockedIds: [], routineCounts: {} })
        case 'GET /api/v1/manufacturers': return json({ manufacturers: [] })
        case 'GET /api/v1/workout-settings': return json(bootstrap.settings)
        case `GET ${root}/active`: return json({ ...scope, session: remote })
        case `GET ${sessionPath}`: {
          const fault = detail.shift()
          return fault === 'timeout' ? timeout(signal) : typeof fault === 'function' ? fault(remote) : json(remote)
        }
        case `POST ${sessionPath}/takeover`: {
          if (headers['X-CSRF-TOKEN'] !== 'handoff-fixture-csrf' || body === undefined) throw Error('Expected the CSRF-protected takeover body')
          const fault = post.shift()
          if (typeof fault === 'function') return fault(remote)
          if (fault === 'unauthorized') return json({ code: 'AUTHENTICATION_REQUIRED' }, 401)
          if (fault === 'disconnected') { transport.network = false; throw new TypeError('Network disconnected') }
          const request = JSON.parse(body), expected = BigInt(request.expectedWriterEpoch), current = BigInt(remote.writerEpoch)
          if (request.dataGeneration !== scope.dataGeneration) return json({ code: 'DATA_GENERATION_MISMATCH' }, 409)
          if (current === expected) {
            remote = { ...remote, editorDeviceId: request.editorDeviceId, writerEpoch: String(current + 1n), version: String(BigInt(remote.version) + 1n) }
            transfers++
          } else if (current !== expected + 1n || remote.editorDeviceId !== request.editorDeviceId) return json({ code: 'EDITOR_OWNERSHIP_LOST' }, 409)
          if (fault === 'timeout') return timeout(signal)
          if (fault === 'body-timeout') return { status: 200, json: () => timeout(signal) }
          return json(remote)
        }
        default: throw Error(`Unexpected handoff fixture request ${method} ${path}`)
      }
    },
  }
  return transport
}
