import { DEFAULT_PARAMS, sampleProfile, TAU } from './model';

// A seven-lobe cycloid inside eight fixed rollers, at zero input phase.
// Reuse the simulator's profile equation rather than drawing a generic cog.
const mark = { ...DEFAULT_PARAMS, N: 8, R: 12, rollerRadius: 1.75, e: .95, profileClearance: 0 };
const outline = sampleProfile(mark, 280)
  .map((point, index) => `${index ? 'L' : 'M'}${(18 + mark.e + point.x).toFixed(3)},${(18 + point.y).toFixed(3)}`)
  .join(' ') + ' Z';
const rollers = Array.from({ length: mark.N }, (_, index) => ({
  x: 18 + mark.R * Math.cos(TAU * index / mark.N),
  y: 18 + mark.R * Math.sin(TAU * index / mark.N),
}));

export function CycloidLogo() {
  return <svg className="cycloid-logo" width="32" height="32" viewBox="0 0 36 36" aria-hidden="true" focusable="false">
    <circle cx="18" cy="18" r="15.3" fill="none" stroke="#57988f" strokeWidth=".8" />
    <path d={outline} fill="#54b4a3" fillOpacity=".32" stroke="#9de5d7" strokeWidth="1" strokeLinejoin="round" />
    {rollers.map((roller, index) => <circle key={index} cx={roller.x} cy={roller.y} r={mark.rollerRadius}
      fill="#112228" stroke="#9de5d7" strokeWidth="1" />)}
    <circle cx={18 + mark.e} cy="18" r="3.6" fill="#112228" stroke="#9de5d7" strokeWidth="1" />
    <circle cx="18" cy="18" r="1.25" fill="#e8faf4" />
  </svg>;
}
