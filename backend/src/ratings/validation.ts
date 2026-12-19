import { invalid, object, uuid } from '../content/validation';

export interface SubmitRatingInput {
  bookingId: string;
  score: number;
  review: string | null;
}

export function parseUuidParam(raw: unknown): string {
  return uuid(raw).toLowerCase();
}

export function parseSubmitRatingInput(rawBody: unknown): SubmitRatingInput {
  const body = object(rawBody, ['bookingId', 'score', 'review']);
  const bookingId = uuid(body.bookingId).toLowerCase();

  const score = body.score;
  if (typeof score !== 'number' || !Number.isInteger(score) || score < 1 || score > 5) {
    throw invalid();
  }

  let review: string | null = null;
  if (body.review !== undefined && body.review !== null) {
    if (typeof body.review !== 'string') throw invalid();
    const trimmed = body.review.trim();
    if (trimmed.length > 1000) throw invalid();
    review = trimmed.length > 0 ? trimmed : null;
  }

  return { bookingId, score, review };
}
