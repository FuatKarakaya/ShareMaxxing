import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Ellipsis, Sparkles } from 'lucide-react'
import { Avatar } from '../../components/ui/Avatar'
import { Button } from '../../components/ui/Button'
import { cx } from '../../components/ui/cx'
import { Skeleton, SkeletonText } from '../../components/ui/Skeleton'
import { categoryTone, date } from './forumFormat'
import type { Category, Post } from './forumTypes'

export function AuthorLine({ author, createdAt, size = 'sm', linkClassName = '' }: { author: Post['author']; createdAt: string; size?: 'sm' | 'md'; linkClassName?: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <Avatar name={author.displayName} size={size} />
      <p className="min-w-0 text-sm text-muted">
        <Link className={cx('font-semibold text-ink underline decoration-line-strong/60 underline-offset-4 hover:text-accent hover:decoration-current', linkClassName)} to={`/profil/${author.id}`}>{author.displayName}</Link>
        {' · '}
        <time dateTime={createdAt}>{date(createdAt)}</time>
      </p>
    </div>
  )
}

export function CategoryTag({ category }: { category: Category }) {
  const tone = categoryTone(category.code)
  return (
    <span className={cx('inline-flex max-w-full items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold leading-5 ring-1 ring-inset', tone.tag)}>
      <span aria-hidden="true" className={cx('size-1.5 shrink-0 rounded-full', tone.dot)} />
      {category.labelTr}
    </span>
  )
}

export function CategoryDot({ code, className = '' }: { code: string; className?: string }) {
  return <span aria-hidden="true" className={cx('size-2.5 rounded-full ring-2 ring-card', categoryTone(code).dot, className)} />
}

/** Decorative relative date ("3 gün önce"). Drawn with CSS content so it adds no text node. */
export function Stamp({ label }: { label: string }) {
  return <span aria-hidden="true" data-label={label} className="text-xs font-medium text-muted before:content-[attr(data-label)]" />
}

export function Counter({ value, max }: { value: number; max: number }) {
  return <span aria-hidden="true" className={cx('pointer-events-none absolute right-0 top-0 font-mono text-xs leading-5 tabular-nums', value >= max * 0.9 ? 'font-semibold text-warning-fg' : 'text-muted')}>{value}/{max}</span>
}

/**
 * Pointer shortcut for a category <Select>. aria-hidden + tabIndex -1: keyboard and
 * screen-reader users use the labelled Select next to it. Labels are CSS content, so no duplicate text nodes.
 */
export function CategoryChips({ categories, value, onPick, allLabel }: { categories: Category[]; value: string; onPick: (id: string) => void; allLabel?: string }) {
  const chip = (active: boolean) => cx(
    'inline-flex min-h-11 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-medium ring-1 ring-inset transition-colors duration-150 before:order-2 before:content-[attr(data-label)]',
    active ? 'bg-brand-800 text-mint ring-brand-800 dark:bg-mint dark:text-brand-900 dark:ring-mint' : 'bg-card text-ink ring-line hover:bg-subtle hover:ring-line-strong',
  )
  return (
    <div aria-hidden="true" className="-mx-1 flex gap-2 overflow-x-auto px-1 py-0.5 [scrollbar-width:none] sm:flex-wrap">
      {allLabel && <button type="button" tabIndex={-1} data-label={allLabel} onClick={() => onPick('')} className={chip(!value)} />}
      {categories.map(c => (
        <button key={c.id} type="button" tabIndex={-1} data-label={c.labelTr} onClick={() => onPick(c.id)} className={chip(value === c.id)}>
          <span className={cx('size-2 rounded-full', categoryTone(c.code).dot)} />
        </button>
      ))}
    </div>
  )
}

export function OptionsToggle({ label, open, controls, onToggle }: { label: string; open: boolean; controls: string; onToggle: () => void }) {
  return (
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cx('-mr-2 -mt-2 !rounded-full text-muted hover:text-ink', open && 'bg-subtle text-ink')}
    >
      <Ellipsis aria-hidden="true" />
    </Button>
  )
}

/**
 * The tray is always rendered and hidden with CSS when closed, so every action
 * stays in the DOM (and in jsdom tests) while the visual default is collapsed.
 */
export function OptionsTray({ id, open, children }: { id: string; open: boolean; children: ReactNode }) {
  return <div id={id} className={cx(open ? 'flex motion-safe:animate-fade-up' : 'hidden', 'mt-5 flex-col gap-3 border-t border-line pt-4')}>{children}</div>
}

const delays = ['[animation-delay:0ms]', '[animation-delay:80ms]', '[animation-delay:160ms]'] as const

export function QuestionListSkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">Yükleniyor…</p>
      <div aria-hidden="true" className="grid gap-4">
        {delays.map(delay => (
          <div key={delay} className={cx('rounded-card border border-line bg-card p-5 shadow-elev-1 motion-safe:animate-fade-in sm:p-6', delay)}>
            <div className="flex gap-2"><Skeleton className="h-6 w-24 rounded-full" /><Skeleton shape="text" className="mt-1.5 w-16" /></div>
            <Skeleton className="mt-4 h-5 w-3/5 rounded-full" />
            <SkeletonText lines={2} className="mt-4" />
            <div className="mt-5 flex items-center gap-3"><Skeleton shape="circle" className="size-8" /><Skeleton shape="text" className="w-40" /></div>
          </div>
        ))}
      </div>
    </div>
  )
}

export function DetailSkeleton() {
  return (
    <div>
      <p role="status" className="sr-only">Yükleniyor…</p>
      <div aria-hidden="true" className="space-y-8 motion-safe:animate-fade-in">
        <div className="rounded-card border border-line bg-card p-6 shadow-elev-1 sm:p-8">
          <Skeleton className="h-6 w-28 rounded-full" />
          <Skeleton className="mt-5 h-8 w-3/4 rounded-full" />
          <div className="mt-5 flex items-center gap-3"><Skeleton shape="circle" className="size-10" /><Skeleton shape="text" className="w-48" /></div>
          <SkeletonText lines={4} className="mt-8" />
        </div>
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="space-y-5">
            {delays.slice(0, 2).map(delay => (
              <div key={delay} className="grid grid-cols-[2.5rem_minmax(0,1fr)] gap-3 sm:grid-cols-[3rem_minmax(0,1fr)] sm:gap-4">
                <Skeleton shape="circle" className="mx-auto mt-5 size-10" />
                <div className="rounded-card border border-line bg-card p-5 sm:p-6"><Skeleton shape="text" className="w-1/3" /><SkeletonText lines={3} className="mt-4" /></div>
              </div>
            ))}
          </div>
          <Skeleton className="h-64 rounded-card" />
        </div>
      </div>
    </div>
  )
}

/** Shown in place of AI results while a search runs. Decorative: the submit button carries aria-busy. */
export function AiResultsSkeleton() {
  return (
    <div aria-hidden="true">
      <p className="mb-4 flex items-center gap-2 text-sm font-semibold text-accent">
        <Sparkles className="size-4 motion-safe:animate-route-pulse" />
        Benzer sorular ve yanıtlar taranıyor…
      </p>
      <div className="grid gap-3 md:grid-cols-2">
        {delays.slice(0, 2).map(delay => (
          <div key={delay} className={cx('rounded-2xl border border-line p-4 motion-safe:animate-fade-in sm:p-5', delay)}>
            <Skeleton className="h-6 w-36 rounded-full" />
            <Skeleton className="mt-4 h-4 w-4/5 rounded-full" />
            <SkeletonText lines={2} className="mt-3" />
          </div>
        ))}
      </div>
    </div>
  )
}
