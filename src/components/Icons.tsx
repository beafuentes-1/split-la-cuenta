import type { DishCategory } from '../lib/dishes'

/**
 * Custom brand emblem: scalloped bistro receipt with a clean split perforation fold.
 */
export function BrandLogoMark({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <path
        d="M5.5 4.25A1.75 1.75 0 0 1 7.25 2.5h9.5a1.75 1.75 0 0 1 1.75 1.75v16.5l-2.15-1.5-2.18 1.5L12 19.25l-2.17 1.5-2.18-1.5-2.15 1.5V4.25Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
        fill="currentColor"
        fillOpacity="0.14"
      />
      <path
        d="M8.5 7.5h7M8.5 11h4.5"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
      />
      <path
        d="M7.5 14.75h1.25m2.25 0h2m2.25 0h1.25"
        stroke="currentColor"
        strokeWidth="1.65"
        strokeLinecap="round"
        strokeOpacity="0.8"
      />
      <circle cx="15.5" cy="11" r="1.15" fill="currentColor" />
    </svg>
  )
}

/**
 * Bespoke monoline + duotone culinary category icons (24x24, 1.75px stroke).
 */
export function DishIcon({ category, size = 18 }: { category: DishCategory; size?: number }) {
  const common = {
    width: size,
    height: size,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.75,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true as const,
  }

  switch (category) {
    case 'pupusa':
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.25" fill="currentColor" fillOpacity="0.13" />
          <circle cx="12" cy="12" r="5.25" strokeDasharray="2.5 2.5" strokeOpacity="0.65" />
          <path d="M9.5 10.5c.8-.6 1.8-.6 2.5 0m1 3c.7-.5 1.4-.5 2 0" />
          <circle cx="10" cy="13.5" r="0.6" fill="currentColor" stroke="none" />
          <circle cx="14.2" cy="9.8" r="0.6" fill="currentColor" stroke="none" />
        </svg>
      )

    case 'platter':
      return (
        <svg {...common}>
          <path d="M3.5 14.5h17l-1.4 3.4a2 2 0 0 1-1.85 1.25H6.75A2 2 0 0 1 4.9 17.9L3.5 14.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M6.25 14.5a5.75 5.75 0 0 1 11.5 0" />
          <path d="M12 6.25v2.25M9 7.5l.8 1.5M15 7.5l-.8 1.5" strokeOpacity="0.75" />
        </svg>
      )

    case 'tamal':
      return (
        <svg {...common}>
          <rect x="6" y="7" width="12" height="10" rx="3" fill="currentColor" fillOpacity="0.14" />
          <path d="M6 10.5L3.25 9.25v5.5L6 13.5M18 10.5l2.75-1.25v5.5L18 13.5" />
          <path d="M12 7v10M8.5 12h7" strokeOpacity="0.7" />
        </svg>
      )

    case 'seafood':
      return (
        <svg {...common}>
          <path
            d="M4.5 15.5c0-4.8 3.35-9 7.5-9s7.5 4.2 7.5 9c0 1.4-1.1 2.25-2.5 2.25H7c-1.4 0-2.5-.85-2.5-2.25Z"
            fill="currentColor"
            fillOpacity="0.14"
          />
          <path d="M12 6.5v11.25M8.25 8l1.6 9.75M15.75 8l-1.6 9.75" strokeOpacity="0.7" />
        </svg>
      )

    case 'soup':
      return (
        <svg {...common}>
          <path d="M4 12.5h16a7 7 0 0 1-7 7h-2a7 7 0 0 1-7-7Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M9 19.5h6M9 5.5c0 1.1.8 1.5.8 2.6S9 9.6 9 10M12 4.75c0 1.1.8 1.5.8 2.6s-.8 1.5-.8 1.9M15 5.5c0 1.1.8 1.5.8 2.6S15 9.6 15 10" />
        </svg>
      )

    case 'salad':
      return (
        <svg {...common}>
          <path d="M4 13h16a6.75 6.75 0 0 1-6.75 6.75h-2.5A6.75 6.75 0 0 1 4 13Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M8.5 13c-.5-3.2 1.2-6 4.25-6.75.4 3.1-1.3 5.75-4.25 6.75Z" />
          <path d="M14.25 13c-.2-2.2 1.1-4.1 3.25-4.75.25 2.2-.95 4.1-3.25 4.75Z" />
        </svg>
      )

    case 'fresco':
      return (
        <svg {...common}>
          <path d="M7.25 7.5h9.5l-1.15 11.6a1.75 1.75 0 0 1-1.74 1.57h-3.72a1.75 1.75 0 0 1-1.74-1.57L7.25 7.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M13 7.5 14.5 3.5l2.5-.5" />
          <path d="M8.1 12.25h7.8" strokeOpacity="0.65" />
        </svg>
      )

    case 'coffee':
      return (
        <svg {...common}>
          <path d="M5 9.5h10.5v5.25a4.5 4.5 0 0 1-4.5 4.5H9.5A4.5 4.5 0 0 1 5 14.75V9.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M15.5 10.75h1.75a2.25 2.25 0 0 1 0 4.5H15.5" />
          <path d="M8.25 5.25c0 1 .7 1.3.7 2.25M11.75 4.75c0 1 .7 1.3.7 2.25" strokeOpacity="0.75" />
        </svg>
      )

    case 'wine':
      return (
        <svg {...common}>
          <path d="M8 4.25h8l-.6 4.9a3.45 3.45 0 0 1-6.8 0L8 4.25Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M12 12.6v6.9M8.75 19.5h6.5M8.5 8h7" />
        </svg>
      )

    case 'beer':
      return (
        <svg {...common}>
          <path d="M6.5 8.5h8.75v10.25a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5V8.5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M15.25 10.5h2a2 2 0 0 1 2 2v2.25a2 2 0 0 1-2 2h-2" />
          <path d="M6.5 8.5a2.25 2.25 0 0 1 2-2.75 2.6 2.6 0 0 1 4.75 0 2.25 2.25 0 0 1 2 2.75" />
          <path d="M9.5 12v4.75M12.25 12v4.75" strokeOpacity="0.65" />
        </svg>
      )

    case 'dessert':
      return (
        <svg {...common}>
          <path d="M4.5 13.5 14.5 6.5l5 7v5a1.25 1.25 0 0 1-1.25 1.25H5.75A1.25 1.25 0 0 1 4.5 18.5v-5Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M4.5 13.5h15M4.5 16.5h15" strokeOpacity="0.7" />
        </svg>
      )

    case 'grill':
      return (
        <svg {...common}>
          <path d="M4.25 16.25a7.75 7.75 0 0 1 15.5 0H4.25Z" fill="currentColor" fillOpacity="0.14" />
          <path d="M3 18.75h18M12 6.25a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Z" />
        </svg>
      )

    default:
      return (
        <svg {...common}>
          <circle cx="12" cy="12" r="8.25" fill="currentColor" fillOpacity="0.1" strokeOpacity="0.45" />
          <path d="M9.25 7.75v3.1a1.75 1.75 0 0 1-1.75 1.75v0m1.75-4.85v8.5M7.5 7.75v2.75M11 7.75v2.75M15.25 7.75v8.5m0-8.5a2.1 2.1 0 0 1 1.5 2.1v2.65h-1.5" />
        </svg>
      )
  }
}
