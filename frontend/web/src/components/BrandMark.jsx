import React from 'react';

/* Official mlopsde.me swift mark (planned 2028 domain migration: mlopsde.me -> mlopsdev.com)
 * Exact 2-path vector traced from master formation film (#FD562A on #0F1015).
 */
export const SWIFT_WING_PATH =
  'M 14.0 13.75 L 36.25 14.0 L 43.25 15.5 L 51.25 19.0 L 54.25 21.0 L 58.5 24.75 L 62.25 29.5 L 65.25 34.75 L 58.25 38.0 L 32.75 49.5 L 41.0 40.75 Z';
export const SWIFT_BODY_PATH =
  'M 74.25 37.25 L 79.0 37.5 L 82.5 39.0 L 83.75 40.0 L 91.0 41.0 L 92.25 41.25 L 92.0 41.5 L 81.5 46.0 L 79.5 49.0 L 76.5 52.25 L 70.75 56.5 L 66.25 58.75 L 60.5 60.75 L 52.75 62.5 L 48.0 63.0 L 47.0 63.5 L 12.75 86.25 L 16.75 80.5 L 29.0 63.25 L 8.0 55.5 L 31.75 55.5 L 64.75 40.25 L 70.5 38.0 Z';

export function BrandMark({ size = 28, inverse = false, boxed = true, className = '' }) {
  const bg = inverse ? '#F4F2EC' : '#0F1015';
  const fill = '#FD562A';

  if (!boxed) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 100 100"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        className={`shrink-0 ${className}`.trim()}
        aria-hidden="true"
      >
        <path d={SWIFT_WING_PATH} fill={fill} />
        <path d={SWIFT_BODY_PATH} fill={fill} />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`.trim()}
      aria-hidden="true"
    >
      <rect width="100" height="100" rx="22" fill={bg} />
      <g transform="translate(10 10) scale(0.8)">
        <path d={SWIFT_WING_PATH} fill={fill} />
        <path d={SWIFT_BODY_PATH} fill={fill} />
      </g>
    </svg>
  );
}
