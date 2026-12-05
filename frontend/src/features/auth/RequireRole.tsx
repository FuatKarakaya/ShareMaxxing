import type { ReactNode } from 'react'
import { ArrowLeft, ShieldAlert, UserRound } from 'lucide-react'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { LinkButton } from '../../components/ui/LinkButton'
import { StudentSignIn } from '../content/StudentSignIn'
import { useStudentSession, type StudentRole } from '../content/session'
import { hasRole, ROLE_LABELS } from './roles'

type RequireRoleProps = {
  allowed: readonly StudentRole[]
  title: string
  children: ReactNode
}

function requiredRolesText(allowed: readonly StudentRole[]): string {
  if (allowed.length === 1 && allowed[0] === 'ADMIN') {
    return 'Bu sayfa yalnızca yönetici (ADMIN) hesaplarına açıktır.'
  }
  if (allowed.includes('MODERATOR') && allowed.includes('ADMIN') && !allowed.includes('USER')) {
    return 'Bu sayfa yalnızca moderatör ve yönetici hesaplarına açıktır.'
  }
  return 'Bu sayfayı görüntülemek için gerekli role sahip değilsin.'
}

export function RequireRole({ allowed, title, children }: RequireRoleProps) {
  const session = useStudentSession()

  if (!session) {
    return (
      <PageLayout eyebrow="OTURUM GEREKLİ" title={title} description="Bu alana erişmek için yetkili İTÜ hesabınla giriş yap.">
        <StudentSignIn />
      </PageLayout>
    )
  }

  if (!hasRole(session.user.role, allowed)) {
    return (
      <PageLayout
        eyebrow="403 · YETKİSİZ ERİŞİM"
        title="Bu sayfaya erişim iznin yok"
        description={requiredRolesText(allowed)}
      >
        <Card className="max-w-xl space-y-6">
          <div className="flex items-center gap-3">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-2xl bg-danger-soft text-danger-fg ring-1 ring-inset ring-danger-line">
              <ShieldAlert className="size-5" />
            </span>
            <div className="min-w-0">
              <p className="text-sm font-semibold text-ink">Mevcut hesabının rolü</p>
              <div className="mt-1">
                <Badge tone="neutral">{ROLE_LABELS[session.user.role]}</Badge>
              </div>
            </div>
          </div>
          <Alert variant="error" title="Erişim engellendi">
            {requiredRolesText(allowed)} Yetkin olduğunu düşünüyorsan bir platform yöneticisiyle iletişime geç.
          </Alert>
          <div className="flex flex-wrap items-center gap-3">
            <LinkButton to="/">
              <ArrowLeft aria-hidden="true" />
              Ana sayfaya dön
            </LinkButton>
            <LinkButton to="/profil" variant="secondary">
              <UserRound aria-hidden="true" />
              Profilime git
            </LinkButton>
          </div>
        </Card>
      </PageLayout>
    )
  }

  return <>{children}</>
}
