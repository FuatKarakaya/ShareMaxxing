import type { BadgeTone } from '../../components/ui/Badge'
import type { BookingStatus } from './bookingTypes'

export const BOOKING_TONES: Record<BookingStatus, BadgeTone> = {
  PENDING_PAYMENT: 'warning',
  CONFIRMED: 'success',
  COMPLETED: 'brand',
  CANCELLED: 'danger',
  EXPIRED: 'neutral',
}
