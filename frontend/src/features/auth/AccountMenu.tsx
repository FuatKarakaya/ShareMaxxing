import { useEffect, useRef, useState } from 'react'
import { Link, NavLink } from 'react-router-dom'
import { ChevronDown, LogIn, LogOut, ShieldCheck, SlidersHorizontal, UserRound } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { cx } from '../../components/ui/cx'
import { signOut, useStudentSession } from '../content/session'
import { canModerate, isAdmin, ROLE_LABELS } from './roles'

export function AccountMenu({ onNavigate, onOpen }: { onNavigate?: () => void; onOpen?: () => void }) {
  const session = useStudentSession()
  const [open, setOpen] = useState(false)
  const rootRef = useRef<HTMLDivElement>(null)
  const buttonRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!session) setOpen(false)
  }, [session])

  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [open])

  if (!session) {
    return (
      <NavLink
        to="/giris"
        onClick={onNavigate}
        className={({ isActive }) =>
          cx(
            'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-control px-3 text-sm font-semibold transition-[background-color,border-color,color,box-shadow] duration-150',
            isActive
              ? 'bg-primary text-primary-fg shadow-button'
              : 'border border-line bg-card text-ink shadow-elev-1 hover:border-line-strong hover:bg-subtle',
          )
        }
      >
        <LogIn aria-hidden="true" className="size-4 shrink-0" />
        <span className="max-[419px]:sr-only">Giriş</span>
      </NavLink>
    )
  }

  const closeAndNavigate = () => {
    setOpen(false)
    onNavigate?.()
  }

  return (
    <div
      ref={rootRef}
      className="relative"
      onKeyDown={(event) => {
        if (event.key === 'Escape' && open) {
          setOpen(false)
          buttonRef.current?.focus()
        }
      }}
    >
      <button
        ref={buttonRef}
        type="button"
        aria-label={`Hesap menüsü: ${session.user.displayName}`}
        aria-expanded={open}
        aria-haspopup="menu"
        aria-controls="account-menu-panel"
        onClick={() => {
          const next = !open
          setOpen(next)
          if (next) onOpen?.()
        }}
        className={cx(
          'inline-flex min-h-11 items-center gap-2 rounded-full border border-line bg-card pl-1.5 pr-2.5 text-sm font-semibold text-ink shadow-elev-1 transition-colors hover:border-line-strong hover:bg-subtle',
          open && 'border-brand-line bg-brand-soft text-brand-fg',
        )}
      >
        <Avatar name={session.user.displayName} size="sm" />
        <span className="hidden max-w-[8rem] truncate xl:inline">{session.user.displayName}</span>
        <ChevronDown aria-hidden="true" className={cx('size-4 text-muted transition-transform duration-150', open && 'rotate-180')} />
      </button>

      {open && (
        <div
          id="account-menu-panel"
          role="menu"
          aria-label="Hesap menüsü"
          className="absolute right-0 top-[calc(100%+0.5rem)] z-50 w-64 origin-top-right rounded-card border border-line bg-card p-2 shadow-elev-3 motion-safe:animate-menu-in"
        >
          <div className="border-b border-line px-3 py-2.5">
            <p className="truncate text-sm font-semibold text-ink">{session.user.displayName}</p>
            <div className="mt-1">
              <Badge tone="brand">{ROLE_LABELS[session.user.role]}</Badge>
            </div>
          </div>
          <div className="mt-1.5 space-y-1">
            <Link
              to="/profil"
              role="menuitem"
              onClick={closeAndNavigate}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-control px-3 text-sm font-medium text-ink transition-colors hover:bg-subtle"
            >
              <UserRound aria-hidden="true" className="size-4 text-muted" />
              Profilime git
            </Link>
            {canModerate(session.user.role) && (
              <Link
                to="/moderasyon"
                role="menuitem"
                onClick={closeAndNavigate}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-control px-3 text-sm font-medium text-ink transition-colors hover:bg-subtle"
              >
                <ShieldCheck aria-hidden="true" className="size-4 text-accent" />
                Moderasyon
              </Link>
            )}
            {isAdmin(session.user.role) && (
              <Link
                to="/yonetim"
                role="menuitem"
                onClick={closeAndNavigate}
                className="flex min-h-11 w-full items-center gap-2.5 rounded-control px-3 text-sm font-medium text-ink transition-colors hover:bg-subtle"
              >
                <SlidersHorizontal aria-hidden="true" className="size-4 text-accent" />
                Yönetim
              </Link>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                closeAndNavigate()
                signOut()
              }}
              className="flex min-h-11 w-full items-center gap-2.5 rounded-control px-3 text-left text-sm font-medium text-danger-fg transition-colors hover:bg-danger-soft"
            >
              <LogOut aria-hidden="true" className="size-4" />
              Çıkış yap
            </button>
          </div>
        </div>
      )}
    </div>
  )
}
