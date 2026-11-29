export type District = { id: string; name: string }

export type Listing = {
  id: string
  authorId: string
  districtId: string
  listingType: string
  title: string
  description: string
  contactDetails: string | null
  status: string
  hiddenAt: string | null
  createdAt: string
  author: { id: string; displayName: string }
  district: District
}
