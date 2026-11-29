export type City = { code: number; name: string }
export type TripStatus = 'PUBLISHED' | 'CANCELLED' | 'COMPLETED'
export type TripRating = { score: number; review: string | null; createdAt: string }

export type TripItem = {
  id: string
  status: TripStatus
  departureAt: string
  seatCapacity: number
  occupiedSeats: number
  freeSeats: number
  isFull: boolean
  priceMinor: number
  description: string | null
  contactDetails: string | null
  driverCompletedAt?: string | null
  originCity: City
  destinationCity: City
  driver: { id: string; displayName: string }
}

export type TripDetailItem = TripItem & {
  driver: {
    id: string
    displayName: string
    bio: string | null
    ratingSummary: { averageScore: number | null; ratingCount: number }
    ratings: TripRating[]
  }
}
