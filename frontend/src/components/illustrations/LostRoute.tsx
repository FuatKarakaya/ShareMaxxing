import { cx } from '../ui/cx'

type LostRouteProps = { className?: string }

/** "404" where the zero is a roundabout: a traveller circles it and the only exit ends at a question mark. */
export function LostRoute({ className }: LostRouteProps) {
  return (
    <svg viewBox="0 0 440 280" fill="none" aria-hidden="true" focusable="false" className={cx('block', className)}>
      <text x="80" y="200" textAnchor="middle" fontSize="168" fontWeight="800" letterSpacing="-6" fill="#c9f3b5" className="font-display">4</text>
      <text x="360" y="200" textAnchor="middle" fontSize="168" fontWeight="800" letterSpacing="-6" fill="#c9f3b5" className="font-display">4</text>

      <g stroke="#c9f3b5" strokeOpacity="0.16" strokeWidth="22">
        <path d="M220 280V198" />
        <path d="M220 82V46" />
        <circle cx="220" cy="140" r="58" />
      </g>
      <g stroke="#c9f3b5" strokeWidth="2.5" strokeDasharray="8 9" strokeLinecap="round">
        <path d="M220 280V198" />
        <path d="M220 82V48" />
        <circle cx="220" cy="140" r="58" />
      </g>
      <circle cx="220" cy="140" r="28" fill="#c9f3b5" fillOpacity="0.1" />

      <g className="motion-safe:animate-spin-slow" style={{ transformOrigin: '220px 140px' }}>
        <circle cx="220" cy="82" r="9" fill="#103b38" stroke="#c9f3b5" strokeWidth="3" />
        <circle cx="220" cy="82" r="3.5" fill="#c9f3b5" />
      </g>

      <circle cx="220" cy="30" r="19" fill="#c9f3b5" />
      <text x="220" y="37.5" textAnchor="middle" fontSize="22" fontWeight="800" fill="#103b38" className="font-display">?</text>
    </svg>
  )
}
