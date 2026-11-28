import { ReportButton } from '../content/ReportButton'
import { useState, type ReactNode } from 'react'
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Check, EyeOff, Filter, House, KeyRound, LayoutGrid, Lock, LogOut, MapPin, MessageSquareText, Plus, Search, Settings2 } from 'lucide-react'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { cardClasses } from '../../components/ui/cardStyles'
import { cx } from '../../components/ui/cx'
import { EmptyState } from '../../components/ui/EmptyState'
import { Form } from '../../components/ui/Form'
import { Input, Select, Textarea } from '../../components/ui/FormControls'
import { LinkButton } from '../../components/ui/LinkButton'
import { StudentSignIn } from '../content/StudentSignIn'
import { clearStudentSession, contentRequest, useStudentSession } from '../content/session'
import { useAction, useResource } from '../content/hooks'
import { DeleteAction, Pagination, ResourceState } from '../content/ContentControls'
import { coverChip, ListingCover, ListingDetailSkeleton, ListingGridSkeleton } from './HousingVisuals'
import { date, label, relativeDate } from './housingFormat'
import type { District, Listing } from './housingTypes'

export function HousingPage() {
  const session = useStudentSession()
  return <PageLayout title="Ev ve oda arkadaşı" description="İstanbul'da bir oda ya da ev arkadaşı bul.">
    {!session ? <StudentSignIn /> : <>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <LinkButton to="/barinma" variant="secondary"><LayoutGrid aria-hidden="true" />Tüm ilanlar</LinkButton>
        <LinkButton to="/barinma/yeni"><Plus aria-hidden="true" />İlan ver</LinkButton>
        <Button variant="ghost" className="sm:ml-auto" onClick={clearStudentSession}><LogOut aria-hidden="true" />Çıkış yap</Button>
      </div>
      <Routes>
        <Route index element={<ListingList />} />
        <Route path="yeni" element={<ListingEditor />} />
        <Route path=":id/duzenle" element={<EditListing />} />
        <Route path=":id" element={<ListingDetail />} />
        <Route path="*" element={<Alert variant="error" title="Sayfa bulunamadı" />} />
      </Routes>
    </>}
  </PageLayout>
}

function AuthorLine({ author, createdAt, linkClassName = '' }: { author: Listing['author']; createdAt: string; linkClassName?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={author.displayName} size="sm" />
      <p className="min-w-0 text-sm text-muted">
        <Link className={cx('font-semibold text-ink underline decoration-line-strong/60 underline-offset-4 hover:text-accent hover:decoration-current', linkClassName)} to={`/profil/${author.id}`}>{author.displayName}</Link>
        {' · '}
        <time dateTime={createdAt}>{date(createdAt)}</time>
      </p>
    </div>
  )
}

function ListingCard({ row }: { row: Listing }) {
  const closed = row.status === 'CLOSED'
  return (
    <article className={cardClasses({ interactive: true, flush: true }, 'group relative flex flex-col overflow-hidden motion-safe:animate-fade-up')}>
      <ListingCover districtId={row.districtId} listingType={row.listingType} stamp={relativeDate(row.createdAt)} dimmed={closed || !!row.hiddenAt}>
        {closed && <p className={coverChip}><Lock aria-hidden="true" className="size-3.5 text-muted" />İlan kapalı.</p>}
        {row.hiddenAt && <p className={coverChip}><EyeOff aria-hidden="true" className="size-3.5 text-warning-solid" />İlan moderasyon nedeniyle gizli.</p>}
      </ListingCover>
      <div className="flex flex-1 flex-col p-5 sm:p-6">
        <p className="flex items-center gap-1.5 text-caption font-semibold text-accent">
          <MapPin aria-hidden="true" className="size-4 shrink-0" />
          {label(row.listingType)} · {row.district.name}
        </p>
        <h2 className="mt-2 text-title-sm sm:text-title">
          <Link className="text-ink after:absolute after:inset-0 after:content-[''] hover:text-accent" to={`/barinma/${row.id}`}>{row.title}</Link>
        </h2>
        <p className="mb-5 mt-3 line-clamp-4 whitespace-pre-wrap text-sm leading-relaxed text-muted">{row.description.slice(0, 240)}{row.description.length > 240 ? '…' : ''}</p>
        <div className="mt-auto flex items-center gap-3 border-t border-line pt-4">
          <AuthorLine author={row.author} createdAt={row.createdAt} linkClassName="relative z-10" />
          <ArrowUpRight aria-hidden="true" className="ml-auto size-5 shrink-0 text-muted transition-transform duration-300 ease-out-expo group-hover:text-accent motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
        </div>
      </div>
    </article>
  )
}

