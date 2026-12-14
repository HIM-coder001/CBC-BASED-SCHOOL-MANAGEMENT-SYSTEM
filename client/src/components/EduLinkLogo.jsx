import logoMark from '../assets/edulink-mark.png'

const BRAND_NAVY = '#1e3a8a'
const BRAND_CYAN = '#159ad6'
const BRAND_CYAN_LIGHT = '#38bdf8'

function Wordmark({ size, white = false }) {
  return (
    <span style={{
      fontFamily: 'Inter, system-ui, sans-serif',
      fontWeight: 800,
      fontSize: size * 0.48,
      lineHeight: 1,
      letterSpacing: '0.01em',
      color: white ? '#ffffff' : BRAND_NAVY,
      whiteSpace: 'nowrap',
    }}>
      EDU <span style={{ color: white ? BRAND_CYAN_LIGHT : BRAND_CYAN }}>LINK</span>
    </span>
  )
}

function Mark({ size, variant, white = false }) {
  const image = (
    <img
      src={logoMark}
      alt={variant === 'icon' ? 'EDU LINK' : ''}
      draggable={false}
      style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
    />
  )

  if (!white) {
    return (
      <span style={{ width: size, height: size, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
        {image}
      </span>
    )
  }

  return (
    <span style={{
      width: size,
      height: size,
      padding: Math.max(2, size * 0.07),
      boxSizing: 'border-box',
      borderRadius: Math.max(7, size * 0.24),
      background: '#ffffff',
      boxShadow: '0 2px 12px rgba(0, 0, 0, 0.18)',
      display: 'inline-flex',
      alignItems: 'center',
      justifyContent: 'center',
      flexShrink: 0,
    }}>
      {image}
    </span>
  )
}

export default function EduLinkLogo({ size = 40, variant = 'full' }) {
  if (variant === 'icon') return <Mark size={size} variant={variant} />

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: Math.max(7, size * 0.24) }}>
      <Mark size={size} variant={variant} />
      <Wordmark size={size} />
    </div>
  )
}

/** White variant for dark backgrounds */
export function EduLinkLogoWhite({ size = 40, variant = 'full' }) {
  if (variant === 'icon') return <Mark size={size} variant={variant} white />

  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: Math.max(7, size * 0.24) }}>
      <Mark size={size} variant={variant} white />
      <Wordmark size={size} white />
    </div>
  )
}
