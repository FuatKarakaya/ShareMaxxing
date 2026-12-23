import { useState } from 'react'
import { Route, Routes, useParams } from 'react-router-dom'
import { CarFront, CircleAlert, CircleCheck, History, LogOut, PencilLine, Quote, Route as RouteIcon, ShieldAlert, Star, Users } from 'lucide-react'
import { PageLayout } from '../../components/layout/PageLayout'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Form } from '../../components/ui/Form'
import { Input, Textarea } from '../../components/ui/FormControls'
import { LinkButton } from '../../components/ui/LinkButton'
import { cx } from '../../components/ui/cx'
import { NotFoundPage } from '../../pages/NotFoundPage'
import { ResourceState } from '../content/ContentControls'
import { ReportButton } from '../content/ReportButton'
import { StudentSignIn } from '../content/StudentSignIn'
import { useAction, useResource } from '../content/hooks'
import { clearStudentSession, contentRequest, updateStudentName, useStudentSession } from '../content/session'
import { IconTile, ProfileAvatar, ProfileSkeleton, RideSplit, RideTile, StarMeter } from './ProfileVisuals'

type ProfileFields = { id: string; displayName: string; bio: string | null }
type Profile = ProfileFields & {
  ridesAsDriver: number
  ridesAsPassenger: number
  noShowCount?: number
  ratingCount: number
  averageRating: number | null
  recentRatings: { score: number; review: string | null }[]
}

const BIO_MAX = 500
const reviewDelays = ['[animation-delay:60ms]', '[animation-delay:120ms]', '[animation-delay:180ms]', '[animation-delay:240ms]'] as const

function ProfileEditor({ profile, onSave }: { profile: ProfileFields; onSave: (fields: ProfileFields) => void }) {
  const [name, setName] = useState(profile.displayName)
  const [bio, setBio] = useState(profile.bio ?? '')
  const [saved, setSaved] = useState(false)
  const action = useAction()
  const nearLimit = bio.length >= BIO_MAX - 50
  return <Form aria-label="Profili düzenle" onChange={() => setSaved(false)} onSubmit={event => {
    event.preventDefault()
    setSaved(false)
    void action.run(async () => {
      const result = await contentRequest<{ profile: ProfileFields }>('/profiles/me', {
        method: 'PATCH', body: JSON.stringify({ displayName: name, bio }),
      })
      setName(result.profile.displayName)
      setBio(result.profile.bio ?? '')
      updateStudentName(result.profile.id, result.profile.displayName)
      onSave(result.profile)
      setSaved(true)
    })
  }}>
    <Input label="Görünen ad" value={name} onChange={e => setName(e.target.value)} required maxLength={100} disabled={action.busy} />
    <div className="relative">
      <Textarea label="Hakkımda" value={bio} onChange={e => setBio(e.target.value)} maxLength={BIO_MAX} disabled={action.busy} rows={5} placeholder="Bölümün, sınıfın, sık gittiğin yerler…" />
      <span aria-hidden="true" className={cx('absolute right-0 top-0 font-mono text-xs leading-5 tabular-nums', nearLimit ? 'font-semibold text-warning-fg' : 'text-muted')}>
        {bio.length}/{BIO_MAX}
      </span>
    </div>
    <div className="flex flex-wrap items-center gap-3 border-t border-line pt-5">
      <Button type="submit" loading={action.busy}>Değişiklikleri kaydet</Button>
      {saved && (
        <p role="status" className="inline-flex min-h-9 items-center gap-2 rounded-full bg-success-soft px-3.5 text-sm font-semibold text-success-fg ring-1 ring-inset ring-success-line motion-safe:animate-pop">
          <CircleCheck aria-hidden="true" className="size-4 shrink-0" strokeWidth={2.25} />
          Profiliniz kaydedildi.
        </p>
      )}
    </div>
    {action.error && (
      <p role="alert" className="flex items-start gap-2 rounded-2xl border border-danger-line bg-danger-soft p-3.5 text-sm font-medium leading-relaxed text-danger-fg motion-safe:animate-fade-in">
        <CircleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" strokeWidth={2.25} />
        {action.error}
      </p>
    )}
  </Form>
}

