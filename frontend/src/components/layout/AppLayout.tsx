import { useEffect, useRef } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { sections, standalonePages } from '../../config/navigation'
import { useStudentSession, verifyStoredSession } from '../../features/content/session'
import { Footer } from './Footer'
import { Navigation } from './Navigation'

export function AppLayout() {
  const { pathname } = useLocation()
  const session = useStudentSession()
  const mainRef = useRef<HTMLElement>(null)
  const previousPath = useRef(pathname)

  useEffect(() => {
    void verifyStoredSession()
  }, [])

  useEffect(() => {
    const profileSegment = pathname.startsWith('/profil/') ? pathname.slice('/profil/'.length) : ''
    const title = pathname === '/'
      ? 'Ana sayfa'
      : profileSegment && !profileSegment.includes('/')
        ? (profileSegment === session?.user.id ? 'Profilim' : 'Öğrenci profili')
        : sections.find((section) => section.path === pathname || pathname.startsWith(`${section.path}/`))?.title
          ?? standalonePages.find((page) => page.path === pathname || (page.allowedRoles && pathname.startsWith(`${page.path}/`)))?.title
          ?? 'Sayfa bulunamadı'
    document.title = `${title} | İTÜ ShareMaxxing`
    if (previousPath.current !== pathname) {
      mainRef.current?.focus()
      window.scrollTo({ top: 0 })
    }
    previousPath.current = pathname
  }, [pathname, session?.user.id])

  // Keyed by top-level segment: sections already mount different route elements, so this only
  // replays the enter animation and never remounts a page while moving inside its own section.
  const sectionKey = pathname.split('/')[1] ?? ''

  return (
    <div className="flex min-h-dvh flex-col">
      <a href="#main-content" className="skip-link">İçeriğe geç</a>
      <Navigation />
      <main id="main-content" ref={mainRef} tabIndex={-1} className="relative isolate min-w-0 flex-1 focus:outline-none">
        <div key={sectionKey} className="motion-safe:animate-page-in">
          <Outlet />
        </div>
      </main>
      <Footer />
    </div>
  )
}
