import { useEffect, useId, useState } from 'react';

const SPINE = 'M19.3 49V25A9.5 9.5 0 0 1 28.8 15.5H49';

// The motion plays once when the app opens, then only when the mouse is over the logo.
let opened = false;

export default function Brand() {
  const id = useId();
  const [plays, setPlays] = useState(opened ? 0 : 1);
  useEffect(() => {
    opened = true;
  }, []);

  return (
    <span className="brand" onMouseEnter={() => setPlays((n) => n + 1)}>
      {/* A new key restarts the motion */}
      <svg key={plays} className={'brand-mark' + (plays ? ' playing' : '')} viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id={id + 'outer'} gradientUnits="userSpaceOnUse" x1="9" y1="43" x2="39" y2="5">
            <stop style={{ stopColor: 'var(--coin-low)' }} />
            <stop offset=".5" style={{ stopColor: 'var(--coin-mid)' }} />
            <stop offset="1" style={{ stopColor: 'var(--coin-high)' }} />
          </linearGradient>
          <linearGradient id={id + 'inner'} gradientUnits="userSpaceOnUse" x1="24" y1="44" x2="46" y2="22">
            <stop style={{ stopColor: 'var(--coin-inner-low)' }} />
            <stop offset="1" style={{ stopColor: 'var(--coin-inner-high)' }} />
          </linearGradient>
          <linearGradient id={id + 'light'} gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="12" y2="0">
            <stop stopColor="#fff" stopOpacity="0" />
            <stop offset=".5" stopColor="#fff" stopOpacity=".8" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id={id + 'cut'}>
            <rect width="48" height="48" fill="#fff" />
            <g fill="none" stroke="#000" strokeWidth="5.8">
              <path className="cut" pathLength="1" d={SPINE} />
              <path className="cut" pathLength="1" d="M19.3 38.5A9 9 0 0 1 28.3 29.5H37.2" />
            </g>
          </mask>
          <clipPath id={id + 'edge'}>
            <circle cx="24" cy="24" r="21.5" />
          </clipPath>
        </defs>
        <g className="coin">
          <g mask={`url(#${id}cut)`}>
            <circle cx="24" cy="24" r="21.5" fill={`url(#${id}outer)`} />
            <path clipPath={`url(#${id}edge)`} d={SPINE + 'V49Z'} fill={`url(#${id}inner)`} />
            <circle cx="24" cy="24" r="21" fill="none" stroke="#fff7ea" strokeOpacity=".26" strokeWidth=".7" />
            <g clipPath={`url(#${id}edge)`}>
              <rect className="shine" y="-6" width="12" height="62" fill={`url(#${id}light)`} />
            </g>
          </g>
        </g>
      </svg>
      Finverse
    </span>
  );
}
