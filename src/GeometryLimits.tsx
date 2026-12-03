import { profileLimits, type Params } from './model';
import { Explained, InfoButton } from './InfoButton';

export function GeometryLimits({ p }: { p: Params }) {
  const limits = profileLimits(p);
  if (!limits) return null;
  const margin = limits.currentOffsetFactor;
  const failed = margin === null || margin <= 0 || p.e >= limits.undercutE;
  const close = !failed && margin < limits.requiredOffsetFactor;
  const number = (v:number|null, digits=4) => v === null || !Number.isFinite(v) ? '—' : v.toFixed(digits);
  return <section className={`geometry-limits ${failed ? 'failed' : close ? 'close' : ''}`} aria-label="Calculated profile limits">
    <div className="limit-heading"><strong>Calculated profile limits</strong><InfoButton label="Calculated profile limits" help={{meaning:'Cusp limits for the current ring count, pitch diameter, roller size and profile relief.',caution:'Passing these checks means a regular mathematical curve. Fit, bearing capacity and strength need separate checks.'}}/></div>
    <dl>
      <div><dt><Explained label="Eccentricity boundary" help={{meaning:'Offset where the finished cycloid first forms a cusp. Stay strictly below it.',increase:'A larger pitch circle or smaller ring roller can raise the boundary.',decrease:'Larger ring rollers or more profile relief lower the boundary.',caution:'A failure boundary, not a recommended setting. The simpler e < R/N rule is insufficient.',diagram:'eccentricity'}}/></dt><dd>{number(limits.undercutE,6)} mm</dd></div>
      <div><dt><Explained label="5% margin point" help={{meaning:'Eccentricity at which the profile regularity margin falls to 5%.',caution:'Above this point the curve is close to a cusp. Five percent is a screening threshold, not a strength or printing safety margin.'}}/></dt><dd>{number(limits.marginE,6)} mm</dd></div>
      <div><dt><Explained label="Current profile margin" help={{meaning:'Geometric distance from the offset-curve cusp condition, expressed as a percentage.',formula:'100 × min[1 − (roller radius + relief) × base curvature]',increase:'More room before cusp formation.',decrease:'Sharper convex flank; zero is a cusp and negative is a fold.',caution:'Positive does not establish printability or strength.'}}/></dt><dd>{margin === null ? 'Undefined' : `${number(margin*100,3)}%`}</dd></div>
      <div><dt><Explained label="Smallest convex radius" help={{meaning:'Radius of the sharpest outward bend on the finished disc edge.',increase:'Rounder flank; easier to reproduce accurately.',decrease:'Sharper flank; more sensitive to profile errors and contact concentration.',caution:'Compare with the printing or cutting process. Not the overall disc radius.',diagram:'curvature'}}/></dt><dd>{failed ? 'Folded / undefined' : `${number(limits.minConvexRadius)} mm`}</dd></div>
    </dl>
    <p role={failed || close ? 'status' : undefined}>{failed ? 'Outside the smooth-profile limit. Reduce eccentricity, roller diameter or relief, or enlarge the pitch circle.' : close ? 'Near the cusp boundary. A positive margin alone is not enough for manufacture.' : 'Regular profile branch. Bearings, fit and strength still need separate checks.'}</p>
  </section>;
}
