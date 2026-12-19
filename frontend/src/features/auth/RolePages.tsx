import { ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { Route, Routes } from 'react-router-dom'
import { PageLayout } from '../../components/layout/PageLayout'
import { Badge } from '../../components/ui/Badge'
import { AdminOverview } from '../admin/AdminOverview'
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

export function AdminPage() {
  const session = useStudentSession()
  return (
    <PageLayout
      eyebrow="YÖNETİM"
      title="Yönetim paneli"
      description="Askıda bilet özeti, platform kullanım istatistikleri ve kullanıcı rol yönetimi yalnızca yöneticilere açıktır."
    >
      <div className="space-y-8">
        <div className="flex flex-wrap items-center gap-3">
          <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-fg ring-1 ring-inset ring-brand-line">
            <SlidersHorizontal className="size-5" />
          </span>
          <p className="font-display text-title-sm text-ink">Yetkili yönetici alanı</p>
          {session && <Badge tone="brand">{ROLE_LABELS[session.user.role]}</Badge>}
        </div>
        <AdminOverview />
      </div>
    </PageLayout>
  )
}
