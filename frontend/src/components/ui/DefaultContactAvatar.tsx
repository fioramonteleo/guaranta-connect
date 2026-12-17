'use client';

import React from 'react';
import { User } from 'lucide-react';

interface DefaultContactAvatarProps {
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

const SIZE_MAP = {
  sm: { box: 'h-8 w-8', icon: 'h-4 w-4' },
  md: { box: 'h-10 w-10', icon: 'h-5 w-5' },
  lg: { box: 'h-12 w-12', icon: 'h-6 w-6' },
};

export function DefaultContactAvatar({
  size = 'md',
  className = '',
}: DefaultContactAvatarProps) {
  const dims = SIZE_MAP[size];
  return (
    <div
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-[#E5E7EB] text-[#6B7280] ${dims.box} ${className}`}
    >
      <User className={dims.icon} strokeWidth={1.75} />
    </div>
  );
}
