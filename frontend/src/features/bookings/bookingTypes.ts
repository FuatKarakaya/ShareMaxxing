type City = { code: number; name: string }

export type BookingStatus = 'PENDING_PAYMENT' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED' | 'EXPIRED'
export type PaymentStatus = 'CREATED' | 'PENDING' | 'HELD' | 'RELEASED' | 'REFUNDED' | 'FAILED'

export type Booking = {
  id: string
  status: BookingStatus
  priceMinor: number
  paymentStatus: PaymentStatus | null
  reservationExpiresAt: string
  passengerCompletedAt?: string | null
  completedAt?: string | null
  trip: {
    id: string
    departureAt: string
    driverCompletedAt?: string | null
    originCity: City
    destinationCity: City
    driver: { id: string; displayName: string }
  }
}
