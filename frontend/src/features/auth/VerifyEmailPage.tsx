import { useEffect, useState, type FormEvent } from 'react'
import { useLocation } from 'react-router-dom'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Form } from '../../components/ui/Form'
import { Input } from '../../components/ui/FormControls'
import { LinkButton } from '../../components/ui/LinkButton'
import { errorMessage } from '../content/session'
import { resendVerificationCode, verifyEmail, type VerificationRouteState } from './authApi'
import { codeError, emailError, normalizeEmail } from './validation'

// Matches the backend resend cooldown (backend/src/auth/verification.ts).
export const RESEND_COOLDOWN_MS = 60_000

function useCooldown(initialUntil: number) {
  const [until, setUntil] = useState(initialUntil)
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    if (until <= Date.now()) return
    const timer = setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= until) clearInterval(timer)
    }, 1000)
    return () => clearInterval(timer)
  }, [until])
  const remaining = Math.max(0, Math.ceil((until - now) / 1000))
  return { remaining, start: () => { const start = Date.now(); setNow(start); setUntil(start + RESEND_COOLDOWN_MS) } }
}

export function VerifyEmailPage() {
  const state = useLocation().state as VerificationRouteState
  const [email, setEmail] = useState(state?.email ?? '')
  const [code, setCode] = useState('')
  const [errors, setErrors] = useState<{ email?: string; code?: string }>({})
  const [failure, setFailure] = useState('')
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState<'verify' | 'resend' | null>(null)
  const [verified, setVerified] = useState(false)
  // A code was just issued at sign-up, so the backend refuses a resend for one minute.
  const cooldown = useCooldown(state?.email ? Date.now() + RESEND_COOLDOWN_MS : 0)

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const found = { email: emailError(email), code: codeError(code) }
    setErrors(found)
    setFailure('')
    if (found.email || found.code) {
      (event.currentTarget.elements.namedItem(found.email ? 'email' : 'code') as HTMLInputElement | null)?.focus()
      return
    }
    setBusy('verify')
    try {
      await verifyEmail(normalizeEmail(email), code)
      setVerified(true)
    } catch (error) {
      setFailure(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  async function resend() {
    const found = emailError(email)
    setErrors({ email: found })
    setFailure('')
    setNotice('')
    if (found) return
    setBusy('resend')
    try {
      const result = await resendVerificationCode(normalizeEmail(email))
      setNotice(result.message)
      cooldown.start()
    } catch (error) {
      setFailure(errorMessage(error))
    } finally {
      setBusy(null)
    }
  }

  if (verified) {
    return (
      <PageLayout eyebrow="İTÜ HESABI" title="E-posta doğrulama">
        <Card className="max-w-lg space-y-6">
          <Alert variant="success" title="Hesabın doğrulandı">{normalizeEmail(email)} adresiyle artık giriş yapabilirsin.</Alert>
          <LinkButton to="/profil" className="w-full sm:w-auto">Giriş yap</LinkButton>
        </Card>
      </PageLayout>
    )
  }

  return (
    <PageLayout eyebrow="İTÜ HESABI" title="E-posta doğrulama" description="E-posta adresine gönderilen altı haneli kodu girerek hesabını etkinleştir. Kod 10 dakika geçerlidir.">
      <Card className="max-w-lg space-y-6">
        {state?.email && state.emailSent === true && <Alert variant="success" title="Kayıt alındı">Doğrulama kodu {state.email} adresine gönderildi. Gelen kutunu ve gereksiz klasörünü kontrol et.</Alert>}
        {state?.email && state.emailSent === false && <Alert variant="info" title="Hesabın oluşturuldu, ancak kod e-postası gönderilemedi">Bir dakika sonra aşağıdan yeni kod isteyebilirsin.</Alert>}
        <Form aria-label="E-posta doğrulama formu" noValidate onSubmit={submit}>
          <Input label="İTÜ e-posta adresi" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="ad@itu.edu.tr" required value={email} onChange={event => setEmail(event.target.value)} error={errors.email} />
          <Input label="Doğrulama kodu" name="code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]{6}" placeholder="123456" required value={code} onChange={event => setCode(event.target.value.replace(/\D/g, '').slice(0, 6))} error={errors.code} className="font-mono text-lg tracking-[0.3em]" />
          <Button type="submit" loading={busy === 'verify'} disabled={busy === 'resend'} className="w-full sm:w-auto">Hesabı doğrula</Button>
          {failure && <Alert variant="error" title="İşlem tamamlanamadı">{failure}</Alert>}
        </Form>
        <div className="space-y-3 border-t border-line pt-6">
          <p className="text-sm text-muted">Kod gelmedi veya süresi doldu mu?</p>
          <Button variant="secondary" onClick={resend} loading={busy === 'resend'} disabled={busy === 'verify' || cooldown.remaining > 0} className="w-full sm:w-auto">
            {cooldown.remaining > 0 ? `Yeni kod iste (${cooldown.remaining} sn)` : 'Yeni kod iste'}
          </Button>
          {notice && <Alert variant="info" title="Yeni kod isteği alındı">{notice}</Alert>}
        </div>
      </Card>
    </PageLayout>
  )
}
