import { BarChart3, ShieldCheck, SlidersHorizontal, Users } from 'lucide-react'
import { NavLink, Route, Routes } from 'react-router-dom'
import { PageLayout } from '../../components/layout/PageLayout'
import { Badge } from '../../components/ui/Badge'
import { cx } from '../../components/ui/cx'
import { AdminOverview } from '../admin/AdminOverview'
import { AdminUsers } from '../admin/AdminUsers'
import { ModerationCaseDetail } from '../moderation/ModerationCaseDetail'
import { ModerationQueue } from '../moderation/ModerationQueue'
import { useStudentSession } from '../content/session'
import { ROLE_LABELS } from './roles'

// Role-gated entry pages for moderation (WBS-25.2) and admin tools (WBS-26.1, WBS-26.2).
export function ModerationPage() {
  const session = useStudentSession()
  return (
    <PageLayout
      eyebrow="MODERASYON"
      title="Moderasyon paneli"
      description="Kullanıcı bildirimlerini ve yapay zeka tarafından işaretlenen içerikleri buradan inceleyip karar verebilirsin."
    >
      <div className="space-y-8">
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-fg ring-1 ring-inset ring-brand-line">
            <ShieldCheck className="size-5" />
          </span>
          <p className="font-display text-title-sm text-ink">Yetkili moderasyon alanı</p>
          {session && <Badge tone="brand">{ROLE_LABELS[session.user.role]}</Badge>}
        </div>

        <Routes>
          <Route index element={<ModerationQueue />} />
          <Route path=":id" element={<ModerationCaseDetail />} />
          <Route path="*" element={<ModerationQueue />} />
        </Routes>
      </div>
    </PageLayout>
  )
}

const adminTabs = [
  { to: '/yonetim', end: true, label: 'Askıda bilet ve istatistikler', Icon: BarChart3 },
  { to: '/yonetim/kullanicilar', end: false, label: 'Kullanıcı ve rol yönetimi', Icon: Users },
] as const

export function AdminPage() {
  const session = useStudentSession()
  return (
    <PageLayout
      eyebrow="YÖNETİM"
      title="Yönetim paneli"
      description="Askıda bilet özeti, platform kullanım istatistikleri ve kullanıcı rol yönetimi yalnızca yöneticilere açıktır."
    >
      <div className="space-y-8">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-fg ring-1 ring-inset ring-brand-line">
              <SlidersHorizontal className="size-5" />
            </span>
            <p className="font-display text-title-sm text-ink">Yetkili yönetici alanı</p>
            {session && <Badge tone="brand">{ROLE_LABELS[session.user.role]}</Badge>}
          </div>

          <nav aria-label="Yönetim sekmeleri" className="flex flex-wrap gap-1.5 rounded-card border border-line bg-subtle/70 p-1">
            {adminTabs.map(({ to, end, label, Icon }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cx(
                    'inline-flex min-h-11 items-center gap-2 rounded-control px-3.5 text-sm font-semibold transition-colors',
                    isActive
                      ? 'bg-card text-ink shadow-elev-1'
                      : 'text-muted hover:bg-card/60 hover:text-ink',
                  )
                }
              >
                <Icon aria-hidden="true" className="size-4 text-accent" />
                {label}
              </NavLink>
            ))}
          </nav>
        </div>

        <Routes>
          <Route index element={<AdminOverview />} />
          <Route path="kullanicilar" element={<AdminUsers />} />
          <Route path="*" element={<AdminOverview />} />
        </Routes>
      </div>
    </PageLayout>
  )
}
