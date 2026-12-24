import { useState, type FormEvent } from 'react'
import { Check, RefreshCw, Search, ShieldBan, ShieldCheck, Users } from 'lucide-react'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { EmptyState } from '../../components/ui/EmptyState'
import { Input, Select } from '../../components/ui/FormControls'
import { Skeleton } from '../../components/ui/Skeleton'
import { ROLE_LABELS } from '../auth/roles'
import { useResource } from '../content/hooks'
import { contentRequest, errorMessage, useStudentSession, type StudentRole } from '../content/session'
import { formatDate } from '../trips/format'

export type AdminUserRecord = {
  id: string
  email: string
  displayName: string
  role: StudentRole
  status: 'ACTIVE' | 'SUSPENDED'
  emailVerifiedAt: string | null
  createdAt: string
}

export type AdminUsersResponse = {
  users: AdminUserRecord[]
  total: number
  page: number
  hasMore: boolean
}

function buildUsersPath(q: string, role: string, status: string, page: number) {
  const params = new URLSearchParams()
  if (q.trim()) params.set('q', q.trim())
  if (role) params.set('role', role)
  if (status) params.set('status', status)
  if (page > 1) params.set('page', String(page))
  const qs = params.toString()
  return qs ? `/admin/users?${qs}` : '/admin/users'
}

