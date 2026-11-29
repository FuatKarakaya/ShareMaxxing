import { ArrowDown, ArrowRight, ArrowUpRight, BadgeCheck, LogIn, Share2, ShieldCheck, Users, type LucideIcon } from 'lucide-react'
import { Link } from 'react-router-dom'
import { BosphorusRoute } from '../components/illustrations/BosphorusRoute'
import { TicketStub } from '../components/illustrations/TicketStub'
import { PageLayout } from '../components/layout/PageLayout'
import { iconFor } from '../components/layout/sectionIcons'
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Card } from '../components/ui/Card'
import { cx } from '../components/ui/cx'
import { LinkButton } from '../components/ui/LinkButton'
import { sections } from '../config/navigation'

type Section = (typeof sections)[number]
type CardVariant = 'featured' | 'wide' | 'default'

/** Bento slots by position. Sections beyond the fifth fall back to a third-width card. */
const bento: ReadonlyArray<{ span: string; variant: CardVariant }> = [
  { span: 'sm:col-span-2 lg:col-span-6 lg:row-span-2', variant: 'featured' },
  { span: 'lg:col-span-6', variant: 'default' },
  { span: 'lg:col-span-3', variant: 'default' },
  { span: 'lg:col-span-3', variant: 'default' },
  { span: 'sm:col-span-2 lg:col-span-12', variant: 'wide' },
]
const fallbackSlot: { span: string; variant: CardVariant } = { span: 'lg:col-span-4', variant: 'default' }

const steps: ReadonlyArray<{ title: string; text: string; Icon: LucideIcon }> = [
  { title: 'Hesabınla giriş yap', text: '@itu.edu.tr adresinle doğrulanmış hesabına giriş yap.', Icon: LogIn },
  { title: 'Yolunu / evini / sorunu paylaş', text: 'Bir yolculuk yayınla, oda ilanı ver ya da foruma soru sor.', Icon: Share2 },
  { title: 'İTÜ’lülerle buluş', text: 'Koltuğunu ayır, ev arkadaşını bul, sorunun cevabını al.', Icon: Users },
]

function Hero() {
  return (
    <section aria-labelledby="welcome-title" className="relative isolate mb-16 overflow-hidden rounded-4xl bg-brand-hero text-white shadow-elev-3 sm:mb-24">
      <div className="grid md:grid-cols-[minmax(0,1.05fr)_minmax(0,1fr)]">
        <div className="relative z-10 flex flex-col justify-center px-6 py-9 sm:px-10 sm:py-12 lg:px-14 lg:py-16">
          <p className="mb-5 inline-flex items-center gap-2.5 text-eyebrow text-mint">
            <span aria-hidden="true" className="h-0.5 w-6 rounded-full bg-mint" />
            AYNI KAMPÜS. ORTAK YOLLAR.
          </p>
          <h2 id="welcome-title" className="max-w-lg font-display text-[2rem] font-extrabold leading-[1.08] tracking-[-0.03em] sm:text-[2.75rem] lg:text-5xl lg:leading-[1.05]">
            Paylaştıkça yol kısalır,<br />
            <span className="text-mint">dayanışma büyür.</span>
          </h2>
          <p className="mt-5 max-w-md text-body text-white/80 sm:text-lead">İstanbul’dan başlayan veya İstanbul’a uzanan yolculuklarda bir İTÜ’lü sana eşlik etsin.</p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <LinkButton to="/yolculuklar" variant="mint" size="lg" className="group">
              Yol arkadaşlığına göz at
              <ArrowUpRight aria-hidden="true" strokeWidth={2.25} className="transition-transform duration-300 ease-out-expo group-hover:-translate-y-0.5 group-hover:translate-x-0.5" />
            </LinkButton>
            <a
              href="#kesfet"
              className="group inline-flex min-h-[3.25rem] items-center gap-2 rounded-control px-5 text-base font-semibold text-white ring-1 ring-inset ring-white/25 transition-[background-color,box-shadow] duration-150 hover:bg-white/10 hover:ring-white/40"
            >
              Tüm bölümler
              <ArrowDown aria-hidden="true" strokeWidth={2.25} className="size-[1.125rem] transition-transform duration-300 ease-out-expo group-hover:translate-y-0.5" />
            </a>
          </div>
        </div>
        <div aria-hidden="true" className="relative min-h-60 border-t border-white/10 sm:min-h-80 md:min-h-0 md:border-l md:border-t-0">
          <div className="absolute inset-0 bg-mint-glow opacity-40" />
          <BosphorusRoute className="absolute inset-0 size-full" />
          <TicketStub eyebrow="BİRLİKTE" meta="34" className="absolute bottom-6 left-6 hidden sm:block lg:bottom-10 lg:left-10">
            <p className="text-sm font-semibold">Yolumuz ortak.</p>
          </TicketStub>
        </div>
      </div>
    </section>
  )
}

