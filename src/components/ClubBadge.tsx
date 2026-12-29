import React, { useState } from 'react';
import { Club } from '../types/game';
import { CLUB_CRESTS } from '../data/clubCrests';

interface ClubBadgeProps {
  club: Pick<Club, 'id' | 'name' | 'shortName' | 'primaryColor' | 'secondaryColor'>;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'xl';
  className?: string;
}

const SIZE_CLASSES: Record<NonNullable<ClubBadgeProps['size']>, { box: string; img: string; text: string }> = {
  xs: { box: 'w-5 h-5 rounded', img: 'w-5 h-5', text: 'text-[8px]' },
  sm: { box: 'w-6 h-6 rounded-md', img: 'w-6 h-6', text: 'text-[9px]' },
  md: { box: 'w-8 h-8 rounded-lg', img: 'w-8 h-8', text: 'text-[10px]' },
  lg: { box: 'w-11 h-11 rounded-xl', img: 'w-11 h-11', text: 'text-xs' },
  xl: { box: 'w-14 h-14 rounded-2xl', img: 'w-14 h-14', text: 'text-sm' },
};

export const ClubBadge: React.FC<ClubBadgeProps> = ({ club, size = 'md', className = '' }) => {
  const [imgFailed, setImgFailed] = useState(false);
  const crestUrl = CLUB_CRESTS[club.id];
  const dims = SIZE_CLASSES[size];

  if (crestUrl && !imgFailed) {
    return (
      <span
        className={`${dims.box} inline-flex items-center justify-center shrink-0 overflow-hidden bg-slate-900/40 p-0.5 ${className}`}
      >
        <img
          src={crestUrl}
          alt={club.name}
          loading="lazy"
          onError={() => setImgFailed(true)}
          className={`${dims.img} object-contain drop-shadow-sm`}
        />
      </span>
    );
  }

  const lightBg = ['#FFFFFF', '#FFDD00', '#FDE100', '#FFE114', '#FDB913', '#FFD100', '#FFF200', '#FBEE23'].includes(
    club.primaryColor.toUpperCase()
  );

  return (
    <span
      className={`${dims.box} ${dims.text} inline-flex items-center justify-center font-black border border-white/15 shrink-0 shadow-sm ${className}`}
      style={{
        backgroundColor: club.primaryColor,
        color: lightBg ? '#0f172a' : '#ffffff',
      }}
    >
      {club.shortName}
    </span>
  );
};
