export type RideHistoryRole = 'DRIVER' | 'PASSENGER'
export type RideHistoryStatusFilter = 'COMPLETED' | 'PAST_CONFIRMED' | 'ALL'
export type RatingDirection = 'DRIVER_TO_PASSENGER' | 'PASSENGER_TO_DRIVER'
export type MissingParty = 'DRIVER' | 'PASSENGER'

export type RideHistoryItem = {
  bookingId: string
  tripId: string
  role: RideHistoryRole
  bookingStatus: 'COMPLETED' | 'CONFIRMED'
  originCity: { code: number; name: string }
  destinationCity: { code: number; name: string }
  departureAt: string
  completedAt: string | null
  priceMinor: number
  counterpart: { id: string; displayName: string }
  isFunded: boolean
  myRatingSubmitted: boolean
  bothRated: boolean
  noShowReportedByMe: boolean
  canReportNoShow: boolean
}

export type RideHistorySummary = {
  ridesAsDriver: number
  ridesAsPassenger: number
  noShowCountAsDriver: number
  noShowCountAsPassenger: number
  totalNoShows: number
}

export type RideHistoryResponse = {
  rides: RideHistoryItem[]
  summary: RideHistorySummary
  page: number
  hasMore: boolean
}

export type RideRatingRecord = {
  bookingId: string
  direction: RatingDirection
  score: number
  review: string | null
  createdAt: string
}

export type BookingRatingStatusResponse = {
  bookingId: string
  direction: RatingDirection
  canRate: boolean
  revealed: boolean
  myRating: RideRatingRecord | null
  otherRating: RideRatingRecord | null
}

export type SubmitRatingResponse = {
  rating: RideRatingRecord
  revealed: boolean
}

export type NoShowRecord = {
  id: string
  bookingId: string
  missingParty: MissingParty
  details: string | null
  createdAt: string
}

export type BookingNoShowStatusResponse = {
  bookingId: string
  bookingStatus: string
  missingPartyTarget: MissingParty
  canReport: boolean
  reportedByMe: boolean
  myReport: NoShowRecord | null
}

export type CreateNoShowResponse = {
  noShow: NoShowRecord
}