function RouteStrip() {
  return (
    <div aria-hidden="true" className="mt-auto flex items-center gap-3 pt-10 text-brand-line">
      <span className="size-3 shrink-0 rounded-full border-2 border-brand-solid bg-card" />
      <span className="h-0.5 flex-1 bg-route-dash" />
      <span className="rounded-full bg-brand-soft px-2.5 py-0.5 font-mono text-xs font-semibold text-brand-fg ring-1 ring-inset ring-brand-line">34</span>
      <span className="h-0.5 flex-1 bg-route-dash" />
      <span className="size-3 shrink-0 rounded-full bg-brand-solid" />
    </div>
  )
}

function SectionCard({ section, variant }: { section: Section; variant: CardVariant }) {
  const Icon = iconFor(section.path)
  const featured = variant === 'featured'
  const wide = variant === 'wide'
  return (
    <Card
      interactive
      className={cx(
        'group relative isolate flex h-full overflow-hidden',
        wide ? 'flex-col gap-5 sm:flex-row sm:items-center sm:gap-6' : 'flex-col',
        featured && 'bg-gradient-to-br from-card via-card to-brand-soft lg:p-9',
      )}
    >
      {featured && (
        <Icon
          aria-hidden="true"
          strokeWidth={1.25}
          className="pointer-events-none absolute -bottom-12 -right-12 -z-10 size-60 text-brand-line/70 transition-transform duration-700 ease-out-expo motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-105"
        />
      )}
      <div className="flex items-start justify-between gap-3">
        <span
          aria-hidden="true"
          className={cx(
            'grid shrink-0 place-items-center rounded-2xl ring-1 ring-inset transition-transform duration-300 ease-spring motion-safe:group-hover:-rotate-6 motion-safe:group-hover:scale-110',
            featured ? 'size-14' : 'size-12',
            section.accent,
          )}
        >
          <Icon className={featured ? 'size-7' : 'size-6'} strokeWidth={2} />
        </span>
        {!section.page && (
          <Badge tone="warning" dot>
            Yakında
          </Badge>
        )}
      </div>
      <div className={cx('min-w-0', wide ? 'sm:flex-1' : featured ? 'mt-8' : 'mt-6')}>
        <p className="text-eyebrow uppercase text-muted">{section.symbol}</p>
        <h3 className={cx('mt-2 font-display text-ink', featured ? 'text-title-lg sm:text-[2rem] sm:leading-[2.375rem]' : 'text-title')}>{section.title}</h3>
        <p className={cx('mt-2 text-muted', featured ? 'max-w-md text-body sm:text-lead' : 'text-body')}>{section.description}</p>
      </div>
      {featured && <RouteStrip />}
      {/* The ::after layer stretches the link over the whole card; it stays the card's only link. */}
      <Link
        to={section.path}
        aria-label={`${section.title} bölümünü keşfet`}
        className={cx(
          'inline-flex min-h-11 shrink-0 items-center gap-2 self-start rounded-control text-sm font-semibold text-accent after:absolute after:inset-0 after:rounded-card',
          wide ? 'sm:self-center' : featured ? 'pt-4' : 'mt-auto pt-5',
        )}
      >
        Keşfet
        <ArrowRight aria-hidden="true" strokeWidth={2.25} className="size-4 transition-transform duration-300 ease-out-expo group-hover:translate-x-1" />
      </Link>
    </Card>
  )
}

