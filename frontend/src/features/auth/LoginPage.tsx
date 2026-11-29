import { useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate } from 'react-router-dom'
import { ArrowRight, Eye, EyeOff, LogOut, MessagesSquare, ShieldCheck, Users } from 'lucide-react'
import { LogoMark } from '../../components/layout/Logo'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Form } from '../../components/ui/Form'
import { Input } from '../../components/ui/FormControls'
import { LinkButton } from '../../components/ui/LinkButton'
import { ApiClientError } from '../../lib/api'
import { errorMessage, signIn, signOut, useStudentSession } from '../content/session'
import { ROLE_LABELS } from './roles'

const ITU_EMAIL = /^[a-z0-9._%+-]+@itu\.edu\.tr$/

const points = [
  { Icon: ShieldCheck, text: 'Yalnızca doğrulanmış @itu.edu.tr hesapları' },
  { Icon: Users, text: 'Yol, ev ve forum için tek hesap' },
  { Icon: MessagesSquare, text: 'Oturumun sayfalar arasında korunur' },
] as const

type LoginRouteState = { from?: string } | null

function safeRedirectTarget(from: unknown): string {
  if (typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && from !== '/giris') {
    return from
  }
  return '/'
}

export function LoginPage() {
  const session = useStudentSession()
  const navigate = useNavigate()
  const state = useLocation().state as LoginRouteState
  const [errors, setErrors] = useState<{ email?: string; password?: string }>({})
  const [failure, setFailure] = useState<{ message: string; unverifiedEmail?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const rawEmail = String(data.get('email') ?? '')
    const normalizedEmail = rawEmail.trim().toLowerCase()
    const password = String(data.get('password') ?? '')

    const found: { email?: string; password?: string } = {}
    if (!normalizedEmail) found.email = 'E-posta adresini gir.'
    else if (normalizedEmail.length > 254 || !ITU_EMAIL.test(normalizedEmail)) {
      found.email = 'Yalnızca @itu.edu.tr uzantılı e-posta adresleri kabul edilir.'
    }
    if (!password) found.password = 'Şifreni gir.'

    setErrors(found)
    setFailure(null)
    if (found.email || found.password) {
      (form.elements.namedItem(found.email ? 'email' : 'password') as HTMLInputElement | null)?.focus()
      return
    }

    setBusy(true)
    try {
      await signIn(normalizedEmail, password)
      navigate(safeRedirectTarget(state?.from), { replace: true })
    } catch (error) {
      const unverified = error instanceof ApiClientError && error.code === 'EMAIL_NOT_VERIFIED'
      setFailure({ message: errorMessage(error), unverifiedEmail: unverified ? normalizedEmail : undefined })
      setBusy(false)
    }
  }

  if (session) {
    return (
      <PageLayout eyebrow="İTÜ HESABI" title="Giriş yap" description="Hesabın şu anda açık. İstediğin bölüme geçebilir veya çıkış yapabilirsin.">
        <Card className="max-w-lg space-y-6">
          <div className="flex items-center gap-4">
            <Avatar name={session.user.displayName} size="lg" />
            <div className="min-w-0">
              <p className="truncate font-display text-title-sm text-ink">{session.user.displayName}</p>
              <div className="mt-1">
                <Badge tone="brand">{ROLE_LABELS[session.user.role]}</Badge>
              </div>
            </div>
          </div>
          <Alert variant="success" title="Oturum açık">
            Tüm bölümlerde oturumun korunuyor. Paylaşımlı bir cihaz kullanıyorsan işin bitince çıkış yapmayı unutma.
          </Alert>
          <div className="flex flex-wrap items-center gap-3">
            <LinkButton to="/profil">
              Profilime git
              <ArrowRight aria-hidden="true" />
            </LinkButton>
            <LinkButton to="/" variant="secondary">Ana sayfa</LinkButton>
            <Button variant="ghost" onClick={signOut}>
              <LogOut aria-hidden="true" />
              Çıkış yap
            </Button>
          </div>
        </Card>
      </PageLayout>
    )
  }

  return (
    <PageLayout eyebrow="İTÜ HESABI" title="Giriş yap" description="Doğrulanmış @itu.edu.tr hesabınla giriş yap. Oturumun sayfalar arasında korunur.">
      <div className="grid overflow-hidden rounded-4xl border border-line bg-card shadow-elev-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="relative isolate flex flex-col justify-between gap-8 overflow-hidden bg-brand-hero p-6 text-white sm:p-8 lg:p-10">
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-6 left-8 right-0 -z-10 h-1 rotate-[-8deg] bg-route-dash text-mint/40" />
          <div className="flex items-center gap-3">
            <LogoMark className="size-10 rounded-xl ring-1 ring-white/15" />
            <span className="rounded-full bg-white/10 px-3 py-1 text-eyebrow uppercase text-mint ring-1 ring-inset ring-white/15">Yalnızca İTÜ’lüler</span>
          </div>
          <div>
            <p className="font-display text-title-lg text-white">Tekrar hoş geldin.</p>
            <ul className="mt-6 hidden space-y-3 sm:block">
              {points.map(({ Icon, text }) => (
                <li key={text} className="flex items-center gap-3 text-sm text-white/85">
                  <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-mint ring-1 ring-inset ring-white/10">
                    <Icon className="size-4" strokeWidth={2.25} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="space-y-6 p-6 sm:p-8 lg:p-10">
          <Form aria-label="Giriş formu" noValidate onSubmit={submit}>
            <Input
              label="İTÜ e-posta adresi"
              name="email"
              type="email"
              inputMode="email"
              autoComplete="username"
              autoCapitalize="none"
              spellCheck={false}
              placeholder="ad.soyad@itu.edu.tr"
              required
              error={errors.email}
            />
            <div className="relative">
              <Input
                label="Şifre"
                name="password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                className="pr-12"
                required
                error={errors.password}
              />
              <button
                type="button"
                aria-label="Girdiğin şifreyi göster"
                aria-pressed={showPassword}
                onClick={() => setShowPassword(value => !value)}
                className="absolute right-0 top-[1.625rem] grid size-11 place-items-center rounded-control text-muted transition-colors hover:text-ink"
              >
                {showPassword ? <EyeOff aria-hidden="true" className="size-5" /> : <Eye aria-hidden="true" className="size-5" />}
              </button>
            </div>
            <Button type="submit" size="lg" loading={busy} className="w-full">Giriş yap</Button>
            {failure && (
              <Alert variant="error" title="Giriş yapılamadı">
                {failure.message}
                {failure.unverifiedEmail && (
                  <p className="mt-2">
                    E-postanı doğrulamak için{' '}
                    <Link className="font-semibold text-accent underline underline-offset-2" to="/dogrula" state={{ email: failure.unverifiedEmail }}>
                      doğrulama sayfasına git
                    </Link>
                    .
                  </p>
                )}
              </Alert>
            )}
          </Form>
          <p className="border-t border-line pt-5 text-sm text-muted">
            Hesabın yok mu? <Link className="font-semibold text-accent underline underline-offset-2" to="/kayit">Kayıt ol</Link>
            {' · '}
            Kodun var mı? <Link className="font-semibold text-accent underline underline-offset-2" to="/dogrula">Hesabını doğrula</Link>
          </p>
        </div>
      </div>
    </PageLayout>
  )
}
