import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { ArrowRight, Bell, BellOff, Check, CheckCheck, RotateCw } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Skeleton } from '../../components/ui/Skeleton'
import { cx } from '../../components/ui/cx'
import { contentRequest, errorMessage, useStudentSession } from '../content/session'
import { formatDateTime } from '../trips/format'

type NotificationItem = {
  id: string
  recipientId: string
  kind: string
  text: string
  link: string | null
  isRead: boolean
  readAt: string | null
  createdAt: string
}

type NotificationListResponse = {
  notifications: NotificationItem[]
  unreadCount: number
  page: number
  hasMore: boolean
}

/**
 * Header bell with an unread badge and a popover list. The panel is positioned against the
 * header row (the wrapper is not `relative`): full width under the header on phones,
 * anchored to the right edge on desktop.
 */
export function NotificationBell({ onNavigate, onOpen }: { onNavigate?: () => void; onOpen?: () => void }) {
  const session = useStudentSession()
  const { pathname } = useLocation()
  const [open, setOpen] = useState(false)
  const [notifications, setNotifications] = useState<NotificationItem[]>([])
  const [unreadCount, setUnreadCount] = useState(0)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState<string | null>(null)
  const [busyAll, setBusyAll] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  const loadNotifications = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const data = await contentRequest<NotificationListResponse>('/notifications')
      setNotifications(data.notifications)
      setUnreadCount(data.unreadCount)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (!session) {
      setOpen(false)
      setNotifications([])
      setUnreadCount(0)
      setError('')
      setLoading(false)
      return
    }
    if (pathname === '/') {
      void loadNotifications()
    }
  }, [session, pathname, loadNotifications])

  // Close on a click or tap outside the bell and its panel.
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  if (!session) return null

  async function handleReadOne(id: string) {
    setBusyId(id)
    setError('')
    try {
      const data = await contentRequest<{ notification: NotificationItem; unreadCount: number }>(`/notifications/${id}/read`, {
        method: 'POST',
      })
      setNotifications((prev) => prev.map((item) => (item.id === id ? data.notification : item)))
      setUnreadCount(data.unreadCount)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusyId(null)
    }
  }

  async function handleReadAll() {
    setBusyAll(true)
    setError('')
    try {
      const data = await contentRequest<{ updatedCount: number; unreadCount: number }>('/notifications/read-all', {
        method: 'POST',
      })
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })))
      setUnreadCount(data.unreadCount)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusyAll(false)
    }
  }

  function handleToggle() {
    const next = !open
    setOpen(next)
    if (next) {
      onOpen?.()
      void loadNotifications()
    }
  }

  return (
    <div
      ref={rootRef}
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          buttonRef.current?.focus()
        }
      }}
    >
      <Button
        ref={buttonRef}
        variant="secondary"
        size="icon"
        aria-label="Bildirimler"
        title="Bildirimler"
        aria-expanded={open}
        aria-controls="notification-panel"
        className={cx('relative', open && 'border-line-strong bg-subtle')}
        onClick={handleToggle}
      >
        <Bell aria-hidden="true" className={cx('origin-top', unreadCount > 0 && 'motion-safe:animate-bell')} />
        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} okunmamış bildirim`}
            className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-danger-solid px-1 text-[0.6875rem] font-bold leading-none text-white ring-2 ring-surface motion-safe:animate-pop"
          >
            {unreadCount > 9 ? '9+' : unreadCount}
          </span>
        )}
      </Button>

      {open && (
        <section
          id="notification-panel"
          aria-label="Bildirim listesi"
          className="absolute inset-x-3 top-full z-50 mt-2 flex max-h-[calc(100dvh-6rem)] flex-col overflow-hidden rounded-card border border-line bg-card shadow-elev-3 motion-safe:animate-menu-in sm:inset-x-auto sm:right-6 sm:w-96 lg:right-8"
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
            <div className="flex items-center gap-2">
              <h2 className="text-title-sm text-ink">Bildirimler</h2>
              {unreadCount > 0 && <span aria-hidden="true" className="rounded-full bg-brand-soft px-2 py-0.5 text-caption font-semibold text-brand-fg">{unreadCount}</span>}
            </div>
            {unreadCount > 0 && (
              <Button variant="ghost" className="min-h-11 px-3 text-xs text-accent" loading={busyAll} onClick={() => { void handleReadAll() }}>
                <CheckCheck aria-hidden="true" />
                Tümünü okundu işaretle
              </Button>
            )}
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-3">
            {loading && <p role="status" className="sr-only">Yükleniyor…</p>}
            {loading && !notifications.length && !error && (
              <div aria-hidden="true" className="space-y-2">
                {[0, 1, 2].map((row) => (
                  <div key={row} className="flex gap-3 rounded-2xl p-3">
                    <Skeleton shape="circle" className="size-9 shrink-0" />
                    <div className="flex-1 space-y-2 pt-1">
                      <Skeleton className="h-3 w-1/3" />
                      <Skeleton className="h-3 w-full" />
                      <Skeleton className="h-3 w-2/3" />
                    </div>
                  </div>
                ))}
              </div>
            )}

            {error && (
              <div className="space-y-3 p-1">
                <Alert variant="error" title="Bildirimler yüklenemedi">{error}</Alert>
                <Button variant="secondary" className="w-full" onClick={() => { void loadNotifications() }}>
                  <RotateCw aria-hidden="true" />
                  Tekrar dene
                </Button>
              </div>
            )}

            {!loading && !error && !notifications.length && (
              <div className="flex flex-col items-center gap-3 px-4 py-8 text-center">
                <span aria-hidden="true" className="grid size-12 place-items-center rounded-2xl bg-subtle text-muted">
                  <BellOff className="size-6" />
                </span>
                <p role="status" className="text-sm text-muted">Henüz bildiriminiz yok.</p>
              </div>
            )}

            {!error && notifications.length > 0 && (
              <ul className="space-y-2">
                {notifications.map((notification) => (
                  <li
                    key={notification.id}
                    className={cx(
                      'relative flex gap-3 rounded-2xl p-3 text-sm transition-colors',
                      notification.isRead ? 'hover:bg-subtle/60' : 'bg-brand-soft ring-1 ring-inset ring-brand-line',
                    )}
                  >
                    <span
                      aria-hidden="true"
                      className={cx(
                        'relative grid size-9 shrink-0 place-items-center rounded-full',
                        notification.isRead ? 'bg-subtle text-muted' : 'bg-card text-accent shadow-elev-1',
                      )}
                    >
                      <Bell className="size-4" />
                      {!notification.isRead && <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full bg-accent ring-2 ring-brand-soft" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-caption text-muted">{formatDateTime(notification.createdAt)}</span>
                        {!notification.isRead && (
                          <span className="rounded-full bg-card px-2 py-0.5 text-[0.6875rem] font-bold uppercase tracking-wide text-accent">Yeni</span>
                        )}
                      </div>
                      <p className={cx('mt-1 whitespace-pre-wrap leading-relaxed', notification.isRead ? 'text-muted' : 'text-ink')}>{notification.text}</p>
                      {(notification.link || !notification.isRead) && (
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-1 gap-y-1">
                          {notification.link && (
                            <Link
                              to={notification.link}
                              className="inline-flex min-h-11 items-center gap-1 rounded-control px-1 text-sm font-semibold text-accent underline-offset-4 hover:underline"
                              onClick={() => {
                                setOpen(false)
                                onNavigate?.()
                              }}
                            >
                              İlgili sayfaya git
                              <ArrowRight aria-hidden="true" className="size-4" />
                            </Link>
                          )}
                          {!notification.isRead && (
                            <Button
                              variant="ghost"
                              className="min-h-11 px-2.5 text-xs text-muted hover:text-ink"
                              loading={busyId === notification.id}
                              disabled={busyAll}
                              onClick={() => { void handleReadOne(notification.id) }}
                            >
                              <Check aria-hidden="true" />
                              Okundu işaretle
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>
      )}
    </div>
  )
}
