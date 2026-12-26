import React from 'react';

export function BrandMark({ size = 24, inverse = false, className = '' }) {
  const bg = inverse ? '#FFFFFF' : '#0F172A';
  const stroke = inverse ? '#0F172A' : '#FFFFFF';
  const accent = inverse ? '#1D4ED8' : '#60A5FA';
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
      <rect width="36" height="36" rx="7" fill={bg} />
      <path
        d="M9 25V11.5C9 10.6 10.08 10.14 10.72 10.78L18 18L25.28 10.78C25.92 10.14 27 10.6 27 11.5V25"
        stroke={stroke}
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13 25L18 20L23 25"
        stroke={accent}
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
