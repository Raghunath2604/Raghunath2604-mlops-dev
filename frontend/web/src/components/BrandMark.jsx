import React from 'react';

export function BrandMark({ size = 22, inverse = false, className = '' }) {
  const bg = inverse ? '#F1EFE8' : '#0D0F12';
  const stroke = inverse ? '#0D0F12' : '#F1EFE8';
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 36 36"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`.trim()}
      aria-hidden="true"
    >
      <rect width="36" height="36" rx="2" fill={bg} />
      <path
        d="M9 25V11.5C9 10.6 10.08 10.14 10.72 10.78L18 18L25.28 10.78C25.92 10.14 27 10.6 27 11.5V25"
        stroke={stroke}
        strokeWidth="3"
        strokeLinecap="square"
        strokeLinejoin="miter"
      />
      <rect x="16" y="21" width="4" height="4" fill={stroke} />
    </svg>
  );
}
