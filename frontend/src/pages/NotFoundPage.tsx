import { House } from 'lucide-react'
import { LostRoute } from '../components/illustrations/LostRoute'
import { PageLayout } from '../components/layout/PageLayout'
import { Alert } from '../components/ui/Alert'
import { Card } from '../components/ui/Card'
import { LinkButton } from '../components/ui/LinkButton'

export function NotFoundPage() {
  return (
    <PageLayout eyebrow="404" title="Sayfa bulunamadı" description="Aradığın sayfanın adresi değişmiş veya bağlantı hatalı olabilir.">
      <Card flush className="grid max-w-4xl overflow-hidden md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
        <div aria-hidden="true" className="relative flex min-h-56 items-center justify-center bg-brand-hero px-6 py-8 sm:min-h-72 sm:px-10">
          <div className="absolute inset-0 bg-mint-glow opacity-40" />
          <LostRoute className="relative w-full max-w-sm" />
        </div>
        <div className="flex flex-col justify-center p-6 sm:p-10">
          <Alert variant="error" title="Bu adreste bir sayfa yok">Ana sayfadan devam ederek aradığın bölüme ulaşabilirsin.</Alert>
          <LinkButton to="/" size="lg" className="mt-6 self-start">
            <House aria-hidden="true" strokeWidth={2.1} />
            Ana sayfaya dön
          </LinkButton>
        </div>
      </Card>
    </PageLayout>
  )
}
