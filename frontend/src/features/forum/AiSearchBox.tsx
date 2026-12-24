import { useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, MessageSquareQuote, PenLine, Search, SearchX, Sparkles } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { buttonClasses } from '../../components/ui/buttonStyles'
import { cx } from '../../components/ui/cx'
import { Input } from '../../components/ui/FormControls'
import { ApiClientError } from '../../lib/api'
import { contentRequest, errorMessage } from '../content/session'
import { AiResultsSkeleton, Counter } from './ForumVisuals'

// AI search box (WBS-23.3) on top of GET /api/forum/ai-search (docs/AiForumSearch.md).
type Result = { questionId: string; title: string; excerpt: string; matchedAnswer: boolean; link: string }
type State = { kind: 'idle' } | { kind: 'results'; results: Result[] } | { kind: 'unavailable' | 'error'; message: string }

/** Example prompts. Clicking one only fills the input. */
const EXAMPLES = [
  'Yaz okulunda hangi dersler açılıyor?',
  'Merkez kütüphane sınav haftasında gece açık mı?',
  'Erasmus başvurusunda hangi dil sınavı geçerli?',
  'Ayazağa’dan Taşkışla’ya en hızlı nasıl giderim?',
] as const

const resultDelays = ['[animation-delay:0ms]', '[animation-delay:60ms]', '[animation-delay:120ms]', '[animation-delay:180ms]', '[animation-delay:240ms]', '[animation-delay:300ms]'] as const

