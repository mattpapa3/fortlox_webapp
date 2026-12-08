// Icons from the design A prototype (fort-lox-lugg/design/src/prototype.src.html), as React components.
type P = { size?: number }
const stroke = (w: number) => ({ fill: 'none', stroke: 'currentColor', strokeWidth: w, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const })

export const IconBack = ({ size = 22 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.4)}><path d="M15 5l-7 7 7 7" /></svg>
export const IconClose = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.4)}><path d="M6 6l12 12M18 6L6 18" /></svg>
export const IconPin = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M12 2a7 7 0 0 0-7 7c0 5.2 7 13 7 13s7-7.8 7-13a7 7 0 0 0-7-7zm0 9.5A2.5 2.5 0 1 1 12 6.5a2.5 2.5 0 0 1 0 5z" /></svg>
export const IconLocate = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><circle cx="12" cy="12" r="4" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3" /></svg>
export const IconHome = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><path d="M4 11l8-7 8 7v9a1 1 0 0 1-1 1h-4v-6h-6v6H5a1 1 0 0 1-1-1z" /></svg>
export const IconClock = ({ size = 22 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><circle cx="12" cy="12" r="9" /><path d="M12 7v5l3 2" /></svg>
export const IconCheck = ({ size = 16 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(3.2)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
export const IconCheckBig = ({ size = 40 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.8)}><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
export const IconPhone = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2" /></svg>
export const IconShare = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><path d="M12 15V3M7 8l5-5 5 5" /><path d="M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6" /></svg>
export const IconShield = ({ size = 18 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><path d="M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6z" /><path d="M8.5 12l2.5 2.5 4.5-5" /></svg>
export const IconCal = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><rect x="3.5" y="5" width="17" height="15.5" rx="2.5" /><path d="M3.5 10h17M8 3v4M16 3v4" /></svg>
export const IconBoxes = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><path d="M3 8h18v12H3z" /><path d="M2 5h20v3H2z" /><path d="M10 12h4" /></svg>
export const IconCar = ({ size = 24 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2)}><path d="M4 16V12l2-5h12l2 5v4z" /><path d="M4 12h16" /><circle cx="8" cy="17" r="1.8" /><circle cx="16" cy="17" r="1.8" /></svg>
export const IconTruck = ({ size = 24 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2)}><path d="M2 6h12v10H2zM14 9h4l3 3.5V16h-7z" /><circle cx="6" cy="17.5" r="1.8" /><circle cx="17" cy="17.5" r="1.8" /></svg>
export const IconStar = ({ size = 36 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" fill="currentColor"><path d="M12 2.8l2.8 5.9 6.4.8-4.7 4.4 1.2 6.4L12 17.2l-5.7 3.1 1.2-6.4L2.8 9.5l6.4-.8z" /></svg>
export const IconPlus = ({ size = 16 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.6)}><path d="M12 5v14M5 12h14" /></svg>
export const IconInfo = ({ size = 18 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.2)}><circle cx="12" cy="12" r="9" /><path d="M12 11v5M12 8h.01" /></svg>
export const IconChev = ({ size = 18 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2.4)}><path d="M9 6l6 6-6 6" /></svg>
export const IconCard = ({ size = 20 }: P) => <svg width={size} height={size} viewBox="0 0 24 24" {...stroke(2)}><rect x="2.5" y="5" width="19" height="14" rx="2.5" /><path d="M2.5 10h19M6 15h4" /></svg>
export const IconApple = () => <svg width="19" height="23" viewBox="0 0 17 20" fill="currentColor"><path d="M14.1 10.6c0-2.6 2.1-3.8 2.2-3.9-1.2-1.8-3.1-2-3.7-2-1.6-.2-3.1.9-3.9.9-.8 0-2-.9-3.4-.9C3.6 4.8 2 5.8 1.1 7.4c-1.8 3.2-.5 7.9 1.3 10.5.9 1.3 1.9 2.7 3.2 2.6 1.3-.1 1.8-.8 3.3-.8s2 .8 3.4.8c1.4 0 2.3-1.3 3.1-2.6 1-1.5 1.4-2.9 1.4-3-.1 0-2.7-1-2.7-4.3zM11.6 3c.7-.9 1.2-2 1-3.1-1 0-2.2.7-2.9 1.5-.6.7-1.2 1.9-1 3 1.1.1 2.2-.6 2.9-1.4z" /></svg>

/** Map pin from the prototype (navy drop with a white dot). */
export const MapPinGlyph = () => (
    <svg width="44" height="56" viewBox="-24 -68 48 72" style={{ display: 'block' }}>
        <ellipse cx="0" cy="2" rx="12" ry="4" fill="rgba(0,0,0,.18)" />
        <path d="M0 0 C-4 -14 -22 -24 -22 -42 a22 22 0 0 1 44 0 C22 -24 4 -14 0 0z" fill="#233f8b" />
        <circle cy="-42" r="8" fill="#fff" />
    </svg>
)

/** Crew vehicle from the prototype (navy body, gold stripe). Rotated by heading (0 = east). */
export const TruckGlyph = ({ rotate = 0 }: { rotate?: number }) => (
    <svg width="70" height="42" viewBox="-35 -21 70 42" style={{ display: 'block', transform: `rotate(${rotate}deg)` }}>
        <g transform="scale(1.45)">
            <rect x="-22" y="-12" width="30" height="24" rx="4" fill="#233f8b" stroke="#fff" strokeWidth="2.5" />
            <rect x="8" y="-10" width="15" height="20" rx="5" fill="#1a2f6b" stroke="#fff" strokeWidth="2.5" />
            <rect x="15" y="-7" width="5" height="14" rx="2" fill="#9fb4ea" />
            <rect x="-17" y="-3" width="20" height="6" rx="2" fill="#eab308" />
        </g>
    </svg>
)
