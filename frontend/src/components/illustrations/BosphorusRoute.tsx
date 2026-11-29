import { cx } from '../ui/cx'
import { HERO_ROUTE, HERO_ROUTE_DOTS, ROUTE_PULSE_SECONDS } from './routeGeometry'

const STRAIT = 'M232 0C226 60 278 96 262 150C246 204 182 230 176 320H214C222 240 288 214 300 152C314 90 268 56 272 0Z'
const WEST_SHORE = 'M232 0C226 60 278 96 262 150C246 204 182 230 176 320'
const EAST_SHORE = 'M272 0C268 56 314 90 300 152C288 214 222 240 214 320'
const SIDE_ROUTE = 'M24 288C92 272 150 232 214 208L278 216C322 222 352 212 392 194'
const LIGHTS: ReadonlyArray<readonly [number, number]> = [
  [40, 36], [148, 34], [70, 150], [22, 118], [196, 150], [128, 206], [58, 232], [322, 36], [360, 72], [384, 140], [312, 276], [118, 282],
]

type BosphorusRouteProps = { className?: string }

/**
 * Stylised Bosphorus with a route from the Ayazağa campus across a bridge.
 * Static SVG; the only motion is an opacity wave along the route dots and a beacon on the campus pin.
 * Colors are literal because the illustration always sits on the teal hero.
 */
export function BosphorusRoute({ className }: BosphorusRouteProps) {
  const step = ROUTE_PULSE_SECONDS / HERO_ROUTE_DOTS.length
  return (
    <svg viewBox="0 0 400 320" fill="none" aria-hidden="true" focusable="false" className={cx('block', className)}>
      <path d={STRAIT} fill="#ffffff" fillOpacity="0.06" />
      <path d={WEST_SHORE} stroke="#c9f3b5" strokeOpacity="0.22" strokeWidth="1.5" />
      <path d={EAST_SHORE} stroke="#c9f3b5" strokeOpacity="0.22" strokeWidth="1.5" />
      {LIGHTS.map(([x, y]) => (
        <circle key={`${x}-${y}`} cx={x} cy={y} r="2" fill="#c9f3b5" fillOpacity="0.28" />
      ))}

      <g stroke="#c9f3b5" strokeOpacity="0.4" strokeWidth="1.5" strokeLinecap="round">
        <path d="M244 81L310 89M244 95L310 103M262 76V100M292 80V104" />
        <path d="M204 202L288 212M204 215L288 225M226 198V220M266 203V225" />
      </g>

      <path d={SIDE_ROUTE} stroke="#c9f3b5" strokeOpacity="0.22" strokeWidth="2" strokeDasharray="4 8" strokeLinecap="round" />
      <path d={HERO_ROUTE} stroke="#c9f3b5" strokeOpacity="0.2" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
      {HERO_ROUTE_DOTS.map(([x, y], index) => (
        <circle
          key={`${x}-${y}`}
          cx={x}
          cy={y}
          r="2.75"
          fill="#c9f3b5"
          className="opacity-70 motion-safe:animate-route-pulse"
          style={{ animationDelay: `${(index * step).toFixed(2)}s` }}
        />
      ))}

      <circle cx="96" cy="96" r="9" fill="#c9f3b5" className="origin-center opacity-0 [transform-box:fill-box] motion-safe:animate-beacon" />
      <circle cx="96" cy="96" r="9" fill="#103b38" stroke="#c9f3b5" strokeWidth="3" />
      <circle cx="96" cy="96" r="3.5" fill="#c9f3b5" />
      <rect x="46" y="52" width="100" height="26" rx="13" fill="#c9f3b5" />
      <text x="96" y="69.5" textAnchor="middle" fontSize="12" fontWeight="700" fill="#103b38" className="font-sans">
        İTÜ Ayazağa
      </text>

      <circle cx="364" cy="256" r="13" fill="#103b38" stroke="#c9f3b5" strokeWidth="3" />
      <path d="M359 261l10-10M362 251h7v7" stroke="#c9f3b5" strokeWidth="2.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}
