import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { Eye, EyeOff, MailCheck, ShieldCheck, Users } from 'lucide-react'
import { LogoMark } from '../../components/layout/Logo'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Form } from '../../components/ui/Form'
import { Input } from '../../components/ui/FormControls'
import { ApiClientError } from '../../lib/api'
import { errorMessage } from '../content/session'
import { signUp, type VerificationRouteState } from './authApi'
import { normalizeEmail, validateSignUp, type SignUpErrors, type SignUpValues } from './validation'

const fieldOrder: (keyof SignUpValues)[] = ['displayName', 'email', 'password', 'passwordConfirm']

const highlights = [
  { Icon: ShieldCheck, text: 'Yalnızca @itu.edu.tr e-postaları ile kayıt' },
  { Icon: MailCheck, text: 'Altı haneli e-posta koduyla hızlı doğrulama' },
  { Icon: Users, text: 'Yol, ev ve öğrenci forumuna tek hesap' },
] as const

export function SignUpPage() {
  const navigate = useNavigate()
  const [errors, setErrors] = useState<SignUpErrors>({})
  const [failure, setFailure] = useState<{ message: string; email?: string } | null>(null)
  const [busy, setBusy] = useState(false)
  const [showPassword, setShowPassword] = useState(false)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = event.currentTarget
    const data = new FormData(form)
    const values = Object.fromEntries(fieldOrder.map(name => [name, String(data.get(name) ?? '')])) as SignUpValues
    const found = validateSignUp(values)
    setErrors(found)
    setFailure(null)
    const firstInvalid = fieldOrder.find(name => found[name])
    if (firstInvalid) {
      (form.elements.namedItem(firstInvalid) as HTMLInputElement | null)?.focus()
      return
    }
    setBusy(true)
    try {
      const result = await signUp({ displayName: values.displayName.trim(), email: normalizeEmail(values.email), password: values.password })
      const state: VerificationRouteState = { email: result.user.email, emailSent: result.verificationEmailSent }
      navigate('/dogrula', { state })
    } catch (error) {
      const duplicate = error instanceof ApiClientError && error.code === 'EMAIL_ALREADY_EXISTS'
      setFailure({ message: errorMessage(error), email: duplicate ? normalizeEmail(values.email) : undefined })
      setBusy(false)
    }
  }

  return (
    <PageLayout eyebrow="İTÜ HESABI" title="Kayıt ol" description="@itu.edu.tr e-posta adresinle hesap oluştur. Kayıttan sonra e-postana gelen kodla hesabını doğrulayacaksın.">
      <div className="grid overflow-hidden rounded-4xl border border-line bg-card shadow-elev-2 lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
        <div className="relative isolate flex flex-col justify-between gap-8 overflow-hidden bg-brand-hero p-6 text-white sm:p-8 lg:p-10">
          <div aria-hidden="true" className="pointer-events-none absolute -bottom-6 left-8 right-0 -z-10 h-1 rotate-[-8deg] bg-route-dash text-mint/40" />
          <div className="flex items-center gap-3">
            <LogoMark className="size-10 rounded-xl ring-1 ring-white/15" />
            <span className="rounded-full bg-white/10 px-3 py-1 text-eyebrow uppercase text-mint ring-1 ring-inset ring-white/15">Yeni hesap</span>
          </div>
          <div>
            <p className="font-display text-title-lg text-white">Topluluğa birkaç adımda katıl.</p>
            <ul className="mt-6 hidden space-y-3 sm:block">
              {highlights.map(({ Icon, text }) => (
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
          <Form aria-label="Kayıt formu" noValidate onSubmit={submit}>
            <Input label="Görünen ad" name="displayName" autoComplete="name" maxLength={100} required error={errors.displayName} hint="Diğer öğrenciler seni bu adla görür." />
            <Input label="İTÜ e-posta adresi" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="ad@itu.edu.tr" required error={errors.email} />
            <div className="relative">
              <Input label="Şifre" name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" className="pr-12" required error={errors.password} hint="En az 8 karakter." />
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
            <Input label="Şifre (tekrar)" name="passwordConfirm" type={showPassword ? 'text' : 'password'} autoComplete="new-password" required error={errors.passwordConfirm} />
            <Button type="submit" size="lg" loading={busy} className="w-full">Kayıt ol</Button>
            {failure && (
              <Alert variant="error" title="Kayıt tamamlanamadı">
                {failure.message}
                {failure.email && (
                  <p className="mt-2">Bu hesap senin ve henüz doğrulamadıysan <Link className="font-semibold text-accent underline underline-offset-2" to="/dogrula" state={{ email: failure.email } satisfies VerificationRouteState}>doğrulama kodunu gir</Link>.</p>
                )}
              </Alert>
            )}
          </Form>
          <p className="border-t border-line pt-5 text-sm text-muted">
            Doğrulama kodun zaten var mı? <Link className="font-semibold text-accent underline underline-offset-2" to="/dogrula">Hesabını doğrula</Link>
          </p>
        </div>
      </div>
    </PageLayout>
  )
}
