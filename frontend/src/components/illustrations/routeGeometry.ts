/** Hero route on the 400×320 BosphorusRoute viewBox: İTÜ Ayazağa → bridge → out of the city. */
export const HERO_ROUTE = 'M96 96C160 96 196 86 250 88L304 94C350 100 336 200 364 256'

/** Points at equal arc length along HERO_ROUTE, precomputed so nothing is measured at runtime. */
export const HERO_ROUTE_DOTS: ReadonlyArray<readonly [number, number]> = [
  [118, 96], [139, 94], [161, 93], [182, 91], [204, 89], [226, 88], [247, 88], [268, 90], [290, 92],
  [311, 96], [327, 110], [335, 130], [340, 151], [343, 173], [347, 194], [351, 215], [356, 236],
]

/** Must match the `route-pulse` animation duration in tailwind.config.js. */
export const ROUTE_PULSE_SECONDS = 2.4
