import { useEffect, useRef, useState } from 'react'
import { NavLink } from 'react-router-dom'
import { Menu, X } from 'lucide-react'
import { sections } from '../../config/navigation'
import { Button } from '../ui/Button'
import { cx } from '../ui/cx'
import { LogoMark, Wordmark } from './Logo'
import { AccountMenu } from '../../features/auth/AccountMenu'
import { NotificationBell } from '../../features/notifications/NotificationBell'
import { useStudentSession } from '../../features/content/session'
import { ThemeToggle } from './ThemeToggle'
import { iconFor } from './sectionIcons'

const links = [{ path: '/', title: 'Ana sayfa' }, ...sections]

export function Navigation() {
  // Signed in, the header also holds the notification bell, so it needs a more compact layout.
  const signedIn = Boolean(useStudentSession())
  const [open, setOpen] = useState(false)
  const [scrolled, setScrolled] = useState(false)
  const toggleRef = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8)
    onScroll()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [])

  // The toggle disappears at lg; drop a stale "open" so the header doesn't stay raised.
  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia('(min-width: 1024px)')
    const onChange = (event: MediaQueryListEvent) => {
      if (event.matches) setOpen(false)
    }
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  function closeMenu() {
    setOpen(false)
  }

  const raised = scrolled || open

  return (
    <>
      <header
        className={cx(
          'sticky top-0 z-40 border-b transition-[background-color,border-color,box-shadow] duration-300 ease-out-expo',
          raised ? 'border-line/80 bg-card/85 shadow-elev-1 backdrop-blur-xl backdrop-saturate-150' : 'border-transparent bg-surface',
        )}
      >
        <div className="relative mx-auto flex h-16 max-w-6xl items-center gap-x-2 px-4 sm:gap-x-3 sm:px-8 lg:h-[4.5rem] lg:gap-x-2">
          <NavLink to="/" onClick={closeMenu} aria-label="İTÜ ShareMaxxing ana sayfa" className="group flex min-h-11 shrink-0 items-center gap-2.5 rounded-control pr-2">
            <LogoMark className="size-10 transition-transform duration-300 ease-spring group-hover:-rotate-6" />
            <Wordmark className={cx('max-[399px]:sr-only', signedIn && 'lg:max-[1099px]:sr-only')} />
          </NavLink>

          <div className="ml-auto lg:hidden">
            <Button
              ref={toggleRef}
              variant="secondary"
              className={cx('px-3.5', signedIn ? 'max-sm:w-11 max-sm:px-0' : 'max-[419px]:w-11 max-[419px]:px-0')}
              aria-label={open ? 'Menüyü kapat' : 'Menüyü aç'}
              aria-expanded={open}
              aria-controls="main-navigation"
              onClick={() => setOpen(!open)}
            >
              {open ? <X aria-hidden="true" /> : <Menu aria-hidden="true" />}
              <span className={signedIn ? 'max-sm:sr-only' : 'max-[419px]:sr-only'}>{open ? 'Kapat' : 'Menü'}</span>
            </Button>
          </div>

          <nav
            id="main-navigation"
            aria-label="Ana menü"
            className={cx(
              open ? 'block motion-safe:animate-menu-in' : 'hidden',
              'absolute inset-x-0 top-full origin-top px-3 pt-2 sm:px-6 lg:static lg:ml-auto lg:block lg:p-0',
            )}
            onKeyDown={(event) => {
              if (event.key === 'Escape' && open) {
                closeMenu()
                toggleRef.current?.focus()
              }
            }}
          >
            <ul className="grid max-h-[calc(100dvh-5rem)] gap-1 overflow-y-auto rounded-card border border-line bg-card p-2 shadow-elev-3 sm:grid-cols-2 lg:flex lg:max-h-none lg:items-center lg:gap-0.5 lg:overflow-visible lg:rounded-full lg:border-line/70 lg:bg-subtle/70 lg:p-1 lg:shadow-none">
              {links.map(({ path, title }) => {
                const Icon = iconFor(path)
                return (
                  <li key={path}>
                    <NavLink
                      to={path}
                      end={path === '/'}
                      onClick={closeMenu}
                      className={({ isActive }) =>
                        cx(
                          'group flex min-h-12 items-center gap-3 whitespace-nowrap rounded-control px-2.5 text-[0.9375rem] font-semibold transition-[background-color,color,box-shadow] duration-200 lg:min-h-11 lg:gap-2 lg:rounded-full lg:px-2.5 lg:text-sm xl:px-3.5',
                          isActive
                            ? 'bg-brand-soft text-brand-fg lg:bg-card lg:text-ink lg:shadow-elev-1 lg:motion-safe:animate-nav-pill'
                            : 'text-muted hover:bg-subtle hover:text-ink lg:hover:bg-card/70',
                        )
                      }
                    >
                      {({ isActive }) => (
                        <>
                          <span
                            aria-hidden="true"
                            className={cx(
                              'grid size-9 shrink-0 place-items-center rounded-xl transition-colors lg:hidden',
                              isActive ? 'bg-card text-accent shadow-elev-1' : 'bg-subtle text-muted group-hover:bg-card group-hover:text-ink',
                            )}
                          >
                            <Icon className="size-[1.125rem]" strokeWidth={2.1} />
                          </span>
                          {title}
                        </>
                      )}
                    </NavLink>
                  </li>
                )
              })}
            </ul>
          </nav>

          <NotificationBell onNavigate={closeMenu} onOpen={closeMenu} />
          <AccountMenu onNavigate={closeMenu} onOpen={closeMenu} />
          <ThemeToggle />
        </div>
      </header>
      {open && <div aria-hidden="true" onClick={closeMenu} className="fixed inset-0 z-30 bg-ink-950/25 backdrop-blur-[2px] motion-safe:animate-fade-in lg:hidden" />}
    </>
  )
}
