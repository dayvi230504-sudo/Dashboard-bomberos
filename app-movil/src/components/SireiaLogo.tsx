import React from 'react';

interface SireiaLogoProps {
  size?: 'sm' | 'md' | 'lg';
}

export const SireiaLogo: React.FC<SireiaLogoProps> = ({ size = 'md' }) => {
  const sizes = {
    sm: 'w-10 h-10',
    md: 'w-12 h-12',
    lg: 'w-16 h-16',
  };

  return (
    <div className={`${sizes[size]} bg-[#1e3a5f] rounded-lg flex flex-col items-center justify-center p-1.5`}>
      {/* Logo SYREIAX basado en las imágenes */}
      <div className="relative w-full h-full">
        {/* Círculo con gradiente naranja-verde */}
        <svg viewBox="0 0 100 100" className="w-full h-full">
          <defs>
            <linearGradient id="gradient" x1="0%" y1="0%" x2="100%" y2="0%">
              <stop offset="0%" stopColor="#ff6b35" />
              <stop offset="50%" stopColor="#f7b733" />
              <stop offset="100%" stopColor="#4ecdc4" />
            </linearGradient>
          </defs>
          {/* Arco superior */}
          <path
            d="M 20 50 Q 50 20, 80 50"
            stroke="url(#gradient)"
            strokeWidth="8"
            fill="none"
            strokeLinecap="round"
          />
          {/* Formas apiladas */}
          <rect x="35" y="45" width="30" height="8" rx="2" fill="#ff6b35" />
          <rect x="38" y="55" width="24" height="6" rx="2" fill="#4ecdc4" />
          <rect x="40" y="63" width="20" height="6" rx="2" fill="#4ecdc4" />
        </svg>
      </div>
      <div className="text-white text-[6px] font-bold leading-tight mt-0.5">
        <div>SYREIAX</div>
        <div className="text-[4px]">GLOBAL</div>
      </div>
    </div>
  );
};

export default SireiaLogo;
