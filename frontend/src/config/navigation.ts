import type { ComponentType } from 'react'
import { TripsPage } from '../features/trips/TripsPage'
import { HousingPage } from '../features/housing/HousingPage'
import { ForumPage } from '../features/forum/ForumPage'
import { ProfilePage } from '../features/profiles/ProfilePage'
import { FundingPage } from '../features/funding/FundingPage'
import { LoginPage } from '../features/auth/LoginPage'
import { AdminPage, ModerationPage } from '../features/auth/RolePages'
import { SignUpPage } from '../features/auth/SignUpPage'
import { VerifyEmailPage } from '../features/auth/VerifyEmailPage'
import { ADMIN_ROLES, MODERATOR_ROLES } from '../features/auth/roles'
import type { StudentRole } from '../features/content/session'

// Routed pages that are not shown in the main menu or as home cards.
export type StandalonePage = {
  path: string
  title: string
  page: ComponentType
  allowedRoles?: readonly StudentRole[]
}

export const standalonePages: StandalonePage[] = [
  { path: '/giris', title: 'Giriş yap', page: LoginPage },
  { path: '/kayit', title: 'Kayıt ol', page: SignUpPage },
  { path: '/dogrula', title: 'E-posta doğrulama', page: VerifyEmailPage },
  { path: '/moderasyon', title: 'Moderasyon', page: ModerationPage, allowedRoles: MODERATOR_ROLES },
  { path: '/yonetim', title: 'Yönetim', page: AdminPage, allowedRoles: ADMIN_ROLES },
]

/**
 * `symbol` is the short category label shown above the title on home cards (icons come from sectionIcons.ts).
 * `accent` holds the icon tile classes: background, text and ring, with dark-mode variants where needed.
 */
type Section = { path: string; title: string; description: string; symbol: string; accent: string; page?: ComponentType }
export const sections: Section[] = [
  {
    path: '/yolculuklar',
    page: TripsPage,
    title: 'Yol arkadaşlığı',
    description: 'İstanbul’a giden ya da İstanbul’dan yola çıkan İTÜ’lülerle yolunu paylaş.',
    symbol: 'Ulaşım',
    accent: 'bg-brand-soft text-brand-fg ring-brand-line',
  },
  {
    path: '/askida-bilet',
    page: FundingPage,
    title: 'Askıda bilet',
    description: 'Bir öğrencinin yolculuğuna anonim olarak destek ol. Dayanışma yola çıksın.',
    symbol: 'Dayanışma',
    accent: 'bg-warning-soft text-warning-fg ring-warning-line',
  },
  {
    path: '/barinma',
    page: HousingPage,
    title: 'Ev ve oda arkadaşı',
    description: 'İstanbul’da bir oda veya aynı evi paylaşacağın bir İTÜ’lü bul.',
    symbol: 'Barınma',
    accent: 'bg-info-soft text-info-fg ring-info-line',
  },
  {
    path: '/forum',
    page: ForumPage,
    title: 'Öğrenci forumu',
    description: 'Derslerden kampüs yaşamına, sorularını ve bildiklerini toplulukla paylaş.',
    symbol: 'Topluluk',
    accent: 'bg-violet-50 text-violet-800 ring-violet-200 dark:bg-violet-950 dark:text-violet-200 dark:ring-violet-900',
  },
  {
    path: '/profil',
    page: ProfilePage,
    title: 'Profilim',
    description: 'Profilini düzenle, yolculuk geçmişini ve değerlendirmelerini gör.',
    symbol: 'Hesap',
    accent: 'bg-subtle text-ink ring-line',
  },
]
