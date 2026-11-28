import { useEffect, useRef, useState, type KeyboardEvent, type ReactNode } from 'react'
import { ChevronLeft, ChevronRight, CloudOff, RotateCw, Trash2, TriangleAlert } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Skeleton, SkeletonText } from '../../components/ui/Skeleton'
import { useAction } from './hooks'

const skeletonDelays = ['[animation-delay:120ms]', '[animation-delay:200ms]', '[animation-delay:280ms]'] as const

function SkeletonCard({ delay }: { delay: string }) {
  return (
    <div className={`rounded-card border border-line bg-card p-5 shadow-elev-1 motion-safe:animate-fade-in sm:p-6 ${delay}`}>
      <div className="flex items-center gap-3">
        <Skeleton shape="circle" className="size-10 shrink-0" />
        <div className="min-w-0 flex-1 space-y-2">
          <Skeleton shape="text" className="w-2/5" />
          <Skeleton shape="text" className="h-3 w-1/4" />
        </div>
        <Skeleton className="h-6 w-16 shrink-0 rounded-full" />
      </div>
      <SkeletonText lines={3} className="mt-5" />
      <div className="mt-5 flex gap-2">
        <Skeleton className="h-8 w-24 rounded-full" />
        <Skeleton className="h-8 w-20 rounded-full" />
      </div>
    </div>
  )
}

export function ResourceState({ loading, error, reload }: { loading: boolean; error: string; reload: () => void }) {
  return (
    <>
      {loading && (
        <div className="space-y-4">
          <p role="status" className="sr-only">Yükleniyor…</p>
          <div aria-hidden="true" className="grid gap-4">
            {skeletonDelays.map(delay => <SkeletonCard key={delay} delay={delay} />)}
          </div>
        </div>
      )}
      {error && (
        <div className="relative isolate overflow-hidden rounded-card border border-danger-line bg-card p-6 shadow-elev-1 motion-safe:animate-fade-up sm:p-8">
          <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-28 bg-gradient-to-b from-danger-soft to-transparent" />
          <div className="flex flex-col gap-5 sm:flex-row sm:items-start">
            <span aria-hidden="true" className="grid size-12 shrink-0 place-items-center rounded-2xl bg-danger-soft text-danger-solid ring-1 ring-inset ring-danger-line">
              <CloudOff className="size-6" strokeWidth={2} />
            </span>
            <div className="min-w-0 flex-1">
              <div role="alert" aria-atomic="true">
                <p className="text-title-sm text-danger-fg">İçerik yüklenemedi</p>
                <p className="mt-1 text-sm leading-relaxed text-ink/80">{error}</p>
              </div>
              <Button variant="secondary" className="mt-5" onClick={reload}>
                <RotateCw aria-hidden="true" />
                Tekrar dene
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

export function Pagination({ page, hasMore, change }: { page: number; hasMore: boolean; change: (page: number) => void }) {
  return (
    <nav aria-label="Sayfalar" className="mt-8 flex justify-center">
      <div className="inline-flex max-w-full items-center gap-1 rounded-full border border-line bg-card p-1 shadow-elev-1">
        <Button variant="ghost" className="!rounded-full !px-4" disabled={page <= 1} onClick={() => change(page - 1)}>
          <ChevronLeft aria-hidden="true" />
          Önceki
        </Button>
        <span aria-live="polite" className="inline-flex min-h-9 items-center whitespace-nowrap rounded-full bg-brand-soft px-4 text-sm font-semibold tabular-nums text-brand-fg ring-1 ring-inset ring-brand-line">
          Sayfa {page}
        </span>
        <Button variant="ghost" className="!rounded-full !px-4" disabled={!hasMore} onClick={() => change(page + 1)}>
          Sonraki
          <ChevronRight aria-hidden="true" />
        </Button>
      </div>
    </nav>
  )
}

export function DeleteAction({ onDelete, children = 'Sil' }: { onDelete: () => Promise<void>; children?: ReactNode }) {
  const [confirm, setConfirm] = useState(false)
  const action = useAction()
  const triggerRef = useRef<HTMLButtonElement>(null)
  const cancelRef = useRef<HTMLButtonElement>(null)
  const opened = useRef(false)

  useEffect(() => {
    if (confirm) { opened.current = true; cancelRef.current?.focus() }
    else if (opened.current) { opened.current = false; triggerRef.current?.focus() }
  }, [confirm])

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape' && !action.busy) { event.stopPropagation(); setConfirm(false) }
  }

  return (
    <div className="space-y-3">
      {!confirm ? (
        <Button ref={triggerRef} variant="danger" onClick={() => setConfirm(true)}>
          <Trash2 aria-hidden="true" />
          {children}
        </Button>
      ) : (
        <div onKeyDown={onKeyDown} className="max-w-md rounded-2xl border border-danger-line bg-danger-soft p-4 shadow-elev-1 motion-safe:animate-pop sm:p-5">
          <div className="flex gap-3">
            <span aria-hidden="true" className="grid size-10 shrink-0 place-items-center rounded-xl bg-danger-600 text-white shadow-button">
              <TriangleAlert className="size-5" strokeWidth={2.25} />
            </span>
            <p className="self-center text-sm font-medium leading-relaxed text-danger-fg">Bu içerik kalıcı olarak silinecek. Devam edilsin mi?</p>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 sm:pl-[3.25rem]">
            <Button variant="danger" loading={action.busy} onClick={() => { void action.run(onDelete) }}>Silmeyi onayla</Button>
            <Button ref={cancelRef} variant="secondary" disabled={action.busy} onClick={() => setConfirm(false)}>Vazgeç</Button>
          </div>
        </div>
      )}
      {action.error && <Alert variant="error" title="Silinemedi" className="max-w-md">{action.error}</Alert>}
    </div>
  )
}
