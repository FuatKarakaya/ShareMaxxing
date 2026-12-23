import { ReportButton } from '../content/ReportButton'
import { useState } from 'react'
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { ArrowUpRight, Check, EyeOff, LogOut, MessageCircle, MessageCircleQuestion, MessagesSquare, PenLine, Plus, Search, Send, X } from 'lucide-react'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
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
import { AiSearchBox } from './AiSearchBox'
import { AuthorLine, CategoryChips, CategoryDot, CategoryTag, Counter, DetailSkeleton, OptionsToggle, OptionsTray, QuestionListSkeleton, Stamp } from './ForumVisuals'
import { useDisclosure } from './useDisclosure'
import { categoryTone, date, relativeDate } from './forumFormat'
import type { Category, Detail, Post } from './forumTypes'

export function ForumPage() {
  const session = useStudentSession()
  return <PageLayout title="Öğrenci forumu" description="Sorularını paylaş, İTÜ topluluğunun yanıtlarına katıl.">
    {!session ? <StudentSignIn /> : <>
      <div className="mb-8 flex flex-wrap items-center gap-3">
        <LinkButton to="/forum" variant="secondary"><MessagesSquare aria-hidden="true" />Tüm sorular</LinkButton>
        <LinkButton to="/forum/yeni"><Plus aria-hidden="true" />Soru sor</LinkButton>
        <Button variant="ghost" className="sm:ml-auto" onClick={clearStudentSession}><LogOut aria-hidden="true" />Çıkış yap</Button>
      </div>
      <Routes>
        <Route index element={<QuestionList />} />
        <Route path="yeni" element={<QuestionEditor />} />
        <Route path=":id/duzenle" element={<EditQuestion />} />
        <Route path=":id" element={<QuestionDetail />} />
        <Route path="*" element={<Alert variant="error" title="Sayfa bulunamadı" />} />
      </Routes>
    </>}
  </PageLayout>
}

function QuestionCard({ q }: { q: Post }) {
  return (
    <div className={cardClasses({ interactive: true }, 'group relative !p-5 motion-safe:animate-fade-up sm:!p-6')}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        {q.category && <CategoryTag category={q.category} />}
        <Stamp label={relativeDate(q.createdAt)} />
        {q.hiddenAt && <p className="inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold leading-5 text-warning-fg ring-1 ring-inset ring-warning-line"><EyeOff aria-hidden="true" className="size-3.5" />Bu gönderi moderasyon nedeniyle gizli.</p>}
      </div>
      <h2 className="mt-3 text-title-sm sm:text-title">
        <Link className="text-ink after:absolute after:inset-0 after:rounded-card after:content-[''] hover:text-accent" to={`/forum/${q.id}`}>{q.title}</Link>
      </h2>
      <p className={cx('mt-2 line-clamp-3 max-w-[75ch] whitespace-pre-wrap text-sm leading-relaxed text-muted', q.body.length > 180 && 'excerpt-fade')}>{q.body.slice(0, 240)}{q.body.length > 240 ? '…' : ''}</p>
      <div className="mt-5 flex items-center gap-3">
        <AuthorLine author={q.author} createdAt={q.createdAt} linkClassName="relative z-10" />
        <ArrowUpRight aria-hidden="true" className="ml-auto size-5 shrink-0 text-muted transition-transform duration-300 ease-out-expo group-hover:text-accent motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
      </div>
    </div>
  )
}

