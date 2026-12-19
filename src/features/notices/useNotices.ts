import { useCallback, useEffect, useRef, useState } from 'react'
import { AuthApi, AuthError } from '../auth/api.ts'
import type { Notice } from './contract.ts'
import { isUnreadImportantNotice } from './contract.ts'
import { demoNoticeRead, markDemoNoticeRead, demoNoticePrefix } from './demo-reads.ts'

export function useNotices(owner: string | null, demo: boolean) {
  const [api] = useState(() => new AuthApi())
  const [list, setList] = useState<{ owner: string; items: Notice[] } | null>(null)
  const refreshedAt = useRef(0)
  const refreshFlight = useRef<AbortController | null>(null)

  const load = useCallback(async (signal: AbortSignal) => {
    if (!owner) throw new AuthError('AUTHENTICATION_REQUIRED', 401)
    const result = await api.noticeList(owner, signal)
    return demo ? result.map(notice => ({ ...notice, read: demoNoticeRead(notice) })) : result
  }, [api, demo, owner])

  const publish = useCallback((items: Notice[]) => {
    if (!owner) return
    refreshedAt.current = Date.now()
    setList({ owner, items })
  }, [owner])

  const refresh = useCallback(() => {
    if (!owner || refreshFlight.current) return
    const abort = new AbortController()
    refreshedAt.current = Date.now()
    refreshFlight.current = abort
    void load(abort.signal).then(items => {
      if (!abort.signal.aborted) publish(items)
    }).catch(error => {
      if (!abort.signal.aborted && error instanceof AuthError && (error.status === 401 || error.status === 403)) {
        setList(current => current?.owner === owner ? null : current)
      }
    }).finally(() => { if (refreshFlight.current === abort) refreshFlight.current = null })
  }, [load, owner, publish])

  useEffect(() => {
    refreshedAt.current = 0
    if (!owner) return
    refresh()
    const onReturn = () => {
      if (document.visibilityState === 'visible' && Date.now() - refreshedAt.current >= 30_000) refresh()
    }
    const syncDemo = (event: StorageEvent) => {
      if (demo && (!event.key || event.key.startsWith(demoNoticePrefix))) {
        setList(current => current?.owner === owner
          ? { ...current, items: current.items.map(notice => ({ ...notice, read: demoNoticeRead(notice) })) }
          : current)
      }
    }
    window.addEventListener('focus', onReturn)
    window.addEventListener('online', onReturn)
    document.addEventListener('visibilitychange', onReturn)
    window.addEventListener('storage', syncDemo)
    return () => {
      refreshFlight.current?.abort()
      refreshFlight.current = null
      window.removeEventListener('focus', onReturn)
      window.removeEventListener('online', onReturn)
      document.removeEventListener('visibilitychange', onReturn)
      window.removeEventListener('storage', syncDemo)
    }
  }, [demo, owner, refresh])

  const markRead = useCallback(async (notice: Notice, signal: AbortSignal) => {
    if (!owner) return
    try {
      if (demo) markDemoNoticeRead(notice)
      else await api.markNoticeRead(owner, notice.id, notice.revision, signal)
    } catch (error) {
      if (!signal.aborted) {
        refreshFlight.current?.abort()
        refreshFlight.current = null
        refresh()
      }
      throw error
    }
    if (signal.aborted) return
    refreshFlight.current?.abort()
    refreshFlight.current = null
    setList(current => current?.owner === owner ? {
      ...current, items: current.items.map(item => item.id === notice.id && item.revision === notice.revision
        ? { ...item, read: true } : item),
    } : current)
  }, [api, demo, owner, refresh])

  const detail = useCallback((id: string, signal: AbortSignal) => {
    if (!owner) throw new AuthError('AUTHENTICATION_REQUIRED', 401)
    return api.noticeDetail(owner, id, signal)
  }, [api, owner])
  const items = owner && list?.owner === owner ? list.items : null
  return { items, load, publish, refresh, markRead, detail,
    unread: items?.some(isUnreadImportantNotice) ?? false }
}
