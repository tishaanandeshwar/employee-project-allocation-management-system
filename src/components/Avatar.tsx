import React, { useEffect, useState } from 'react';

interface AvatarProps {
  src?: string;
  name: string;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const PALETTES = [
  'bg-[#B7E51A]/30 text-[#191927] dark:bg-[#B7E51A]/25 dark:text-[#DDF874]',
  'bg-[#A77BEA]/25 text-[#3B1D6E] dark:bg-[#A77BEA]/25 dark:text-[#DFCCFA]',
  'bg-[#F5B82E]/25 text-[#543A03] dark:bg-[#F5B82E]/25 dark:text-[#FCE09A]',
  'bg-slate-200 text-[#191927] dark:bg-slate-700 dark:text-slate-100',
];

function getInitials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getPaletteClass(name: string): string {
  let hash = 0;
  for (let i = 0; i < name.length; i++) {
    hash = (hash * 31 + name.charCodeAt(i)) % PALETTES.length;
  }
  return PALETTES[Math.abs(hash) % PALETTES.length];
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'w-7 h-7 text-[11px]',
  sm: 'w-9 h-9 text-xs',
  md: 'w-11 h-11 text-sm',
  lg: 'w-14 h-14 text-base',
  xl: 'w-16 h-16 text-lg',
};

export const Avatar: React.FC<AvatarProps> = ({ src, name, size = 'md', className = '' }) => {
  const [imgError, setImgError] = useState(false);

  useEffect(() => {
    setImgError(false);
  }, [src]);

  const sizeClass = SIZE_CLASSES[size];

  if (src && !imgError) {
    return (
      <img
        src={src}
        alt={name}
        referrerPolicy="no-referrer"
        onError={() => setImgError(true)}
        className={`${sizeClass} rounded-full object-cover shrink-0 bg-slate-200 dark:bg-slate-700 ${className}`}
      />
    );
  }

  return (
    <div
      aria-label={name}
      className={`${sizeClass} ${getPaletteClass(name)} rounded-full flex items-center justify-center font-semibold shrink-0 select-none ${className}`}
    >
      {getInitials(name)}
    </div>
  );
};
