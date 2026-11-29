import { useEffect, useState } from 'react'

const pad = (value: number) => String(value).padStart(2, '0')

/** "04:09" · "1:05:09" · "2 g 04 sa" */
export function formatCountdown(ms: number) {
  const total = Math.ceil(Math.max(0, ms) / 1000)
  const days = Math.floor(total / 86_400)
  const hours = Math.floor((total % 86_400) / 3_600)
  const minutes = Math.floor((total % 3_600) / 60)
  const seconds = total % 60
  if (days > 0) return `${days} g ${pad(hours)} sa`
  if (hours > 0) return `${hours}:${pad(minutes)}:${pad(seconds)}`
  return `${pad(minutes)}:${pad(seconds)}`
}

export type Countdown = {
  /** Milliseconds left, never negative. */
  remaining: number
  expired: boolean
  /** Less than 10 minutes left. */
  urgent: boolean
  /** 1 → 0 share of the time left since the component mounted (for drain bars). */
  fraction: number
  label: string
}

/** Ticks once per second until `target` passes, then stops. Interval is cleared on unmount / target change. */
export function useCountdown(target: string | null): Countdown {
  const targetMs = target ? Date.parse(target) : Number.NaN
  const valid = Number.isFinite(targetMs)
  const [now, setNow] = useState(() => Date.now())
  const [startedAt] = useState(() => Date.now())

  useEffect(() => {
    if (!valid) return
    const id = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= targetMs) window.clearInterval(id)
    }, 1000)
    return () => window.clearInterval(id)
  }, [targetMs, valid])

  const remaining = valid ? Math.max(0, targetMs - now) : 0
  const span = valid ? Math.max(1, targetMs - startedAt) : 1
  return {
    remaining,
    expired: valid && remaining === 0,
    urgent: remaining < 10 * 60_000,
    fraction: valid ? Math.min(1, remaining / span) : 0,
    label: formatCountdown(remaining),
  }
}
