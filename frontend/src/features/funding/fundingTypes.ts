// Askıda bilet request types (WBS-12.2), matching the WBS-12.1 API (docs/FundingRequests.md).

type City = { code: number; name: string }

export type FundingStatus = 'OPEN' | 'FUNDING' | 'FUNDED' | 'CANCELLED' | 'EXPIRED'

/** The requester's own view. Only the owner sees the trip. */
export type OwnFundingRequest = {
  id: string
  status: FundingStatus
  amountMinor: number
  createdAt: string
  expiresAt: string
  trip: { id: string; departureAt: string; originCity: City; destinationCity: City }
}

/** A pool item: the ID (for WBS-13 donor payment), the amount and the request day. Nothing else. */
export type PoolItem = {
  id: string
  amountMinor: number
  /** "YYYY-MM-DD", the request day in İstanbul time. */
  requestedOn: string
}

/** OPEN and FUNDING requests are "live": a student may have only one at a time. */
export const LIVE_STATUSES: FundingStatus[] = ['OPEN', 'FUNDING']

/** The donor's receipt for one donation (WBS-13.1). Only the status and the amount, nothing about the request. */
export type DonationStatus = 'PENDING' | 'PAID' | 'FAILED' | 'EXPIRED' | 'REFUNDING' | 'REFUNDED'

export type Donation = {
  paymentId: string
  status: DonationStatus
  amountMinor: number
  createdAt: string
}