export function AiSearchBox({ onKeywordSearch }: { onKeywordSearch: (keyword: string) => void }) {
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState(false)
  const [state, setState] = useState<State>({ kind: 'idle' })
  const inputRef = useRef<HTMLInputElement>(null)
  const keywordButton = <Button variant="secondary" onClick={() => onKeywordSearch(query.trim().slice(0, 200))}><Search aria-hidden="true" />Anahtar kelimeyle ara</Button>

  return (
    <div className="relative isolate overflow-clip rounded-[1.75rem] bg-brand-line/80 p-[1.5px] shadow-[0_28px_60px_-28px_rgb(33_116_105_/_0.6)] dark:bg-brand-line">
      {/* overflow-clip, not hidden: the orbit is 3× wider than the card, and an overflow-hidden box can still be scrolled sideways (e.g. by focus or scrollIntoView). */}
      <div aria-hidden="true" className="ai-orbit motion-safe:animate-spin-slow" />
      <div className="overflow-hidden rounded-[calc(1.75rem-1.5px)] bg-card">
        <div className="dark ai-hero relative isolate px-5 py-7 text-ink sm:px-8 sm:py-9">
          <p className="flex items-center gap-2 text-eyebrow uppercase text-mint">
            <Sparkles aria-hidden="true" className="size-4" strokeWidth={2.25} />
            Yapay zekâ destekli arama
          </p>
          <p className="mt-3 max-w-2xl font-display text-title-lg text-ink sm:text-[2.125rem] sm:leading-[2.625rem]">Merak ettiğini sor; belki biri çoktan yanıtlamıştır.</p>

          <form role="search" aria-label="Yapay zekâ ile forum araması" className="mt-6 grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-start" onSubmit={async event => {
            event.preventDefault()
            setBusy(true)
            try {
              const data = await contentRequest<{ results: Result[] }>(`/forum/ai-search?${new URLSearchParams({ q: query.trim() })}`)
              setState({ kind: 'results', results: data.results })
            } catch (error) {
              const unavailable = error instanceof ApiClientError && error.code === 'AI_SEARCH_UNAVAILABLE'
              setState({ kind: unavailable ? 'unavailable' : 'error', message: errorMessage(error) })
            } finally {
              setBusy(false)
            }
          }}>
            <div className="relative">
              <Input
                ref={inputRef}
                label="Sorunu kendi cümlelerinle sor"
                hint="Yapay zekâ benzer soruları ve yanıtları bulur."
                value={query}
                maxLength={300}
                required
                onChange={event => setQuery(event.target.value)}
                placeholder="Örneğin: Yemekhane hafta sonu açık mı?"
                className="!min-h-14 !rounded-2xl !pl-12 !text-lead"
              />
              <Sparkles aria-hidden="true" className="pointer-events-none absolute left-4 top-11 size-5 text-mint" />
              <Counter value={query.length} max={300} />
            </div>
            <Button type="submit" size="lg" loading={busy} disabled={!query.trim()} className="!min-h-14 !rounded-2xl sm:mt-[1.625rem]">
              {!busy && <Sparkles aria-hidden="true" />}
              Yapay zekâyla ara
            </Button>
          </form>

          <div role="group" aria-label="Örnek sorular" className="-mx-5 mt-5 flex items-center gap-2 overflow-x-auto px-5 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0">
            <span aria-hidden="true" className="mr-1 shrink-0 text-caption text-muted">Örnekler</span>
            {EXAMPLES.map(text => (
              <button
                key={text}
                type="button"
                onClick={() => { setQuery(text); inputRef.current?.focus() }}
                className="inline-flex min-h-11 shrink-0 items-center rounded-full bg-white/[0.06] px-4 text-sm text-ink ring-1 ring-inset ring-white/15 transition-[background-color,box-shadow] duration-150 hover:bg-white/[0.12] hover:ring-mint/50"
              >
                {text}
              </button>
            ))}
          </div>
        </div>

        {(busy || state.kind !== 'idle') && (
          <div className="border-t border-line px-5 py-6 sm:px-8 sm:py-7">
            {busy && <AiResultsSkeleton />}

            {!busy && state.kind === 'results' && state.results.length > 0 && <div className="space-y-4 motion-safe:animate-fade-in">
              <div className="flex items-center gap-3">
                <h2 className="text-title-sm">İlgili gönderiler</h2>
                <span aria-hidden="true" data-label={`${state.results.length} sonuç`} className="rounded-full bg-subtle px-2.5 py-0.5 text-xs font-semibold leading-5 text-muted before:content-[attr(data-label)]" />
              </div>
              <ul className="grid gap-3 md:grid-cols-2">{state.results.map((result, index) => (
                <li key={result.questionId} className={cx('group relative flex flex-col rounded-2xl border border-line bg-surface/60 p-4 transition-[border-color,background-color,box-shadow,transform] duration-300 ease-out-expo hover:border-brand-line hover:bg-card hover:shadow-elev-2 motion-safe:animate-fade-up motion-safe:hover:-translate-y-0.5 sm:p-5', resultDelays[index % resultDelays.length])}>
                  <div className="mb-2.5 flex items-center gap-2">
                    <Badge tone="brand" icon={<Sparkles />}>Yapay zekâ önerisi</Badge>
                    <ArrowUpRight aria-hidden="true" className="ml-auto size-5 shrink-0 text-muted transition-transform duration-300 ease-out-expo group-hover:text-accent motion-safe:group-hover:-translate-y-0.5 motion-safe:group-hover:translate-x-0.5" />
                  </div>
                  <Link className="font-semibold leading-snug text-ink after:absolute after:inset-0 after:rounded-2xl after:content-[''] hover:text-accent" to={result.link}>{result.title}</Link>
                  <p className={cx('mt-2 line-clamp-3 text-sm leading-relaxed text-muted', result.matchedAnswer && 'rounded-xl bg-info-soft px-3 py-2 text-info-fg ring-1 ring-inset ring-info-line')}>
                    {result.matchedAnswer && <MessageSquareQuote aria-hidden="true" className="-mt-0.5 mr-1.5 inline size-4" />}
                    {result.matchedAnswer ? 'Bir yanıtta: ' : ''}{result.excerpt}
                  </p>
                </li>
              ))}</ul>
            </div>}

            {!busy && state.kind === 'results' && !state.results.length && <div className="flex flex-col gap-4 motion-safe:animate-fade-in sm:flex-row sm:items-center sm:gap-5">
              <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-brand-soft text-brand-solid ring-1 ring-inset ring-brand-line"><SearchX className="size-6" /></span>
              <p role="status" className="min-w-0 flex-1 text-sm leading-relaxed text-ink">Sorunla ilgili bir gönderi bulunamadı. Anahtar kelimeyle aramayı deneyebilir ya da soruyu sen sorabilirsin.</p>
              <div className="flex flex-wrap gap-3">{keywordButton}<Link className={buttonClasses('soft')} to="/forum/yeni"><PenLine aria-hidden="true" />Soru sor</Link></div>
            </div>}

            {!busy && state.kind === 'unavailable' && <div className="space-y-3">
              <Alert variant="info" title="Yapay zekâ araması şu an kullanılamıyor">
                {state.message.replace(/^Yapay zekâ araması şu an kullanılamıyor\.?\s*/i, '') || 'Aşağıdaki düğmeyle anahtar kelime aramasına geçebilirsin.'}
              </Alert>
              {keywordButton}
            </div>}

            {!busy && state.kind === 'error' && <Alert variant="error" title="Arama yapılamadı">{state.message}</Alert>}
          </div>
        )}
      </div>
    </div>
  )
}
