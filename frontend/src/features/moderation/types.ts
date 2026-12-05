import type { BadgeTone } from '../../components/ui/Badge'
import type { StudentRole } from '../content/session'

export type ModerationSource = 'USER' | 'AI'
export type ModerationStatus = 'ACTIVE' | 'SOLVED'
export type ModerationTargetType = 'USER' | 'TRIP' | 'HOUSING' | 'POST'
export type ModerationResolution =
  | 'DISMISSED'
  | 'CONTENT_HIDDEN'
  | 'CONTENT_DELETED'
  | 'USER_WARNED'
  | 'USER_SUSPENDED'
export type ModerationAction = 'DISMISS' | 'HIDE_CONTENT' | 'WARN_USER' | 'SUSPEND_USER'

export type ModerationUserSummary = {
  id: string
  displayName: string
  role: StudentRole
  status: 'ACTIVE' | 'SUSPENDED'
}

export type ModerationTarget =
  | { type: 'USER'; id: string; displayName: string; role: StudentRole; status: 'ACTIVE' | 'SUSPENDED'; bio: string | null }
  | {
      type: 'TRIP'
      id: string
      originCity: string
      destinationCity: string
      departureAt: string
      status: string
      description: string | null
      driver: ModerationUserSummary
    }
  | {
      type: 'HOUSING'
      id: string
      title: string
      description: string
      listingType: 'HAVE_ROOM' | 'NEED_ROOM'
      district: string
      status: string
      hiddenAt: string | null
      author: ModerationUserSummary
    }
  | {
      type: 'POST'
      id: string
      kind: 'QUESTION' | 'ANSWER'
      parentPostId: string | null
      title: string | null
      body: string
      hiddenAt: string | null
      author: ModerationUserSummary
    }

export type ModerationCase = {
  id: string
  source: ModerationSource
  status: ModerationStatus
  reason: string
  aiModel: string | null
  aiScore: number | null
  aiUnavailable: boolean
  resolution: ModerationResolution | null
  resolutionNote: string | null
  resolvedAt: string | null
  createdAt: string
  updatedAt: string
  reporter: { id: string; displayName: string } | null
  reviewer: { id: string; displayName: string } | null
  targetType: ModerationTargetType | null
  targetId: string | null
  target: ModerationTarget | null
}

export type ModerationQueueCounts = {
  active: number
  activeUserReports: number
  activeAiFlags: number
  activeAiUnavailable: number
  solved: number
}

export type ModerationListResponse = {
  cases: ModerationCase[]
  counts: ModerationQueueCounts
  page: number
  hasMore: boolean
}

export type ModerationDetailResponse = {
  case: ModerationCase
  relatedOpenCaseCount: number
}

export type ModerationResolveResponse = {
  case: ModerationCase
  closedRelatedCount: number
}

export const TARGET_TYPE_LABELS: Record<ModerationTargetType, string> = {
  POST: 'Forum gönderisi',
  HOUSING: 'Barınma ilanı',
  TRIP: 'Yolculuk',
  USER: 'Kullanıcı',
}

export const RESOLUTION_META: Record<ModerationResolution, { label: string; tone: BadgeTone }> = {
  DISMISSED: { label: 'Reddedildi', tone: 'neutral' },
  CONTENT_HIDDEN: { label: 'İçerik gizlendi', tone: 'warning' },
  CONTENT_DELETED: { label: 'İçerik silindi', tone: 'neutral' },
  USER_WARNED: { label: 'Kullanıcı uyarıldı', tone: 'info' },
  USER_SUSPENDED: { label: 'Kullanıcı askıya alındı', tone: 'danger' },
}

export function sourceBadge(item: Pick<ModerationCase, 'source' | 'aiUnavailable' | 'aiScore'>): {
  label: string
  tone: BadgeTone
} {
  if (item.source === 'USER') {
    return { label: 'Kullanıcı bildirimi', tone: 'info' }
  }
  if (item.aiUnavailable) {
    return { label: 'Yapay zeka erişilemedi', tone: 'warning' }
  }
  const pct = item.aiScore !== null ? ` (%${Math.round(item.aiScore * 100)})` : ''
  return { label: `Yapay zeka uyarısı${pct}`, tone: 'danger' }
}

export function targetInternalLink(target: ModerationTarget | null): string | null {
  if (!target) return null
  if (target.type === 'POST') return `/forum/${target.parentPostId ?? target.id}`
  if (target.type === 'HOUSING') return `/barinma/${target.id}`
  if (target.type === 'TRIP') return `/yolculuklar/${target.id}`
  return `/profil/${target.id}`
}

export function canHideTarget(target: ModerationTarget | null): boolean {
  return target?.type === 'POST' || target?.type === 'HOUSING'
}
