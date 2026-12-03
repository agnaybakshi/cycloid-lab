/** Plot helpers keep axis domains and missing samples explicit. */
export type ChartDomain = readonly [number, number];
export const finiteNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value);
const clean = (value: number) => Number(value.toPrecision(12));

export function niceStep(span: number, intervals = 4): number {
  if (!finiteNumber(span) || span <= 0) return 1;
  const raw = span / Math.max(1, intervals), power = 10 ** Math.floor(Math.log10(raw)), fraction = raw / power;
  return [1, 2, 2.5, 5, 10].reduce((best, candidate) => Math.abs(candidate - fraction) < Math.abs(best - fraction) ? candidate : best, 1) * power;
}
export function validDomain(domain: ChartDomain | undefined): domain is ChartDomain {
  return !!domain && finiteNumber(domain[0]) && finiteNumber(domain[1]) && domain[1] > domain[0];
}
/** Forces and losses use zero as the baseline; signed values retain both signs. */
export function valueDomain(values: readonly unknown[], explicit?: ChartDomain): ChartDomain {
  if (validDomain(explicit)) return explicit;
  const finite = values.filter(finiteNumber);
  if (!finite.length || finite.every(value => value === 0)) return [0, 1];
  const low = Math.min(0, ...finite), high = Math.max(0, ...finite), step = niceStep(high - low), tolerance = 1e-10;
  const min = clean(Math.floor(low / step + tolerance) * step), max = clean(Math.ceil(high / step - tolerance) * step);
  return min < max ? [min, max] : [min, min + 1];
}
export function coordinateDomain(values: readonly number[], bars = false, explicit?: ChartDomain): ChartDomain {
  if (validDomain(explicit)) return explicit;
  const finite = [...new Set(values.filter(finiteNumber))].sort((a, b) => a - b);
  if (!finite.length) return [0, 1];
  if (finite.length === 1) return [finite[0] - 0.5, finite[0] + 0.5];
  const low = finite[0], high = finite[finite.length - 1];
  if (!bars) return [low, high];
  const gap = Math.min(...finite.slice(1).map((value, i) => value - finite[i]));
  return [low - gap * 0.6, high + gap * 0.6];
}
export function axisTicks(domain: ChartDomain, options: { integer?: boolean; requested?: readonly number[]; target?: number } = {}): number[] {
  const [low, high] = domain, epsilon = (high - low) * 1e-9;
  if (options.requested) return [...new Set(options.requested.filter(v => finiteNumber(v) && v >= low - epsilon && v <= high + epsilon))].sort((a, b) => a - b);
  const target = options.target ?? 5;
  if (options.integer) {
    const first = Math.ceil(low), last = Math.floor(high);
    if (last < first) return [];
    if (last - first <= 6) return Array.from({ length: last - first + 1 }, (_, i) => first + i);
    const step = Math.max(1, Math.ceil(niceStep(last - first, target - 1))), ticks = [first];
    for (let value = Math.ceil((first + 1) / step) * step; value < last; value += step) ticks.push(value);
    if (ticks.length > 1 && last - ticks[ticks.length - 1] < step * 0.5) ticks.pop();
    ticks.push(last);
    return ticks;
  }
  const step = niceStep(high - low, target - 1), ticks = [low];
  for (let value = Math.ceil((low + epsilon) / step) * step; value < high - epsilon; value += step) {
    if (value - low >= step * 0.5) ticks.push(clean(value));
  }
  if (ticks.length > 1 && high - ticks[ticks.length - 1] < step * 0.5) ticks.pop();
  ticks.push(high);
  return ticks.map(clean);
}
export function chartValue(value: number): string {
  if (!finiteNumber(value)) return 'N/A';
  if (value === 0) return '0';
  if (Math.abs(value) >= 100000 || Math.abs(value) < 0.001) return value.toExponential(2);
  return Number(value.toPrecision(4)).toLocaleString('en-US', { maximumFractionDigits: 6 });
}

/** Keep a long axis label legible inside narrow plots, without abbreviating units. */
export function axisLabelLines(label: string, maxCharacters: number): string[] {
  if (label.length <= maxCharacters) return [label];
  const spaces = [...label.matchAll(/\s+/g)].map(match => match.index!);
  if (!spaces.length) return [label];
  const middle = label.length / 2;
  const split = spaces.reduce((best, candidate) => Math.abs(candidate - middle) < Math.abs(best - middle) ? candidate : best);
  return [label.slice(0, split).trim(), label.slice(split).trim()];
}
/** A nonfinite coordinate or value starts a new subpath; it never joins across a gap. */
export function linePath(x: readonly number[], values: readonly (number | null)[], sx: (x: number) => number, sy: (y: number) => number): string {
  const parts: string[] = [];
  let connected = false;
  for (let i = 0; i < x.length; i++) {
    const value = values[i];
    if (!finiteNumber(x[i]) || !finiteNumber(value)) { connected = false; continue; }
    const px = sx(x[i]), py = sy(value);
    if (!finiteNumber(px) || !finiteNumber(py)) { connected = false; continue; }
    parts.push(`${connected ? 'L' : 'M'}${px.toFixed(2)},${py.toFixed(2)}`);
    connected = true;
  }
  return parts.join(' ');
}
export function closestSample(x: readonly number[], target: number): number | null {
  if (!finiteNumber(target)) return null;
  let closest: number | null = null;
  x.forEach((value, index) => {
    if (finiteNumber(value) && (closest === null || Math.abs(value - target) < Math.abs(x[closest] - target))) closest = index;
  });
  return closest;
}