function QuestionList() {
  const [params, setParams] = useSearchParams()
  const keyword = params.get('q') ?? ''
  const category = params.get('categoryId') ?? ''
  const current = Number(params.get('page') ?? 1)
  const mine = params.get('mine') === '1'
  const categories = useResource<{ categories: Category[] }>('/forum/categories')
  const query = new URLSearchParams({ page: String(current), ...(keyword ? { q: keyword } : {}), ...(category ? { categoryId: category } : {}) })
  const list = useResource<{ questions: Post[]; page: number; hasMore: boolean }>(`/forum/questions${mine ? '/mine' : ''}?${query}`)
  const pickCategory = (value: string) => setParams({ ...(keyword ? { q: keyword } : {}), ...(mine ? { mine: '1' } : {}), ...(value ? { categoryId: value } : {}) })
  const activeCategory = categories.data?.categories.find(c => c.id === category)
  const filtered = !!(keyword || category || mine)
  return <div className="space-y-6">
    <AiSearchBox onKeywordSearch={q => setParams({ ...(category ? { categoryId: category } : {}), ...(mine ? { mine: '1' } : {}), ...(q ? { q } : {}) })} />
    <div className="space-y-4 rounded-card border border-line bg-card/90 p-4 shadow-elev-1 backdrop-blur-sm sm:p-5">
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_15rem_auto] lg:items-end">
        <SearchForm key={keyword} keyword={keyword} search={q => setParams({ ...(category ? { categoryId: category } : {}), ...(mine ? { mine: '1' } : {}), ...(q ? { q } : {}) })} />
        <div className="relative">
          <Select label="Kategori" value={category} onChange={e => pickCategory(e.target.value)} className={cx('!rounded-full', category && '!border-brand-solid !bg-brand-soft !pl-9 font-semibold')}>
            <option value="">Tüm kategoriler</option>
            {categories.data?.categories.map(c => <option key={c.id} value={c.id}>{c.labelTr}</option>)}
          </Select>
          {activeCategory && <CategoryDot code={activeCategory.code} className="pointer-events-none absolute bottom-[17px] left-4" />}
        </div>
        <label className="group flex min-h-11 cursor-pointer items-center gap-3 rounded-full px-1 text-sm font-medium text-ink">
          <input type="checkbox" className="peer sr-only" checked={mine} onChange={e => setParams({ ...(keyword ? { q: keyword } : {}), ...(category ? { categoryId: category } : {}), ...(e.target.checked ? { mine: '1' } : {}) })} />
          <span aria-hidden="true" className={cx('relative inline-flex h-7 w-12 shrink-0 items-center rounded-full p-0.5 transition-colors duration-200 peer-focus-visible:outline peer-focus-visible:outline-[3px] peer-focus-visible:outline-offset-2 peer-focus-visible:outline-ring', mine ? 'bg-brand-solid' : 'bg-ink-300 group-hover:bg-ink-400 dark:bg-ink-700')}>
            <span className={cx('grid size-6 place-items-center rounded-full bg-white shadow-elev-1 transition-transform duration-200 ease-spring', mine && 'translate-x-5')}>
              <Check className={cx('size-3.5 text-brand-solid transition-opacity', mine ? 'opacity-100' : 'opacity-0')} strokeWidth={3} />
            </span>
          </span>
          Yalnızca sorularım
        </label>
      </div>
      {!!categories.data?.categories.length && <CategoryChips categories={categories.data.categories} value={category} onPick={pickCategory} allLabel="Tümü" />}
    </div>
    {categories.loading && <p role="status" className="sr-only">Yükleniyor…</p>}
    <ResourceState {...categories} loading={false} />
    <ResourceState {...list} loading={false} />
    {list.loading && <QuestionListSkeleton />}
    {list.data && <>
      {!list.data.questions.length && (
        <EmptyState
          icon={<MessageCircleQuestion />}
          title="Bu filtrelerde henüz soru yok."
          description={filtered ? 'Aramayı ya da filtreleri değiştirerek başka sorulara göz atabilirsin.' : 'Forumun ilk sorusunu sen sor; topluluk yanıtlarıyla burada.'}
          action={<LinkButton to="/forum/yeni" variant="soft"><PenLine aria-hidden="true" />İlk soruyu sen sor</LinkButton>}
        />
      )}
      <div className="grid gap-4">{list.data.questions.map(q => <QuestionCard key={q.id} q={q} />)}</div>
      <Pagination page={list.data.page} hasMore={list.data.hasMore} change={page => setParams({ ...(keyword ? { q: keyword } : {}), ...(category ? { categoryId: category } : {}), ...(mine ? { mine: '1' } : {}), page: String(page) })} />
    </>}
  </div>
}

function SearchForm({ keyword, search }: { keyword: string; search: (q: string) => void }) {
  const [draft, setDraft] = useState(keyword)
  return <form role="search" aria-label="Forum araması" className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:items-end" onSubmit={e => { e.preventDefault(); search(draft.trim()) }}>
    <div className="relative">
      <Input label="Forumda ara" type="search" value={draft} maxLength={200} onChange={e => setDraft(e.target.value)} placeholder="Başlık, soru veya yanıtta ara" className="!rounded-full !pl-10" />
      <Search aria-hidden="true" className="pointer-events-none absolute bottom-3 left-3.5 size-5 text-muted" />
    </div>
    <div className="flex gap-3 sm:contents">
      <Button type="submit" className="flex-1 !rounded-full sm:flex-none">Ara</Button>
      <Button variant="secondary" className="flex-1 !rounded-full sm:flex-none" onClick={() => { setDraft(''); search('') }}><X aria-hidden="true" />Aramayı temizle</Button>
    </div>
  </form>
}

