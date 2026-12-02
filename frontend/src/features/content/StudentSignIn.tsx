import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Eye, EyeOff, Lock, MessagesSquare, ShieldCheck, Users } from 'lucide-react'
import { LogoMark } from '../../components/layout/Logo'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Form } from '../../components/ui/Form'
import { Input } from '../../components/ui/FormControls'
import { LinkButton } from '../../components/ui/LinkButton'
import { signIn, errorMessage } from './session'

const points = [
  { Icon: ShieldCheck, text: 'Yalnızca doğrulanmış @itu.edu.tr hesapları' },
  { Icon: Users, text: 'Yol, ev ve forum için tek hesap' },
  { Icon: MessagesSquare, text: 'Her içerik moderatörlere bildirilebilir' },
] as const

// Temporary content-page sign-in adapter until the shared authentication screens land.
export function StudentSignIn() {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  return (
    <div className="grid overflow-hidden rounded-4xl border border-line bg-card shadow-elev-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <div className="relative isolate flex flex-col justify-between gap-8 overflow-hidden bg-brand-hero p-6 text-white sm:p-8 lg:p-10">
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-6 left-8 right-0 -z-10 h-1 rotate-[-8deg] bg-route-dash text-mint/40" />
        <div className="flex items-center gap-3">
          <LogoMark className="size-10 ring-1 ring-white/15 rounded-xl" />
          <span className="rounded-full bg-white/10 px-3 py-1 text-eyebrow uppercase text-mint ring-1 ring-inset ring-white/15">Yalnızca İTÜ’lüler</span>
        </div>
        <div>
          <p className="font-display text-title-lg text-white">Aynı kampüs, ortak yollar.</p>
          <ul className="mt-6 hidden space-y-3 sm:block">
            {points.map(({ Icon, text }) => (
              <li key={text} className="flex items-center gap-3 text-sm text-white/85">
                <span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-lg bg-white/10 text-mint ring-1 ring-inset ring-white/10"><Icon className="size-4" strokeWidth={2.25} /></span>
                {text}
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="space-y-6 p-6 sm:p-8 lg:p-10">
        <p className="text-body text-ink">Bu bölümü kullanmak için doğrulanmış İTÜ hesabınızla giriş yapın.</p>
        <Form aria-label="Öğrenci girişi" onSubmit={async event => {
          event.preventDefault()
          const data = new FormData(event.currentTarget)
          setBusy(true); setError('')
          try { await signIn(String(data.get('email')), String(data.get('password'))) }
          catch (e) { setError(errorMessage(e)) }
          finally { setBusy(false) }
        }}>
          <Input label="E-posta" name="email" type="email" autoComplete="username" placeholder="ad.soyad@itu.edu.tr" hint="İTÜ e-posta adresiniz (@itu.edu.tr)" required />
          <div className="relative">
            <Input label="Şifre" name="password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" className="pr-12" required />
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
          <Button type="submit" size="lg" className="w-full" loading={busy}>Giriş yap</Button>
          {error && <Alert variant="error" title="Giriş yapılamadı">{error}</Alert>}
        </Form>
        <p className="text-sm text-muted">
          Hesabın yok mu? <Link className="font-semibold text-accent underline underline-offset-2" to="/kayit">Kayıt ol</Link>
          {' · '}
          Kodun var mı? <Link className="font-semibold text-accent underline underline-offset-2" to="/dogrula">Hesabını doğrula</Link>
        </p>
        <p className="flex gap-2 text-sm text-muted">
          <Lock aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
          Oturumun sayfalar arasında korunur; paylaşımlı bir cihaz kullanıyorsan işin bitince çıkış yap.
        </p>
        <div className="border-t border-line pt-4">
          <LinkButton to="/" variant="ghost" className="-ml-3">
            <ArrowLeft aria-hidden="true" />
            Ana sayfaya dön
          </LinkButton>
        </div>
      </div>
    </div>
  )
}
