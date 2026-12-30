import React from 'react';

interface SidequestLogoProps {
  compact?: boolean;
  size?: 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_MAP = {
  sm: { icon: 34, text: 'text-xl', gap: 'gap-2', sparkles: false },
  md: { icon: 46, text: 'text-3xl', gap: 'gap-2.5', sparkles: true },
  lg: { icon: 60, text: 'text-4xl sm:text-5xl', gap: 'gap-3', sparkles: true },
  xl: { icon: 76, text: 'text-5xl sm:text-7xl', gap: 'gap-4', sparkles: true },
};

export const SidequestIcon: React.FC<{ size?: number; className?: string }> = ({
  size = 44,
  className = '',
}) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 64 64"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={`shrink-0 ${className}`}
    aria-hidden="true"
  >
    {/* Offset dark plum shadow */}
    <rect
      x="10"
      y="11"
      width="46"
      height="46"
      rx="11"
      transform="rotate(-6 33 34)"
      fill="#282339"
    />
    {/* Tilted lime-green rounded square with deep plum outline */}
    <rect
      x="6"
      y="7"
      width="46"
      height="46"
      rx="11"
      transform="rotate(-6 29 30)"
      fill="#D9ED9D"
      stroke="#282339"
      strokeWidth="3.8"
    />
    {/* Pixel-inspired bent arrow pointing right */}
    <g transform="rotate(-6 29 30)">
      <path
        d="M17 19H25V31H33V25.5L43 34.5L33 43.5V38H17V19Z"
        fill="#282339"
      />
      <rect x="19" y="21" width="4" height="4" fill="#7655B5" opacity="0.25" />
    </g>
  </svg>
);

export const SidequestLogo: React.FC<SidequestLogoProps> = ({
  compact = false,
  size = 'md',
  className = '',
}) => {
  const cfg = SIZE_MAP[size];

  if (compact) {
    return (
      <span className={`inline-flex items-center gap-2 select-none ${className}`} aria-label="SIDEQUEST">
        <SidequestIcon size={cfg.icon} />
      </span>
    );
  }

  return (
    <span
      className={`relative inline-flex items-center ${cfg.gap} select-none whitespace-nowrap shrink-0 ${className}`}
      aria-label="SIDEQUEST"
    >
      <SidequestIcon size={cfg.icon} />
      <span className="relative inline-flex items-baseline leading-none tracking-[-0.04em] font-display font-extrabold">
        <span className={`${cfg.text} text-[#282339]`}>SIDE</span>
        <span className={`relative ${cfg.text} text-[#7655B5]`}>
          QUEST
          {/* Hand-drawn purple underline beneath QUEST */}
          <svg
            viewBox="0 0 180 18"
            fill="none"
            className="absolute -bottom-2 left-0 w-full h-[10px] sm:h-[12px] pointer-events-none"
            preserveAspectRatio="none"
            aria-hidden="true"
          >
            <path
              d="M3 12C35 5 88 3 177 9"
              stroke="#7655B5"
              strokeWidth="4.5"
              strokeLinecap="round"
            />
            <path
              d="M22 15C65 11 124 10 162 14"
              stroke="#D9ED9D"
              strokeWidth="3"
              strokeLinecap="round"
            />
          </svg>
        </span>
      </span>

      {/* Minimal sparkles / doodles around the logo */}
      {cfg.sparkles && (
        <svg
          viewBox="0 0 28 28"
          fill="none"
          className="w-5 h-5 sm:w-6 sm:h-6 -mt-6 -ml-1 shrink-0 pointer-events-none"
          aria-hidden="true"
        >
          <path
            d="M14 2L16.2 10.2L24 12.5L16.2 14.8L14 23L11.8 14.8L4 12.5L11.8 10.2L14 2Z"
            fill="#EAAE71"
            stroke="#282339"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
          <circle cx="24" cy="5" r="2" fill="#7655B5" />
        </svg>
      )}
    </span>
  );
};
