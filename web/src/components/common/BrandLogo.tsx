import React from 'react';

interface BrandLogoProps {
  size?: 'sm' | 'md' | 'lg' | 'xl';
  showText?: boolean;
  variant?: 'dark' | 'light';
  className?: string;
  withBadge?: boolean;
}

export const BrandLogo: React.FC<BrandLogoProps> = ({
  size = 'md',
  showText = true,
  variant = 'dark',
  className = '',
  withBadge = false,
}) => {
  const reactId = React.useId().replace(/:/g, '');
  const glowGradId = `gh-glow-grad-${reactId}`;
  const arrowGradId = `gh-arrow-grad-${reactId}`;

  // Dimensions for the icon container
  const sizeClasses = {
    sm: {
      box: 'w-7 h-7 rounded-lg',
      svg: 'w-4 h-4',
      text: 'text-base',
      badge: 'text-[9px] px-1 py-0.2',
    },
    md: {
      box: 'w-10 h-10 rounded-xl',
      svg: 'w-5 h-5',
      text: 'text-[19px] sm:text-[20px]',
      badge: 'text-[10px] px-1.5 py-0.5',
    },
    lg: {
      box: 'w-12 h-12 rounded-2xl',
      svg: 'w-6 h-6',
      text: 'text-2xl',
      badge: 'text-xs px-2 py-0.5',
    },
    xl: {
      box: 'w-14 h-14 rounded-2xl',
      svg: 'w-7 h-7',
      text: 'text-3xl',
      badge: 'text-xs px-2.5 py-1',
    },
  }[size];

  return (
    <div className={`inline-flex items-center gap-3 select-none ${className}`}>
      {/* Icon Badge */}
      <div
        className={`relative ${sizeClasses.box} bg-gradient-to-br from-[#38BDF8] via-[#0284C7] to-[#0369A1] p-0.5 flex items-center justify-center shadow-md shadow-sky-500/25 group-hover:shadow-sky-500/40 group-hover:scale-105 transition-all duration-200 border border-white/20`}
      >
        {/* Subtle inner specular shine overlay */}
        <div className="absolute inset-0 rounded-[inherit] bg-gradient-to-t from-transparent via-white/5 to-white/25 pointer-events-none" />

        {/* Custom Geometric "G" + Upward Career Arrow SVG */}
        <svg
          viewBox="0 0 32 32"
          fill="none"
          xmlns="http://www.w3.org/2000/svg"
          className={`${sizeClasses.svg} text-white drop-shadow-xs relative z-10`}
        >
          <defs>
            <linearGradient id={glowGradId} x1="4" y1="4" x2="28" y2="28" gradientUnits="userSpaceOnUse">
              <stop stopColor="#FFFFFF" />
              <stop offset="0.8" stopColor="#E0F2FE" />
              <stop offset="1" stopColor="#BAE6FD" />
            </linearGradient>
            <linearGradient id={arrowGradId} x1="16" y1="16" x2="26" y2="6" gradientUnits="userSpaceOnUse">
              <stop stopColor="#E0F2FE" />
              <stop offset="1" stopColor="#FFFFFF" />
            </linearGradient>
          </defs>

          {/* Bold geometric loop of the 'G' */}
          <path
            d="M17.5 7.5C12.25 7.5 8 11.75 8 17C8 22.25 12.25 26.5 17.5 26.5C22.75 26.5 26.5 22.5 26.5 17.5H17.5"
            stroke={`url(#${glowGradId})`}
            strokeWidth="3.2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Upward diagonal arrow breakthrough representing getting hired / upward career launch */}
          <path
            d="M18.5 13.5L25 7M25 7H19.5M25 7V12.5"
            stroke={`url(#${arrowGradId})`}
            strokeWidth="2.8"
            strokeLinecap="round"
            strokeLinejoin="round"
          />

          {/* Micro spark dot at the focal center */}
          <circle cx="17.5" cy="17.5" r="1.5" fill="#FFFFFF" />
        </svg>
      </div>

      {/* Brand Typography */}
      {showText && (
        <div className="flex items-center gap-1.5 leading-none">
          <span
            style={{ fontFamily: "'Space Grotesk', 'Outfit', -apple-system, sans-serif" }}
            className={`font-bold tracking-[-0.035em] ${sizeClasses.text} ${
              variant === 'light' ? 'text-white' : 'text-[#0F172A]'
            }`}
          >
            Get
            <span className="bg-gradient-to-r from-[#0284C7] via-[#0369A1] to-[#0284C7] bg-clip-text text-transparent ml-1 font-extrabold">
              Hired
            </span>
          </span>

          {withBadge && (
            <span
              style={{ fontFamily: "'Space Grotesk', sans-serif" }}
              className={`font-bold tracking-wider uppercase rounded-md border ${sizeClasses.badge} ${
                variant === 'light'
                  ? 'bg-white/10 text-sky-200 border-white/20'
                  : 'bg-sky-50 text-[#0284C7] border-sky-200/80'
              }`}
            >
              AI
            </span>
          )}
        </div>
      )}
    </div>
  );
};

