import { ArrowLeft } from 'lucide-react'
import { TicketStub } from '../components/illustrations/TicketStub'
import { PageLayout } from '../components/layout/PageLayout'
import { Alert } from '../components/ui/Alert'
import { Badge } from '../components/ui/Badge'
import { Card } from '../components/ui/Card'
import { LinkButton } from '../components/ui/LinkButton'

type SectionPlaceholderPageProps = {
  title: string
  description: string
}

export function SectionPlaceholderPage({ title, description }: SectionPlaceholderPageProps) {
  return (
    <PageLayout eyebrow="TOPLULUK" title={title} description={description}>
      <Card flush className="grid max-w-4xl overflow-hidden md:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div aria-hidden="true" className="relative flex min-h-64 items-center justify-center overflow-hidden bg-brand-hero p-8 sm:min-h-80">
          <div className="absolute inset-0 bg-mint-glow opacity-40" />
          <div className="absolute size-80 rounded-full border border-mint/15" />
          <div className="absolute size-56 rounded-full border border-mint/25" />
          <div className="absolute size-36 rounded-full border border-dashed border-mint/30" />
          <TicketStub eyebrow="HAZIRLANIYOR" striped className="relative">
            <div className="flex gap-1.5">
              <span className="h-1.5 flex-1 rounded-full bg-brand-800" />
              <span className="h-1.5 flex-1 rounded-full bg-brand-800" />
              <span className="h-1.5 flex-1 rounded-full bg-brand-800 opacity-30 motion-safe:animate-route-pulse" />
            </div>
          </TicketStub>
        </div>
        <div className="flex flex-col items-start justify-center gap-6 p-6 sm:p-10">
          <Badge tone="warning" dot>
            Yakında
          </Badge>
          <Alert variant="info" title="Bu bölüm hazırlanıyor" className="w-full">
            Bu hizmet henüz kullanıma açılmadı. Hazır olduğunda buradan ulaşabileceksin.
          </Alert>
          <LinkButton to="/" variant="secondary">
            <ArrowLeft aria-hidden="true" strokeWidth={2.1} />
            Ana sayfaya dön
          </LinkButton>
        </div>
      </Card>
    </PageLayout>
  )
}
