import type { ModerationSource, ModerationStatus } from '@prisma/client';
import { invalid, object, page, text, uuid } from '../content/validation';

export type ModerationTargetType = 'USER' | 'TRIP' | 'HOUSING' | 'POST';
export type ModerationAction = 'DISMISS' | 'HIDE_CONTENT' | 'WARN_USER' | 'SUSPEND_USER';

export interface ListModerationQuery {
  status: ModerationStatus | 'ALL';
  source?: ModerationSource;
  aiUnavailable?: boolean;
  targetType?: ModerationTargetType;
  page: number;
}

export interface ResolveModerationInput {
  action: ModerationAction;
  note: string | null;
  warnUser: boolean;
  hideContent: boolean;
  resolveRelated: boolean;
}

const VALID_STATUS = new Set<string>(['ACTIVE', 'SOLVED', 'ALL']);
const VALID_SOURCE = new Set<string>(['USER', 'AI']);
const VALID_TARGET_TYPE = new Set<string>(['USER', 'TRIP', 'HOUSING', 'POST']);
const VALID_ACTION = new Set<string>(['DISMISS', 'HIDE_CONTENT', 'WARN_USER', 'SUSPEND_USER']);

export function parseCaseId(rawId: unknown): string {
  return uuid(rawId).toLowerCase();
}

export function parseListQuery(rawQuery: unknown): ListModerationQuery {
  const query = object(rawQuery ?? {}, ['status', 'source', 'aiUnavailable', 'targetType', 'page']);

  let status: ModerationStatus | 'ALL' = 'ACTIVE';
  if (query.status !== undefined && query.status !== '') {
    if (typeof query.status !== 'string' || !VALID_STATUS.has(query.status)) throw invalid();
    status = query.status as ModerationStatus | 'ALL';
  }

  let source: ModerationSource | undefined;
  if (query.source !== undefined && query.source !== '') {
    if (typeof query.source !== 'string' || !VALID_SOURCE.has(query.source)) throw invalid();
    source = query.source as ModerationSource;
  }

  let aiUnavailable: boolean | undefined;
  if (query.aiUnavailable !== undefined && query.aiUnavailable !== '') {
    if (query.aiUnavailable === 'true') aiUnavailable = true;
    else if (query.aiUnavailable === 'false') aiUnavailable = false;
    else throw invalid();
  }

  let targetType: ModerationTargetType | undefined;
  if (query.targetType !== undefined && query.targetType !== '') {
    if (typeof query.targetType !== 'string' || !VALID_TARGET_TYPE.has(query.targetType)) throw invalid();
    targetType = query.targetType as ModerationTargetType;
  }

  const pageNumber = query.page === '' ? 1 : page(query.page);

  return {
    status,
    source,
    aiUnavailable,
    targetType,
    page: pageNumber,
  };
}

function optionalBoolean(value: unknown): boolean {
  if (value === undefined) return false;
  if (typeof value !== 'boolean') throw invalid();
  return value;
}

export function parseResolveInput(rawBody: unknown): ResolveModerationInput {
  const body = object(rawBody, ['action', 'note', 'warnUser', 'hideContent', 'resolveRelated']);

  if (typeof body.action !== 'string' || !VALID_ACTION.has(body.action)) {
    throw invalid();
  }
  const action = body.action as ModerationAction;

  let note: string | null = null;
  if (body.note !== undefined && body.note !== null) {
    if (typeof body.note !== 'string') throw invalid();
    const trimmed = body.note.trim();
    if (trimmed.length > 0) {
      note = text(trimmed, 1000);
    }
  }

  const warnUser = optionalBoolean(body.warnUser);
  const hideContent = optionalBoolean(body.hideContent);
  const resolveRelated = optionalBoolean(body.resolveRelated);

  // Modifier flags only apply to their matching primary action.
  if (warnUser && action !== 'HIDE_CONTENT') throw invalid();
  if (hideContent && action !== 'SUSPEND_USER') throw invalid();

  return { action, note, warnUser, hideContent, resolveRelated };
}