export function AdminUsers() {
  const session = useStudentSession()
  const [searchInput, setSearchInput] = useState('')
  const [roleFilter, setRoleFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [submitted, setSubmitted] = useState({ q: '', role: '', status: '', page: 1 })
  const [draftRoles, setDraftRoles] = useState<Record<string, StudentRole>>({})
  const [busyId, setBusyId] = useState<string | null>(null)
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; text: string } | null>(null)

  const path = buildUsersPath(submitted.q, submitted.role, submitted.status, submitted.page)
  const { data, error, loading, reload } = useResource<AdminUsersResponse>(path)

  function onSearch(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setFeedback(null)
    setSubmitted({ q: searchInput, role: roleFilter, status: statusFilter, page: 1 })
  }

  function clearFilters() {
    setSearchInput('')
    setRoleFilter('')
    setStatusFilter('')
    setFeedback(null)
    setSubmitted({ q: '', role: '', status: '', page: 1 })
  }

  async function saveUser(user: AdminUserRecord, patch: { role?: StudentRole; status?: 'ACTIVE' | 'SUSPENDED' }) {
    setBusyId(user.id)
    setFeedback(null)
    try {
      const result = await contentRequest<{ user: AdminUserRecord }>(`/admin/users/${user.id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      })
      setDraftRoles(prev => {
        const next = { ...prev }
        delete next[user.id]
        return next
      })
      const roleText = ROLE_LABELS[result.user.role]
      const statusText = result.user.status === 'ACTIVE' ? 'Aktif' : 'Askıda'
      setFeedback({
        kind: 'success',
        text: `${result.user.displayName} güncellendi: ${roleText} · ${statusText}.`,
      })
      reload()
    } catch (err) {
      setFeedback({ kind: 'error', text: errorMessage(err) })
    } finally {
      setBusyId(null)
    }
  }

  const users = data?.users ?? []
  const hasFilters = Boolean(submitted.q.trim() || submitted.role || submitted.status)

  return (
    <section aria-labelledby="admin-users-heading" className="space-y-6">
      <div>
        <h2 id="admin-users-heading" className="font-display text-title text-ink">Kullanıcı ve rol yönetimi</h2>
        <p className="mt-1 text-sm text-muted">
          Kullanıcıları ad veya İTÜ e-postasıyla arayın, rollerini (Öğrenci, Moderatör, Yönetici) veya hesap durumlarını güncelleyin.
        </p>
      </div>

      <Card>
        <form aria-label="Kullanıcı arama formu" onSubmit={onSearch} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto] lg:items-end">
          <Input
            label="Ad veya e-posta ara"
            name="q"
            type="search"
            placeholder="Örn: ayse veya @itu.edu.tr"
            value={searchInput}
            onChange={event => setSearchInput(event.target.value)}
          />
          <Select label="Rol" name="role" value={roleFilter} onChange={event => setRoleFilter(event.target.value)}>
            <option value="">Tüm roller</option>
            <option value="USER">Öğrenci</option>
            <option value="MODERATOR">Moderatör</option>
            <option value="ADMIN">Yönetici</option>
          </Select>
          <Select label="Durum" name="status" value={statusFilter} onChange={event => setStatusFilter(event.target.value)}>
            <option value="">Tüm durumlar</option>
            <option value="ACTIVE">Aktif</option>
            <option value="SUSPENDED">Askıda</option>
          </Select>
          <div className="flex flex-wrap gap-2">
            <Button type="submit">
              <Search aria-hidden="true" />
              Ara
            </Button>
            {hasFilters && (
              <Button variant="ghost" onClick={clearFilters}>Temizle</Button>
            )}
          </div>
        </form>
      </Card>

      {feedback && (
        <Alert variant={feedback.kind} title={feedback.kind === 'success' ? 'Değişiklik kaydedildi' : 'İşlem tamamlanamadı'}>
          {feedback.text}
        </Alert>
      )}

      {loading ? (
        <div className="space-y-3" aria-busy="true" aria-label="Kullanıcılar yükleniyor">
          {[0, 1, 2].map(index => <Skeleton key={index} className="h-24 w-full rounded-card" />)}
        </div>
      ) : error ? (
        <Card className="space-y-4">
          <Alert variant="error" title="Kullanıcı listesi yüklenemedi">{error}</Alert>
          <Button variant="secondary" onClick={reload}>
            <RefreshCw aria-hidden="true" />
            Tekrar dene
          </Button>
        </Card>
      ) : users.length === 0 ? (
        <Card>
          <EmptyState
            icon={<Users />}
            title="Eşleşen kullanıcı bulunamadı"
            description={hasFilters ? 'Arama terimini veya filtreleri değiştirip tekrar deneyin.' : 'Sistemde henüz kayıtlı kullanıcı yok.'}
            action={hasFilters ? <Button variant="secondary" onClick={clearFilters}>Filtreleri temizle</Button> : undefined}
          />
        </Card>
      ) : (
        <div className="space-y-4">
          <p className="text-sm text-muted">
            Toplam <span className="font-semibold text-ink">{data?.total ?? users.length}</span> kullanıcı
            {submitted.page > 1 ? ` · Sayfa ${submitted.page}` : ''}
          </p>

          <ul className="space-y-3">
            {users.map(user => {
              const isSelf = session?.user.id === user.id
              const selectedRole = draftRoles[user.id] ?? user.role
              const roleDirty = selectedRole !== user.role
              const busy = busyId === user.id
              const verified = Boolean(user.emailVerifiedAt)
              return (
                <li key={user.id}>
                  <Card className="flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                    <div className="flex min-w-0 items-start gap-3">
                      <Avatar name={user.displayName} size="md" />
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <p className="truncate font-semibold text-ink">{user.displayName}</p>
                          {isSelf && <Badge tone="info">Sen</Badge>}
                          <Badge tone={user.role === 'ADMIN' ? 'brand' : user.role === 'MODERATOR' ? 'info' : 'neutral'}>
                            {ROLE_LABELS[user.role]}
                          </Badge>
                          <Badge tone={user.status === 'ACTIVE' ? 'success' : 'danger'} dot>
                            {user.status === 'ACTIVE' ? 'Aktif' : 'Askıda'}
                          </Badge>
                          {!verified && <Badge tone="warning">Doğrulanmadı</Badge>}
                        </div>
                        <p className="mt-1 truncate text-sm text-muted">
                          {user.email} · Kayıt: {formatDate(user.createdAt)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-end gap-2 lg:shrink-0">
                      <div className="w-40">
                        <Select
                          label={`${user.displayName} rolü`}
                          aria-label={`${user.displayName} rolü`}
                          value={selectedRole}
                          disabled={isSelf || busy || !verified}
                          onChange={event =>
                            setDraftRoles(prev => ({ ...prev, [user.id]: event.target.value as StudentRole }))
                          }
                        >
                          <option value="USER">Öğrenci</option>
                          <option value="MODERATOR">Moderatör</option>
                          <option value="ADMIN">Yönetici</option>
                        </Select>
                      </div>
                      <Button
                        variant="primary"
                        disabled={isSelf || !roleDirty || !verified}
                        loading={busy}
                        onClick={() => void saveUser(user, { role: selectedRole })}
                      >
                        <Check aria-hidden="true" />
                        Rolü kaydet
                      </Button>
                      {user.status === 'ACTIVE' ? (
                        <Button
                          variant="secondary"
                          disabled={isSelf || busy}
                          onClick={() => void saveUser(user, { status: 'SUSPENDED' })}
                        >
                          <ShieldBan aria-hidden="true" />
                          Askıya al
                        </Button>
                      ) : (
                        <Button
                          variant="soft"
                          disabled={isSelf || busy}
                          onClick={() => void saveUser(user, { status: 'ACTIVE' })}
                        >
                          <ShieldCheck aria-hidden="true" />
                          Etkinleştir
                        </Button>
                      )}
                    </div>
                  </Card>
                </li>
              )
            })}
          </ul>

          {(submitted.page > 1 || data?.hasMore) && (
            <div className="flex items-center justify-between pt-2">
              <Button
                variant="secondary"
                disabled={submitted.page <= 1}
                onClick={() => setSubmitted(prev => ({ ...prev, page: Math.max(1, prev.page - 1) }))}
              >
                Önceki
              </Button>
              <span className="text-sm text-muted">Sayfa {submitted.page}</span>
              <Button
                variant="secondary"
                disabled={!data?.hasMore}
                onClick={() => setSubmitted(prev => ({ ...prev, page: prev.page + 1 }))}
              >
                Sonraki
              </Button>
            </div>
          )}
        </div>
      )}
    </section>
  )
}
