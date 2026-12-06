import { ShieldCheck, SlidersHorizontal } from 'lucide-react'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { useStudentSession } from '../content/session'
import { ROLE_LABELS } from './roles'

// Role-gated entry shells for WBS-25.2 (moderation pages) and WBS-26.1/26.2 (admin tools).
export function ModerationPage() {
  const session = useStudentSession()
  return (
    <PageLayout
      eyebrow="MODERASYON"
      title="Moderasyon paneli"
      description="Kullanıcı bildirimlerini ve yapay zeka tarafından işaretlenen içerikleri buradan inceleyebilirsin."
    >
      <Card className="max-w-2xl space-y-5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-fg ring-1 ring-inset ring-brand-line">
            <ShieldCheck className="size-5" />
          </span>
          <div>
            <p className="font-display text-title-sm text-ink">Yetkili moderasyon alanı</p>
            {session && <Badge tone="brand" className="mt-1">{ROLE_LABELS[session.user.role]}</Badge>}
          </div>
        </div>
        <Alert variant="info" title="Moderasyon arayüzü hazırlanıyor">
          Moderasyon kuyruğu arka ucu hazır; kuyruk ve işlem ekranları bir sonraki adımda (WBS-25.2) bu sayfaya bağlanacak.
        </Alert>
      </Card>
    </PageLayout>
  )
}

export function AdminPage() {
  const session = useStudentSession()
  return (
    <PageLayout
      eyebrow="YÖNETİM"
      title="Yönetim paneli"
      description="Kullanıcı ve rol yönetimi, askıda bilet özeti ve platform istatistikleri yalnızca yöneticilere açıktır."
    >
      <Card className="max-w-2xl space-y-5">
        <div className="flex items-center gap-3">
          <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-fg ring-1 ring-inset ring-brand-line">
            <SlidersHorizontal className="size-5" />
          </span>
          <div>
            <p className="font-display text-title-sm text-ink">Yetkili yönetici alanı</p>
            {session && <Badge tone="brand" className="mt-1">{ROLE_LABELS[session.user.role]}</Badge>}
          </div>
        </div>
        <Alert variant="info" title="Yönetim ekranları hazırlanıyor">
          Kullanıcı/rol yönetimi (WBS-26.1) ile askıda bilet özeti ve istatistikler (WBS-26.2) bu sayfaya bağlanacak.
        </Alert>
      </Card>
    </PageLayout>
  )
}
