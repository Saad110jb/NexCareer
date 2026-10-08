export interface BrandLogoProps {
  variant?: 'full' | 'icon' | 'badge';
  size?: 'sm' | 'md' | 'lg' | number;
  className?: string;
  theme?: 'light' | 'dark' | 'auto';
  subtitle?: string;
}

export function BrandLogo({
  variant = 'full',
  size = 'md',
  className = '',
  theme = 'light',
  subtitle,
}: BrandLogoProps) {
  const height =
    typeof size === 'number'
      ? size
      : size === 'sm'
      ? 26
      : size === 'lg'
      ? 44
      : 34;

  if (variant === 'icon') {
    return (
      <div className={`brand-logo-wrap ${className}`} style={{ display: 'inline-flex', alignItems: 'center' }}>
        <img
          src="/logo-icon.png"
          alt="NexCareer"
          style={{ height, width: 'auto', objectFit: 'contain', display: 'block' }}
        />
      </div>
    );
  }

  // Full logo
  return (
    <div
      className={`brand-logo-wrap ${className}`}
      style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}
    >
      <img
        src="/logo.png"
        alt="NexCareer"
        style={{
          height,
          width: 'auto',
          objectFit: 'contain',
          display: 'block',
          filter: theme === 'dark' ? 'drop-shadow(0 2px 6px rgba(0,0,0,0.3))' : 'none',
        }}
      />
      {subtitle && (
        <span
          style={{
            fontSize: '0.75rem',
            color: theme === 'dark' ? '#94a3b8' : '#64748b',
            borderLeft: '1px solid #cbd5e1',
            paddingLeft: '8px',
            lineHeight: 1.2,
            fontWeight: 600,
          }}
        >
          {subtitle}
        </span>
      )}
    </div>
  );
}