function ProfileHeader({ profile, own }: { profile: Profile; own: boolean }) {
  return <Card flush className="relative overflow-hidden lg:col-span-2">
    <div aria-hidden="true" className="relative h-28 overflow-hidden bg-brand-hero sm:h-36">
      <div className="cover-rooms absolute inset-0" />
      <svg viewBox="0 0 600 120" preserveAspectRatio="none" fill="none" className="absolute inset-0 h-full w-full text-mint/40">
        <path d="M-10 104C150 104 170 44 310 44S480 14 610 16" stroke="currentColor" strokeWidth="2" strokeDasharray="10 9" strokeLinecap="round" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="absolute right-[6%] top-[18%] size-2.5 rounded-full bg-mint shadow-[0_0_0_6px_rgb(201_243_181/0.18)] motion-safe:animate-route-pulse" />
    </div>
    <div className="px-6 pb-6 sm:px-8 sm:pb-8">
      <div className="-mt-14 flex flex-wrap items-end justify-between gap-4 sm:-mt-16">
        <ProfileAvatar seed={profile.id} name={profile.displayName} />
        {own ? (
          <Button variant="secondary" onClick={clearStudentSession}><LogOut aria-hidden="true" />Çıkış yap</Button>
        ) : (
          <ReportButton targetType="USER" targetId={profile.id} label="Kullanıcıyı bildir" />
        )}
      </div>
      <div className="mt-5 flex flex-wrap items-center gap-x-3 gap-y-2">
        <h2 className="min-w-0 font-display text-title-lg text-ink sm:text-[2.25rem] sm:leading-[2.625rem]">{profile.displayName}</h2>
        <Badge tone="success" dot>Doğrulanmış İTÜ öğrencisi</Badge>
      </div>
      {!own && profile.bio && <p className="mt-4 max-w-2xl whitespace-pre-wrap text-body text-ink/90 sm:text-lead">{profile.bio}</p>}
    </div>
  </Card>
}

function RidesCard({ profile, own }: { profile: Profile; own: boolean }) {
  return <Card>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="flex items-center gap-3">
        <IconTile><RouteIcon /></IconTile>
        <h2 className="text-title text-ink">Tamamlanan yolculuklar</h2>
      </div>
      {own && (
        <LinkButton to="/yolculuklar/gecmis" variant="secondary">
          <History aria-hidden="true" />
          Geçmiş ve değerlendirmeler
        </LinkButton>
      )}
    </div>
    <div className="mt-6 grid gap-3 sm:grid-cols-2">
      <RideTile tone="brand" label="Sürücü olarak" value={profile.ridesAsDriver} icon={<CarFront />}>Sürücü olarak: {profile.ridesAsDriver}</RideTile>
      <RideTile label="Yolcu olarak" value={profile.ridesAsPassenger} icon={<Users />}>Yolcu olarak: {profile.ridesAsPassenger}</RideTile>
    </div>
    <RideSplit driver={profile.ridesAsDriver} passenger={profile.ridesAsPassenger} />
    {typeof profile.noShowCount === 'number' && (
      <div className="mt-5 flex items-center justify-between gap-3 rounded-2xl border border-line bg-subtle/50 px-4 py-3">
        <span className="inline-flex items-center gap-2 text-sm font-medium text-ink">
          <ShieldAlert aria-hidden="true" className="size-4 text-muted" />
          Gelmeme kaydı
        </span>
        <Badge tone={profile.noShowCount > 0 ? 'warning' : 'neutral'} dot={profile.noShowCount > 0}>
          {profile.noShowCount} kayıt
        </Badge>
      </div>
    )}
  </Card>
}

