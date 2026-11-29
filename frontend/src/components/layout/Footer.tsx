import { Link } from 'react-router-dom'
import { sections } from '../../config/navigation'
import { LogoMark } from './Logo'
import { iconFor } from './sectionIcons'

export function Footer() {
  const year = new Date().getFullYear()
  return (
    <footer className="relative border-t border-line bg-card">
      <div aria-hidden="true" className="absolute inset-x-0 -top-px h-px bg-route-dash text-brand-line" />
      <div className="mx-auto grid max-w-6xl gap-10 px-5 py-12 sm:px-8 md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] md:gap-16">
        <div className="max-w-sm">
          <div className="flex items-center gap-2.5">
            <LogoMark className="size-9" />
            <p className="font-display text-title-sm text-ink">İTÜ ShareMaxxing</p>
          </div>
          <p className="mt-4 text-body text-ink">İTÜ’lüler arasında, dayanışmayla.</p>
          <p className="mt-1 text-caption text-muted">Yolunu, evini ve bildiklerini paylaşan doğrulanmış İTÜ öğrencilerinin topluluğu.</p>
        </div>
        <nav aria-label="Alt menü">
          <p aria-hidden="true" className="text-eyebrow uppercase text-accent">Bölümler</p>
          <ul className="mt-3 grid gap-x-8 sm:grid-cols-2">
            {sections.map(({ path, title }) => {
              const Icon = iconFor(path)
              return (
                <li key={path}>
                  {/* Distinct accessible name so the header link stays the only one named exactly after the section. */}
                  <Link to={path} aria-label={`${title} bölümüne git`} className="group inline-flex min-h-11 items-center gap-2.5 rounded-control text-sm font-medium text-muted transition-colors hover:text-ink">
                    <Icon aria-hidden="true" className="size-4 shrink-0 text-accent transition-transform duration-200 ease-out-expo group-hover:-translate-y-0.5" strokeWidth={2.1} />
                    {title}
                  </Link>
                </li>
              )
            })}
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-1 px-5 py-5 text-caption text-muted sm:flex-row sm:items-center sm:justify-between sm:px-8">
          <p>© {year} İTÜ ShareMaxxing</p>
          <p>Uygunsuz bir içerik gördüğünde bildir; moderatörler inceler.</p>
        </div>
      </div>
    </footer>
  )
}
