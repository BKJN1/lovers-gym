import type { ReactNode } from 'react'

/** Простые линейные иконки (вместо эмодзи). Цвет берут из текста. */
function Svg({ size = 20, sw = 2.2, children, fill }: { size?: number; sw?: number; children: ReactNode; fill?: boolean }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={fill ? 'currentColor' : 'none'}
      stroke={fill ? 'none' : 'currentColor'}
      strokeWidth={sw}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {children}
    </svg>
  )
}

type P = { size?: number }
export const IconCheck = ({ size }: P) => <Svg size={size} sw={3}><path d="M5 12.5l4.5 4.5L19 7.5" /></Svg>
export const IconX = ({ size = 14 }: P) => <Svg size={size} sw={2.5}><path d="M6 6l12 12M18 6L6 18" /></Svg>
export const IconBack = ({ size }: P) => <Svg size={size}><path d="M15 18l-6-6 6-6" /></Svg>
export const IconNext = ({ size }: P) => <Svg size={size}><path d="M9 18l6-6-6-6" /></Svg>
export const IconMore = ({ size }: P) => <Svg size={size}><circle cx="5" cy="12" r="1" /><circle cx="12" cy="12" r="1" /><circle cx="19" cy="12" r="1" /></Svg>
export const IconPlay = ({ size = 14 }: P) => <Svg size={size} fill><path d="M8 5v14l11-7z" /></Svg>
export const IconInfo = ({ size }: P) => <Svg size={size} sw={2}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></Svg>
export const IconDumbbell = ({ size = 22 }: P) => <Svg size={size} sw={2}><path d="M6.5 6.5v11M17.5 6.5v11M3 9.5v5M21 9.5v5M6.5 12h11" /></Svg>
export const IconFood = ({ size = 22 }: P) => <Svg size={size} sw={2}><path d="M7 3v8a3 3 0 0 0 3 3v7M7 3v5M10 3v5M4 3v5a3 3 0 0 0 3 3M17 21V3c-2 1.5-3 4-3 7s1 4 3 4" /></Svg>
export const IconChart = ({ size = 22 }: P) => <Svg size={size} sw={2}><path d="M3 20h18M6 16V10M11 16V5M16 16v-8M21 16v-4" /></Svg>
export const IconUser = ({ size = 22 }: P) => <Svg size={size} sw={2}><circle cx="12" cy="8" r="4" /><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6" /></Svg>
export const IconUp = ({ size }: P) => <Svg size={size} sw={2.4}><path d="M12 19V5M6 11l6-6 6 6" /></Svg>
export const IconFlat = ({ size }: P) => <Svg size={size} sw={2.4}><path d="M5 12h14" /></Svg>
export const IconDown = ({ size }: P) => <Svg size={size} sw={2.4}><path d="M12 5v14M6 13l6 6 6-6" /></Svg>
