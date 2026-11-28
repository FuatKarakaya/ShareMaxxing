import { useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PageLayout } from '../../components/layout/PageLayout'
import { Alert } from '../../components/ui/Alert'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Form } from '../../components/ui/Form'
import { Input } from '../../components/ui/FormControls'
import { ApiClientError } from '../../lib/api'
import { errorMessage } from '../content/session'
import { signUp, type VerificationRouteState } from './authApi'
import { normalizeEmail, validateSignUp, type SignUpErrors, type SignUpValues } from './validation'

const fieldOrder: (keyof SignUpValues)[] = ['displayName', 'email', 'password', 'passwordConfirm']

export function SignUpPage() {
  const navigate = useNavigate()
  const [errors, setErrors] = useState<SignUpErrors>({})
  const [failure, setFailure] = useState<{ message: string; email?: string } | null>(null)
  const [busy, setBusy] = useState(false)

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
      <Card className="max-w-lg">
        <Form aria-label="Kayıt formu" noValidate onSubmit={submit}>
          <Input label="Görünen ad" name="displayName" autoComplete="name" maxLength={100} required error={errors.displayName} hint="Diğer öğrenciler seni bu adla görür." />
          <Input label="İTÜ e-posta adresi" name="email" type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false} placeholder="ad@itu.edu.tr" required error={errors.email} />
          <Input label="Şifre" name="password" type="password" autoComplete="new-password" required error={errors.password} hint="En az 8 karakter." />
          <Input label="Şifre (tekrar)" name="passwordConfirm" type="password" autoComplete="new-password" required error={errors.passwordConfirm} />
          <Button type="submit" loading={busy} className="w-full sm:w-auto">Kayıt ol</Button>
          {failure && (
            <Alert variant="error" title="Kayıt tamamlanamadı">
              {failure.message}
              {failure.email && (
                <p className="mt-2">Bu hesap senin ve henüz doğrulamadıysan <Link className="font-semibold underline" to="/dogrula" state={{ email: failure.email } satisfies VerificationRouteState}>doğrulama kodunu gir</Link>.</p>
              )}
            </Alert>
          )}
        </Form>
        <p className="mt-6 text-sm text-muted">Doğrulama kodun zaten var mı? <Link className="font-semibold text-brand underline" to="/dogrula">Hesabını doğrula</Link></p>
      </Card>
    </PageLayout>
  )
}