function ListingList() {
  const [params, setParams] = useSearchParams()
  const districtId = params.get('districtId') ?? ''
  const listingType = params.get('listingType') ?? ''
  const mine = params.get('mine') === '1'
  const current = Number(params.get('page') ?? 1)
  const districts = useResource<{ districts: District[] }>('/housing/districts')
  const filters = { ...(districtId ? { districtId } : {}), ...(listingType ? { listingType } : {}) }
  const query = new URLSearchParams({ ...filters, page: String(current) })
  const list = useResource<{ listings: Listing[]; page: number; hasMore: boolean }>(`/housing${mine ? '/mine' : ''}?${query}`)
  function filter(key: string, value: string) {
    const next = new URLSearchParams(params)
    next.delete('page'); if (value) next.set(key, value); else next.delete(key)
    setParams(next)
  }
  return <div className="space-y-6">
    <div className="rounded-card border border-line bg-card/90 p-4 shadow-elev-1 backdrop-blur-sm sm:p-5">
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
        <Select label="İlçe filtresi" value={districtId} onChange={e => filter('districtId', e.target.value)} className={cx('!rounded-full', districtId && '!border-brand-solid !bg-brand-soft font-semibold')}>
          <option value="">Tüm ilçeler</option>
          {districts.data?.districts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </Select>
        <Select label="Tür filtresi" value={listingType} onChange={e => filter('listingType', e.target.value)} className={cx('!rounded-full', listingType && '!border-brand-solid !bg-brand-soft font-semibold')}>
          <option value="">Tüm ilan türleri</option>
          <option value="HAVE_ROOM">Odam var</option>
          <option value="NEED_ROOM">Oda arıyorum</option>
        </Select>
        <label className="group flex min-h-11 cursor-pointer items-center gap-3 rounded-full px-1 text-sm font-medium text-ink sm:col-span-2 lg:col-span-1">
          <input type="checkbox" className="peer sr-only" checked={mine} onChange={e => filter('mine', e.target.checked ? '1' : '')} />
          <span aria-hidden="true" className={cx('relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring', mine ? 'bg-brand-solid' : 'bg-ink-300 group-hover:bg-ink-400 dark:bg-ink-700')}>
            <span className={cx('grid size-6 place-items-center rounded-full bg-white shadow-elev-1 transition-transform duration-200 ease-spring', mine && 'translate-x-5')}>
              <Check className={cx('size-3.5 text-brand-solid transition-opacity', mine ? 'opacity-100' : 'opacity-0')} strokeWidth={3} />
            </span>
          </span>
          Yalnızca ilanlarım (kapalı ve gizli dahil)
        </label>
      </div>
    </div>
    {districts.loading && <p role="status" className="sr-only">Yükleniyor…</p>}
    <ResourceState {...districts} loading={false} />
    <ResourceState {...list} loading={false} />
    {list.loading && <ListingGridSkeleton />}
    {list.data && <>
      {!list.data.listings.length && (
        <EmptyState
          icon={<House />}
          title="Bu filtrelerde henüz ilan yok."
          description={districtId || listingType || mine ? 'Filtreleri değiştirerek başka ilçelere ya da ilan türlerine göz atabilirsin.' : 'İlk ilanı sen ver; boş odan ya da aradığın ev arkadaşı burada görünsün.'}
          action={<LinkButton to="/barinma/yeni" variant="soft"><Plus aria-hidden="true" />Yeni ilan oluştur</LinkButton>}
        />
      )}
      <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">{list.data.listings.map(row => <ListingCard key={row.id} row={row} />)}</div>
      <Pagination page={list.data.page} hasMore={list.data.hasMore} change={page => setParams({ ...filters, ...(mine ? { mine: '1' } : {}), page: String(page) })} />
    </>}
  </div>
}

function PanelLabel({ icon, children }: { icon: ReactNode; children: ReactNode }) {
  return (
    <div className="mb-4 flex items-center gap-3">
      <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-xl bg-brand-soft text-brand-solid ring-1 ring-inset ring-brand-line [&>svg]:size-[1.125rem]">{icon}</span>
      {children}
    </div>
  )
}

function ListingDetail() {
  const { id } = useParams()
  const detail = useResource<{ listing: Listing }>(`/housing/${id}`)
  const session = useStudentSession()
  const navigate = useNavigate()
  const action = useAction()
  if (!detail.data) return <>{detail.loading && <ListingDetailSkeleton />}<ResourceState {...detail} loading={false} /></>
  const row = detail.data.listing
  const owner = row.authorId === session?.user.id
  return <div className="grid gap-6 motion-safe:animate-fade-up lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start lg:gap-8">
    <article className={cardClasses({ flush: true }, 'overflow-hidden')}>
      <ListingCover size="hero" districtId={row.districtId} districtName={row.district.name} listingType={row.listingType} stamp={relativeDate(row.createdAt)} dimmed={row.status === 'CLOSED' || !!row.hiddenAt} />
      <div className="p-6 sm:p-8">
        <p className="flex items-center gap-1.5 font-semibold text-accent">
          <MapPin aria-hidden="true" className="size-[1.125rem] shrink-0" />
          {label(row.listingType)} · {row.district.name}
        </p>
        <h2 className="mt-2 text-title-lg sm:text-[2rem] sm:leading-[2.5rem]">{row.title}</h2>
        <div className="mt-4"><AuthorLine author={row.author} createdAt={row.createdAt} /></div>
        {(row.status === 'CLOSED' || row.hiddenAt) && <div className="mt-6 space-y-3">
          {row.status === 'CLOSED' && <Alert variant="info" title="İlan kapalı" />}
          {row.hiddenAt && <Alert variant="info" title="İlan moderasyon nedeniyle gizli" />}
        </div>}
        <p className="mt-6 max-w-[68ch] whitespace-pre-wrap border-t border-line pt-6 text-body leading-relaxed text-ink">{row.description}</p>
      </div>
    </article>
    <aside className="space-y-4 lg:sticky lg:top-24">
      <section className={cardClasses({}, 'relative isolate overflow-hidden !p-6')}>
        <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 bg-mint-glow opacity-60 dark:opacity-15" />
        <PanelLabel icon={<MessageSquareText />}><h3 className="text-title-sm">İletişim</h3></PanelLabel>
        <p className={cx('whitespace-pre-wrap rounded-2xl p-4 text-sm leading-relaxed', row.contactDetails ? 'bg-brand-soft font-medium text-brand-fg ring-1 ring-inset ring-brand-line' : 'bg-subtle text-muted')}>{row.contactDetails || 'İlan sahibi iletişim bilgisi paylaşmadı.'}</p>
      </section>
      {owner && <div className={cardClasses({}, '!p-6')}>
        <PanelLabel icon={<Settings2 />}><p className="text-sm font-semibold text-ink">İlan yönetimi</p></PanelLabel>
        <div className="grid gap-2.5 [&>div>button]:w-full">
          <LinkButton to={`/barinma/${row.id}/duzenle`} variant="secondary" className="w-full">İlanı düzenle</LinkButton>
          <Button variant="secondary" className="w-full" loading={action.busy} onClick={() => { void action.run(async () => { await contentRequest(`/housing/${row.id}`, { method: 'PATCH', body: JSON.stringify({ status: row.status === 'ACTIVE' ? 'CLOSED' : 'ACTIVE' }) }); detail.reload() }) }}>{row.status === 'ACTIVE' ? 'İlanı kapat' : 'İlanı yeniden aç'}</Button>
          <DeleteAction onDelete={async () => { await contentRequest(`/housing/${row.id}`, { method: 'DELETE' }); navigate('/barinma') }}>İlanı sil</DeleteAction>
        </div>
      </div>}
      {!row.hiddenAt && <div className="flex flex-col items-start gap-1 px-2">
        <ReportButton key={row.id} targetType="HOUSING" targetId={row.id} label="İlanı bildir" />
        {row.authorId !== session?.user.id && <ReportButton key={row.authorId} targetType="USER" targetId={row.authorId} label="İlan sahibini bildir" />}
      </div>}
      {action.error && <Alert variant="error" title="İlan güncellenemedi">{action.error}</Alert>}
    </aside>
  </div>
}

function EditListing() {
  const { id } = useParams()
  const detail = useResource<{ listing: Listing }>(`/housing/${id}`)
  const session = useStudentSession()
  if (!detail.data) return <ResourceState {...detail} />
  if (detail.data.listing.authorId !== session?.user.id) return <Alert variant="error" title="Bu ilanı düzenleme yetkiniz yok" />
  return <ListingEditor key={detail.data.listing.id} listing={detail.data.listing} />
}

const TYPE_CHOICES = [
  { value: 'HAVE_ROOM', title: 'Odam var', hint: 'Evinde boş bir oda var, ev arkadaşı arıyorsun.', Icon: KeyRound, tile: 'bg-mint text-brand-900' },
  { value: 'NEED_ROOM', title: 'Oda arıyorum', hint: 'Kalacak bir oda ya da paylaşacak bir ev arıyorsun.', Icon: Search, tile: 'bg-warning-300 text-warning-950' },
] as const

function Counter({ value, max }: { value: number; max: number }) {
  return <span aria-hidden="true" className={cx('pointer-events-none absolute right-0 top-0 font-mono text-xs leading-5 tabular-nums', value >= max * 0.9 ? 'font-semibold text-warning-fg' : 'text-muted')}>{value}/{max}</span>
}

function ListingPreview({ districtId, districtName, listingType, title, description, authorName }: { districtId: string; districtName: string; listingType: string; title: string; description: string; authorName: string }) {
  return (
    <div aria-hidden="true" className="pointer-events-none select-none">
      <p className="mb-3 text-eyebrow uppercase text-muted">Önizleme</p>
      <div className={cardClasses({ flush: true }, 'overflow-hidden shadow-elev-2')}>
        {listingType
          ? <ListingCover districtId={districtId} listingType={listingType} stamp="Bugün" />
          : <div className="grid h-32 place-items-center bg-subtle text-sm text-muted sm:h-36">İlan türünü seç</div>}
        <div className="p-5">
          <div className="flex items-center gap-1.5 text-caption font-semibold text-accent">
            <MapPin className="size-4 shrink-0" />
            {listingType ? label(listingType) : 'İlan türü'} · {districtName || 'İlçe'}
          </div>
          <div className={cx('mt-2 text-title-sm', title ? 'text-ink' : 'text-muted/70')}>{title || 'İlan başlığı'}</div>
          <div className="mt-2 line-clamp-3 whitespace-pre-wrap text-sm leading-relaxed text-muted">{description || 'Odanın, evin ya da aradığın ev arkadaşının kısa bir tarifi burada görünecek.'}</div>
          <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
            <Avatar name={authorName} size="sm" />
            <span className="text-sm font-semibold text-ink">{authorName}</span>
          </div>
        </div>
      </div>
    </div>
  )
}

function ListingEditor({ listing }: { listing?: Listing }) {
  const districts = useResource<{ districts: District[] }>('/housing/districts')
  const [districtId, setDistrictId] = useState(listing?.districtId ?? '')
  const [listingType, setListingType] = useState(listing?.listingType ?? '')
  const [title, setTitle] = useState(listing?.title ?? '')
  const [description, setDescription] = useState(listing?.description ?? '')
  const [contactDetails, setContactDetails] = useState(listing?.contactDetails ?? '')
  const action = useAction()
  const navigate = useNavigate()
  const districtName = districts.data?.districts.find(d => d.id === districtId)?.name ?? ''
  return <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8">
    <Card>
      <h2 className="mb-6 flex items-center gap-3 text-title">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-brand-800 text-mint shadow-elev-1"><House className="size-5" /></span>
        {listing ? 'İlanı düzenle' : 'Yeni ilan'}
      </h2>
      {districts.loading && <p role="status" className="sr-only">Yükleniyor…</p>}
      <ResourceState {...districts} loading={false} />
      <Form onSubmit={e => { e.preventDefault(); void action.run(async () => { const result = await contentRequest<{ listing: Listing }>(listing ? `/housing/${listing.id}` : '/housing', { method: listing ? 'PATCH' : 'POST', body: JSON.stringify({ districtId, listingType, title, description, contactDetails: contactDetails.trim() || null }) }); navigate(`/barinma/${result.listing.id}`) }) }}>
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-semibold leading-5 text-ink">İlan türü<span aria-hidden="true" className="text-danger-solid"> *</span></legend>
          <div className="grid gap-3 sm:grid-cols-2">
            {TYPE_CHOICES.map(({ value, title: choice, hint, Icon, tile }) => (
              <label key={value} className="relative flex min-h-[5.5rem] cursor-pointer items-start gap-3 rounded-2xl border border-line-strong/60 bg-card p-4 transition-[border-color,background-color,box-shadow] duration-150 hover:border-ink-500 has-[:checked]:border-brand-solid has-[:checked]:bg-brand-soft has-[:checked]:shadow-elev-1 has-[:focus-visible]:outline has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring">
                <input type="radio" name="listingType" value={value} checked={listingType === value} onChange={e => setListingType(e.target.value)} required className="peer sr-only" />
                <span aria-hidden="true" className={cx('grid size-10 shrink-0 place-items-center rounded-xl shadow-elev-1', tile)}><Icon className="size-5" strokeWidth={2.25} /></span>
                <span className="min-w-0 flex-1 pr-6">
                  <span className="block font-semibold text-ink">{choice}</span>
                  <span className="mt-0.5 block text-sm leading-snug text-muted">{hint}</span>
                </span>
                <span aria-hidden="true" className="absolute right-4 top-4 grid size-5 place-items-center rounded-full border-2 border-line-strong text-white transition-colors peer-checked:border-brand-solid peer-checked:bg-brand-solid [&>svg]:opacity-0 peer-checked:[&>svg]:opacity-100">
                  <Check className="size-3" strokeWidth={3.5} />
                </span>
              </label>
            ))}
          </div>
        </fieldset>
        <Select label="İlçe" value={districtId} onChange={e => setDistrictId(e.target.value)} required><option value="">İlçe seçin</option>{districts.data?.districts.map(d => <option key={d.id} value={d.id}>{d.name}</option>)}</Select>
        <div className="relative"><Input label="Başlık" value={title} onChange={e => setTitle(e.target.value)} required maxLength={160} /><Counter value={title.length} max={160} /></div>
        <div className="relative"><Textarea label="Açıklama" value={description} onChange={e => setDescription(e.target.value)} required maxLength={6000} rows={7} /><Counter value={description.length} max={6000} /></div>
        <div className="relative"><Textarea label="İletişim bilgisi (isteğe bağlı)" hint="Yalnızca paylaşmak istediğin bilgileri yaz; doğrulanmış öğrenciler görebilir." value={contactDetails} onChange={e => setContactDetails(e.target.value)} maxLength={250} rows={2} /><Counter value={contactDetails.length} max={250} /></div>
        <div className="flex flex-wrap gap-3 border-t border-line pt-5">
          <Button type="submit" size="lg" loading={action.busy} disabled={!districts.data}>{listing ? 'Değişiklikleri kaydet' : 'İlanı yayınla'}</Button>
          <LinkButton to={listing ? `/barinma/${listing.id}` : '/barinma'} variant="secondary" size="lg">Vazgeç</LinkButton>
        </div>
        {action.error && <Alert variant="error" title="İlan kaydedilemedi">{action.error}</Alert>}
      </Form>
    </Card>
    <div className="hidden lg:sticky lg:top-24 lg:block">
      <ListingPreview districtId={districtId} districtName={districtName} listingType={listingType} title={title} description={description} authorName={listing?.author.displayName ?? 'Sen'} />
      <p className="mt-4 flex items-start gap-2 px-1 text-sm leading-relaxed text-muted">
        <Filter aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        İlanın ilçe ve tür filtrelerinde bu kartla listelenir.
      </p>
    </div>
  </div>
}