function Discover() {
  return (
    <section id="kesfet" aria-labelledby="discover-title">
      <div className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 sm:mb-8">
        <h2 id="discover-title" className="font-display text-title-lg text-ink sm:text-[2rem] sm:leading-[2.375rem]">Topluluğu keşfet</h2>
        <p className="text-body text-muted">Kampüsün ötesinde de bir aradayız.</p>
      </div>
      <ul role="list" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-12 lg:gap-5">
        {sections.map((section, index) => {
          const slot = bento[index] ?? fallbackSlot
          return (
            <li key={section.path} className={slot.span}>
              <SectionCard section={section} variant={slot.variant} />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function HowItWorks() {
  return (
    <section aria-labelledby="how-title" className="mt-16 sm:mt-24">
      <h2 id="how-title" className="mb-6 font-display text-title-lg text-ink sm:mb-8 sm:text-[2rem] sm:leading-[2.375rem]">Nasıl çalışır?</h2>
      <ol className="grid gap-4 md:grid-cols-3 md:gap-5">
        {steps.map(({ title, text, Icon }, index) => (
          <li
            key={title}
            className="relative rounded-card border border-line bg-card p-6 shadow-elev-1 md:after:absolute md:after:left-full md:after:top-[2.875rem] md:after:z-10 md:after:h-0.5 md:after:w-5 md:after:bg-route-dash md:after:text-brand-line md:last:after:hidden"
          >
            <div className="flex items-center justify-between">
              <span aria-hidden="true" className="grid size-11 place-items-center rounded-xl bg-brand-soft text-brand-fg ring-1 ring-inset ring-brand-line">
                <Icon className="size-5" strokeWidth={2.1} />
              </span>
              <span aria-hidden="true" className="font-mono text-sm font-semibold text-muted">{String(index + 1).padStart(2, '0')}</span>
            </div>
            <h3 className="mt-5 font-display text-title-sm text-ink">{title}</h3>
            <p className="mt-1.5 text-body text-muted">{text}</p>
          </li>
        ))}
      </ol>
    </section>
  )
}

function TrustStrip() {
  return (
    <div className="mt-12 grid gap-3 sm:mt-16 md:grid-cols-[minmax(0,1fr)_auto]">
      <Alert variant="info" title="İTÜ’lüler için ortak bir alan">Platformdaki hizmetler, e-posta adresi doğrulanmış @itu.edu.tr hesaplarına yöneliktir. Bölümler şu anda hazırlanıyor.</Alert>
      <div aria-hidden="true" className="flex items-center gap-3 rounded-2xl border border-line bg-card px-4 py-3 shadow-elev-1">
        <span className="grid size-11 shrink-0 place-items-center rounded-xl bg-brand-800 text-mint dark:bg-mint dark:text-brand-900">
          <ShieldCheck className="size-5" strokeWidth={2.1} />
        </span>
        <div className="min-w-0">
          <p className="font-mono text-sm font-semibold text-ink">ad.soyad@itu.edu.tr</p>
          <p className="mt-0.5 flex items-center gap-1 text-caption font-semibold text-success-fg">
            <BadgeCheck className="size-4 shrink-0" strokeWidth={2.25} />
            Doğrulanmış hesap
          </p>
        </div>
      </div>
    </div>
  )
}

export function HomePage() {
  return (
    <PageLayout eyebrow="İTÜ ÖĞRENCİ TOPLULUĞU" title="Birlikte daha kolay." description="Yolunu paylaş, bir yolculuğa destek ol, ev arkadaşını bul. İTÜ’lülerin birbirine yakın olduğu bir topluluk.">
      <Hero />
      <Discover />
      <HowItWorks />
      <TrustStrip />
    </PageLayout>
  )
}