function QuestionDetail() {
  const { id } = useParams()
  const [params, setParams] = useSearchParams()
  const detail = useResource<Detail>(`/forum/questions/${id}?page=${params.get('page') ?? 1}`)
  const session = useStudentSession()
  const navigate = useNavigate()
  const answer = useAction()
  const [body, setBody] = useState('')
  const options = useDisclosure()
  if (!detail.data) return <>{detail.loading && <DetailSkeleton />}<ResourceState {...detail} loading={false} /></>
  const q = detail.data.question
  const owner = q.authorId === session?.user.id
  const hasOptions = owner || !q.hiddenAt
  return <div className="space-y-8 motion-safe:animate-fade-up">
    <div className={cardClasses({}, 'relative isolate overflow-hidden !p-6 sm:!p-8')}>
      <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-32 bg-mint-glow opacity-60 dark:opacity-15" />
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-3 gap-y-2">
          {q.category && <CategoryTag category={q.category} />}
          <Stamp label={relativeDate(q.createdAt)} />
        </div>
        {hasOptions && <OptionsToggle label="Soru seçenekleri" open={options.open} controls={options.id} onToggle={options.toggle} />}
      </div>
      <h2 className="mt-4 text-title-lg sm:text-[2rem] sm:leading-[2.5rem]">{q.title}</h2>
      <div className="mt-4"><AuthorLine author={q.author} createdAt={q.createdAt} size="md" /></div>
      {q.hiddenAt && <div className="mt-5"><Alert variant="info" title="Gönderi gizli" /></div>}
      <p className="mt-6 max-w-[70ch] whitespace-pre-wrap border-t border-line pt-6 text-body leading-relaxed text-ink">{q.body}</p>
      {hasOptions && <OptionsTray id={options.id} open={options.open}>
        {owner && <div className="flex flex-wrap items-start gap-2">
          <LinkButton to={`/forum/${q.id}/duzenle`} variant="secondary"><PenLine aria-hidden="true" />Soruyu düzenle</LinkButton>
          <DeleteAction onDelete={async () => { await contentRequest(`/forum/posts/${q.id}`, { method: 'DELETE' }); navigate('/forum') }}>Soruyu sil</DeleteAction>
        </div>}
        {!q.hiddenAt && <div className="flex flex-wrap items-start gap-1">
          <ReportButton key={q.id} targetType="POST" targetId={q.id} label="Soruyu bildir" />
          {q.authorId !== session?.user.id && <ReportButton key={q.authorId} targetType="USER" targetId={q.authorId} label="Yazarı bildir" />}
        </div>}
      </OptionsTray>}
    </div>

    <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-start">
      <div className="min-w-0">
        <div className="mb-5 flex items-center gap-3">
          <h2 className="text-title">Yanıtlar</h2>
          <span aria-hidden="true" className="h-px flex-1 bg-line" />
        </div>
        {!detail.data.answers.length && <p className="flex items-center gap-3 rounded-card border border-dashed border-line-strong/50 bg-card px-5 py-6 text-sm text-muted"><MessageCircle aria-hidden="true" className="size-5 shrink-0 text-accent" />Henüz yanıt yok. İlk yanıtı sen yaz.</p>}
        {!!detail.data.answers.length && <div className="relative space-y-5">
          <div aria-hidden="true" className="absolute bottom-8 left-[19px] top-8 w-0.5 rounded-full bg-gradient-to-b from-brand-line via-line to-transparent sm:left-[23px]" />
          {detail.data.answers.map(a => <Answer key={a.id} post={a} own={a.authorId === session?.user.id} byAsker={a.authorId === q.authorId} reload={detail.reload} />)}
        </div>}
        <Pagination page={detail.data.page} hasMore={detail.data.hasMore} change={page => setParams({ page: String(page) })} />
      </div>

      <aside className="lg:sticky lg:top-24">
        <Card className="relative isolate overflow-hidden">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 bg-mint-glow opacity-50 dark:opacity-15" />
          <h2 className="mb-5 flex items-center gap-3 text-title-sm">
            <span aria-hidden="true" className="grid size-9 place-items-center rounded-xl bg-brand-800 text-mint shadow-elev-1"><PenLine className="size-[1.125rem]" /></span>
            Yanıt yaz
          </h2>
          <Form onSubmit={e => { e.preventDefault(); void answer.run(async () => { await contentRequest(`/forum/questions/${id}/answers`, { method: 'POST', body: JSON.stringify({ body }) }); setBody(''); detail.reload() }) }}>
            <div className="relative"><Textarea label="Yanıtınız" value={body} onChange={e => setBody(e.target.value)} required maxLength={6000} rows={6} /><Counter value={body.length} max={6000} /></div>
            <Button type="submit" loading={answer.busy} className="w-full">{!answer.busy && <Send aria-hidden="true" />}Yanıtı gönder</Button>
            {answer.error && <Alert variant="error" title="Yanıt gönderilemedi">{answer.error}</Alert>}
          </Form>
        </Card>
      </aside>
    </div>
    <ResourceState loading={detail.loading} error={detail.error} reload={detail.reload} />
  </div>
}

