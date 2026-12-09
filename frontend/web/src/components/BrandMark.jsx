import React from 'react';

export function BrandMark({ size = 26, inverse = false, className = '' }) {
  const bg = inverse ? '#FAF9F6' : '#111214';
  const stroke = inverse ? '#111214' : '#F5F4F0';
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
      <rect width="36" height="36" rx="8.5" fill={bg} />
      <circle cx="30" cy="6" r="1.75" fill="#FF5A1F" />
      <path
        d="M8.5 26V11.2C8.5 10.26 9.64 9.79 10.31 10.45L18 18.05L25.69 10.45C26.36 9.79 27.5 10.26 27.5 11.2V26"
        stroke={stroke}
        strokeWidth="3.1"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M12.5 26L18 20.5L23.5 26"
        stroke="#FF5A1F"
        strokeWidth="2.6"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="18" cy="18.05" r="2.2" fill="#FF5A1F" />
    </svg>
  );
}
