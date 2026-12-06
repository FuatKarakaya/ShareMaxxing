import type { StudentRole } from '../content/session'

export const ROLE_LABELS: Record<StudentRole, string> = {
  USER: 'Öğrenci',
  MODERATOR: 'Moderatör',
  ADMIN: 'Yönetici',
}

export const ALL_ROLES: readonly StudentRole[] = ['USER', 'MODERATOR', 'ADMIN']
export const MODERATOR_ROLES: readonly StudentRole[] = ['MODERATOR', 'ADMIN']
export const ADMIN_ROLES: readonly StudentRole[] = ['ADMIN']

export function hasRole(role: StudentRole | null | undefined, allowed: readonly StudentRole[]): boolean {
  return role != null && allowed.includes(role)
}

export function canModerate(role: StudentRole | null | undefined): boolean {
  return hasRole(role, MODERATOR_ROLES)
}

export function isAdmin(role: StudentRole | null | undefined): boolean {
  return hasRole(role, ADMIN_ROLES)
}