function Answer({ post, own, reload, byAsker = false }: { post: Post; own: boolean; reload: () => void; byAsker?: boolean }) {
  const [editing, setEditing] = useState(false)
  const [body, setBody] = useState(post.body)
  const action = useAction()
  const options = useDisclosure()
  const hasOptions = !editing && (own || !post.hiddenAt)
  return <article aria-label={`${post.author.displayName} yanıtı`} className="relative grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 motion-safe:animate-fade-up sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-4">
    <div className="flex justify-center pt-5"><Avatar name={post.author.displayName} className="!ring-4 !ring-surface" /></div>
    <Card className={cx('min-w-0 !p-5 sm:!p-6', own && '!border-brand-line')}>
      <div className="flex items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2.5 gap-y-1">
          <p className="min-w-0 text-sm text-muted"><Link className="font-semibold text-ink underline decoration-line-strong/60 underline-offset-4 hover:text-accent hover:decoration-current" to={`/profil/${post.author.id}`}>{post.author.displayName}</Link> · <time dateTime={post.createdAt}>{date(post.createdAt)}</time></p>
          {byAsker && <Badge tone="brand">Soru sahibi</Badge>}
        </div>
        {hasOptions && <OptionsToggle label="Yanıt seçenekleri" open={options.open} controls={options.id} onToggle={options.toggle} />}
      </div>
      {post.hiddenAt && <p className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-warning-soft px-2.5 py-0.5 text-xs font-semibold leading-5 text-warning-fg ring-1 ring-inset ring-warning-line"><EyeOff aria-hidden="true" className="size-3.5" />Bu yanıt moderasyon nedeniyle gizli.</p>}
      {editing ? <div className="mt-4"><Form onSubmit={e => { e.preventDefault(); void action.run(async () => { await contentRequest(`/forum/posts/${post.id}`, { method: 'PATCH', body: JSON.stringify({ body }) }); setEditing(false); reload() }) }}>
        <div className="relative"><Textarea label="Yanıtı düzenle" value={body} onChange={e => setBody(e.target.value)} required maxLength={6000} rows={5} /><Counter value={body.length} max={6000} /></div>
        <div className="flex flex-wrap gap-3"><Button type="submit" loading={action.busy}>Kaydet</Button><Button variant="secondary" onClick={() => { setEditing(false); setBody(post.body) }}>Vazgeç</Button></div>
      </Form></div> : <p className="mt-3 whitespace-pre-wrap leading-relaxed text-ink">{post.body}</p>}
      {action.error && <div className="mt-4"><Alert variant="error" title="Yanıt kaydedilemedi">{action.error}</Alert></div>}
      {hasOptions && <OptionsTray id={options.id} open={options.open}>
        {own && <div className="flex flex-wrap items-start gap-2">
          <Button variant="secondary" onClick={() => { options.close(); setEditing(true) }}><PenLine aria-hidden="true" />Yanıtı düzenle</Button>
          <DeleteAction onDelete={async () => { await contentRequest(`/forum/posts/${post.id}`, { method: 'DELETE' }); reload() }}>Yanıtı sil</DeleteAction>
        </div>}
        {!post.hiddenAt && <div className="flex flex-wrap items-start gap-1">
          <ReportButton targetType="POST" targetId={post.id} label="Yanıtı bildir" />
          {!own && <ReportButton targetType="USER" targetId={post.authorId} label="Yanıt yazarını bildir" />}
        </div>}
      </OptionsTray>}
    </Card>
  </article>
}

function EditQuestion() {
  const { id } = useParams()
  const detail = useResource<Detail>(`/forum/questions/${id}`)
  const session = useStudentSession()
  if (!detail.data) return <ResourceState {...detail} />
  if (detail.data.question.authorId !== session?.user.id) return <Alert variant="error" title="Bu soruyu düzenleme yetkiniz yok" />
  return <QuestionEditor key={detail.data.question.id} question={detail.data.question} />
}

function QuestionPreview({ category, title, body, authorName }: { category?: Category; title: string; body: string; authorName: string }) {
  const tone = categoryTone(category?.code)
  return (
    <div aria-hidden="true" className="pointer-events-none select-none">
      <p className="mb-3 text-eyebrow uppercase text-muted">Önizleme</p>
      <div className={cardClasses({}, '!p-5 shadow-elev-2')}>
        <div className="flex items-center gap-3">
          <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5 ring-1 ring-inset', tone.tag)}>
            <span className={cx('size-1.5 rounded-full', tone.dot)} />
            {category?.labelTr ?? 'Kategori'}
          </span>
          <span className="text-xs font-medium text-muted">Bugün</span>
        </div>
        <div className={cx('mt-3 text-title-sm', title ? 'text-ink' : 'text-muted/70')}>{title || 'Sorunun başlığı'}</div>
        <div className={cx('mt-2 max-h-48 overflow-hidden whitespace-pre-wrap text-sm leading-relaxed text-muted', body.length > 260 && 'excerpt-fade')}>{body || 'Sorunun ayrıntıları burada görünecek.'}</div>
        <div className="mt-4 flex items-center gap-3 border-t border-line pt-4">
          <Avatar name={authorName} size="sm" />
          <span className="text-sm font-semibold text-ink">{authorName}</span>
        </div>
      </div>
    </div>
  )
}

function QuestionEditor({ question }: { question?: Post }) {
  const categories = useResource<{ categories: Category[] }>('/forum/categories')
  const [title, setTitle] = useState(question?.title ?? '')
  const [body, setBody] = useState(question?.body ?? '')
  const [categoryId, setCategoryId] = useState(question?.category?.id ?? '')
  const action = useAction()
  const navigate = useNavigate()
  const chosen = categories.data?.categories.find(c => c.id === categoryId)
  return <div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start lg:gap-8">
    <Card className="min-w-0">
      <h2 className="mb-6 flex items-center gap-3 text-title">
        <span aria-hidden="true" className="grid size-10 place-items-center rounded-xl bg-brand-800 text-mint shadow-elev-1"><MessageCircleQuestion className="size-5" /></span>
        {question ? 'Soruyu düzenle' : 'Yeni soru'}
      </h2>
      {categories.loading && <p role="status" className="sr-only">Yükleniyor…</p>}
      <ResourceState {...categories} loading={false} />
      <Form onSubmit={e => { e.preventDefault(); void action.run(async () => {
        const result = await contentRequest<{ question?: Post; post?: Post }>(question ? `/forum/posts/${question.id}` : '/forum/questions', { method: question ? 'PATCH' : 'POST', body: JSON.stringify({ title, body, categoryId }) })
        navigate(`/forum/${(result.question ?? result.post)!.id}`)
      }) }}>
        <div className="relative"><Input label="Başlık" value={title} onChange={e => setTitle(e.target.value)} required maxLength={180} /><Counter value={title.length} max={180} /></div>
        <div className="space-y-3">
          <div className="relative">
            <Select label="Kategori" value={categoryId} onChange={e => setCategoryId(e.target.value)} required className={cx(chosen && '!pl-9')}>
              <option value="">Kategori seçin</option>
              {categories.data?.categories.map(c => <option key={c.id} value={c.id}>{c.labelTr}</option>)}
            </Select>
            {chosen && <CategoryDot code={chosen.code} className="pointer-events-none absolute bottom-[17px] left-4" />}
          </div>
          {!!categories.data?.categories.length && <CategoryChips categories={categories.data.categories} value={categoryId} onPick={setCategoryId} />}
        </div>
        <div className="relative"><Textarea label="Soru" value={body} onChange={e => setBody(e.target.value)} required maxLength={6000} rows={8} /><Counter value={body.length} max={6000} /></div>
        <div className="flex flex-wrap gap-3 border-t border-line pt-5">
          <Button type="submit" size="lg" loading={action.busy} disabled={!categories.data}>{question ? 'Değişiklikleri kaydet' : 'Soruyu yayınla'}</Button>
          <LinkButton variant="secondary" size="lg" to={question ? `/forum/${question.id}` : '/forum'}>Vazgeç</LinkButton>
        </div>
        {action.error && <Alert variant="error" title="Soru kaydedilemedi">{action.error}</Alert>}
      </Form>
    </Card>
    <div className="hidden lg:sticky lg:top-24 lg:block">
      <QuestionPreview category={chosen} title={title} body={body} authorName={question?.author.displayName ?? 'Sen'} />
      <p className="mt-4 flex items-start gap-2 px-1 text-sm leading-relaxed text-muted">
        <Search aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
        Net bir başlık, yapay zekâ aramasının sorunu doğru eşleştirmesine yardım eder.
      </p>
    </div>
  </div>
}
