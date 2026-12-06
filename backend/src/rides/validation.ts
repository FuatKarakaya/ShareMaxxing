import { invalid, object, page, uuid } from '../content/validation';

export type RideHistoryRoleFilter = 'DRIVER' | 'PASSENGER';
export type RideHistoryStatusFilter = 'COMPLETED' | 'PAST_CONFIRMED' | 'ALL';

export type RideHistoryQuery = {
  role?: RideHistoryRoleFilter;
  status: RideHistoryStatusFilter;
  page: number;
};

export type CreateNoShowInput = {
  bookingId: string;
  details: string | null;
};

const VALID_ROLES: ReadonlySet<string> = new Set(['DRIVER', 'PASSENGER']);
const VALID_STATUSES: ReadonlySet<string> = new Set(['COMPLETED', 'PAST_CONFIRMED', 'ALL']);
const MAX_DETAILS_LENGTH = 1000;

export function parseRideHistoryQuery(rawQuery: unknown): RideHistoryQuery {
  const query = object(rawQuery ?? {}, ['role', 'status', 'page']);

  let role: RideHistoryRoleFilter | undefined;
  if ('role' in query && query.role !== undefined) {
    if (typeof query.role !== 'string' || !VALID_ROLES.has(query.role)) throw invalid();
    role = query.role as RideHistoryRoleFilter;
  }

  let status: RideHistoryStatusFilter = 'COMPLETED';
  if ('status' in query && query.status !== undefined) {
    if (typeof query.status !== 'string' || !VALID_STATUSES.has(query.status)) throw invalid();
    status = query.status as RideHistoryStatusFilter;
  }

  return {
    role,
    status,
    page: page(query.page),
  };
}

export function parseCreateNoShowInput(rawBody: unknown): CreateNoShowInput {
  const body = object(rawBody, ['bookingId', 'details']);
  const bookingId = uuid(body.bookingId).toLowerCase();

  let details: string | null = null;
  if ('details' in body && body.details !== undefined && body.details !== null) {
    if (typeof body.details !== 'string') throw invalid();
    const trimmed = body.details.trim();
    if (trimmed.length > MAX_DETAILS_LENGTH) throw invalid();
    details = trimmed.length > 0 ? trimmed : null;
  }

  return { bookingId, details };
}

export function parseUuidParam(raw: unknown): string {
  return uuid(raw).toLowerCase();
}