function ReviewsCard({ profile }: { profile: Profile }) {
  const average = profile.averageRating
  return <Card className="lg:sticky lg:top-24">
    <div className="flex items-center gap-3">
      <IconTile tone="warning"><Star className="fill-current" /></IconTile>
      <h2 className="text-title text-ink">Değerlendirmeler</h2>
    </div>
    {average === null ? (
      <div className="mt-6 flex flex-col items-center rounded-2xl border border-dashed border-line-strong/50 bg-subtle/40 px-5 py-9 text-center">
        <StarMeter value={0} size="lg" />
        <p className="mt-4 max-w-xs text-sm leading-relaxed text-muted">Henüz yayımlanmış değerlendirme yok.</p>
      </div>
    ) : (
      <div className="relative isolate mt-6 flex items-center gap-5 overflow-hidden rounded-2xl bg-warning-soft p-5 ring-1 ring-inset ring-warning-line">
        <span aria-hidden="true" className="font-display text-[3.25rem] font-extrabold leading-none tracking-tight tabular-nums text-ink">
          {average.toLocaleString('tr-TR', { maximumFractionDigits: 1 })}
        </span>
        <div className="min-w-0">
          <StarMeter value={average} size="md" />
          <p className="mt-1.5 text-sm font-semibold text-ink">{average.toLocaleString('tr-TR')} / 5 · {profile.ratingCount} değerlendirme</p>
        </div>
      </div>
    )}
    <ul className={cx(profile.recentRatings.length > 0 && 'mt-5 space-y-3')}>{profile.recentRatings.map((rating, index) =>
      <li key={index} className={cx('relative rounded-2xl border border-line bg-card p-4 motion-safe:animate-fade-up sm:p-5', reviewDelays[index % reviewDelays.length])}>
        <div className="flex items-center gap-3">
          <StarMeter value={rating.score} size="sm" />
          <strong className="text-sm font-semibold tabular-nums text-ink">{rating.score} / 5</strong>
          {rating.review && <Quote aria-hidden="true" className="ml-auto size-5 shrink-0 fill-brand-soft text-brand-line" />}
        </div>
        {rating.review && <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-ink/90">{rating.review}</p>}
      </li>)}</ul>
  </Card>
}

function ProfileDetails({ id, own }: { id: string; own: boolean }) {
  const resource = useResource<{ profile: Profile }>(`/profiles/${encodeURIComponent(id)}`)
  const [edits, setEdits] = useState<ProfileFields | null>(null)
  const profile = resource.data && { ...resource.data.profile, ...edits }
  return <PageLayout title={own ? 'Profilim' : 'Öğrenci profili'}>
    <ResourceState {...resource} loading={false} />
    {resource.loading && <ProfileSkeleton />}
    {profile && <div className="grid gap-6 break-words motion-safe:animate-fade-up lg:grid-cols-[minmax(0,7fr)_minmax(0,5fr)] lg:items-start lg:gap-8">
      <ProfileHeader profile={profile} own={own} />
      <div className="min-w-0 space-y-6">
        <RidesCard profile={profile} own={own} />
        {own && <Card id="profili-duzenle">
          <div className="mb-6 flex items-start gap-3">
            <IconTile><PencilLine /></IconTile>
            <div className="min-w-0">
              <p className="text-title-sm text-ink">Profili düzenle</p>
              <p className="mt-0.5 text-sm leading-relaxed text-muted">Adın ve hakkında yazdıkların diğer öğrencilere görünür.</p>
            </div>
          </div>
          <ProfileEditor profile={profile} onSave={setEdits} />
        </Card>}
      </div>
      <ReviewsCard profile={profile} />
    </div>}
  </PageLayout>
}

function ProfileRoute() {
  const session = useStudentSession()
  const { id } = useParams()
  if (!session) return <PageLayout title={id ? 'Öğrenci profili' : 'Profilim'}><StudentSignIn /></PageLayout>
  const profileId = id ?? session.user.id
  return <ProfileDetails key={profileId} id={profileId} own={profileId === session.user.id} />
}

export function ProfilePage() {
  return <Routes>
    <Route index element={<ProfileRoute />} />
    <Route path=":id" element={<ProfileRoute />} />
    <Route path="*" element={<NotFoundPage />} />
  </Routes>
}
