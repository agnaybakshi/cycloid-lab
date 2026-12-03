import { formatNumber } from './precision';
import { useEffect, useId, useRef, useState } from 'react';
import { axisLabelLines, axisTicks, chartValue, closestSample, coordinateDomain, finiteNumber, linePath, valueDomain, type ChartDomain } from './chartMath';

export type Series = { name: string; color: string; values: (number | null)[] };
export type ChartProps = {
  x: number[]; series: Series[]; xLabel: string; yLabel: string;
  height?: number; percent?: boolean; kind?: 'line' | 'bar';
  xDomain?: ChartDomain; yDomain?: ChartDomain;
  integerXTicks?: boolean; xTicks?: readonly number[]; yTicks?: readonly number[];
  title?: string; description?: string;
};

export function Chart({ x, series, xLabel, yLabel, height = 240, percent = false, kind = 'line',
  xDomain, yDomain, integerXTicks = false, xTicks, yTicks, title, description }: ChartProps) {
  const [hover, setHover] = useState<number | null>(null);
  const [keyboard, setKeyboard] = useState(false);
  const [width, setWidth] = useState(640);
  const svgRef = useRef<SVGSVGElement>(null);
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const values = series.flatMap(s => s.values.filter((value, i): value is number => finiteNumber(value) && finiteNumber(x[i])));
  const indices = x.map((value, index) => finiteNumber(value) ? index : -1).filter(index => index >= 0);
  const hasData = values.length > 0 && indices.length > 0;
  useEffect(() => {
    const svg = svgRef.current;
    if (!svg) return;
    const update = () => {
      const measured = svg.getBoundingClientRect().width;
      if (measured > 0) setWidth(Math.max(160, Math.round(measured)));
    };
    update();
    if (typeof ResizeObserver === 'undefined') {
      window.addEventListener('resize', update);
      return () => window.removeEventListener('resize', update);
    }
    const observer = new ResizeObserver(update);
    observer.observe(svg);
    return () => observer.disconnect();
  }, [hasData]);
  if (!hasData) return <div className="chart-empty" role="status">No defined values at this operating point.</div>;
  const active = hover !== null && indices.includes(hover) ? hover : null;
  const W = width, H = Math.max(height, 210), T = 16;
  const [min, max] = valueDomain(values, yDomain ?? (percent ? [0, 100] : undefined));
  const [xmin, xmax] = coordinateDomain(x, kind === 'bar', xDomain);
  const ytickValues = axisTicks([min, max], { requested: yTicks });
  const L = Math.max(56, Math.min(96, Math.ceil(15 + Math.max(...ytickValues.map(v => chartValue(v).length + (percent ? 1 : 0)), 1) * 8.6)));
  const R = Math.max(25, Math.min(50, Math.ceil(chartValue(xmax).length * 4.3 + 4)));
  const labelLines = axisLabelLines(xLabel, Math.max(18, Math.floor((W - 16) / 7.5)));
  const B = labelLines.length > 1 ? 67 : 51;
  const plotWidth = W - L - R, plotHeight = H - T - B;
  const sx = (v: number) => L + (v - xmin) / (xmax - xmin) * plotWidth;
  const sy = (v: number) => T + (max - v) / (max - min) * plotHeight;
  const xtickValues = axisTicks([xmin, xmax], { integer: integerXTicks, requested: xTicks, target: Math.max(3, Math.min(6, Math.floor(plotWidth / 75) + 1)) });
  const sortedX = [...new Set(indices.map(i => x[i]))].sort((a, b) => a - b);
  const spacing = sortedX.length > 1 ? Math.min(...sortedX.slice(1).map((v, i) => sx(v) - sx(sortedX[i]))) : plotWidth * 0.5;
  const groupWidth = Math.min(spacing * 0.8, 64), barWidth = groupWidth / Math.max(1, series.length);
  const baseline = sy(Math.min(max, Math.max(min, 0)));
  const outside = series.reduce((total, s) => total + s.values.filter((v, i) => finiteNumber(v) && finiteNumber(x[i]) &&
    (v < min - (max - min) * 1e-9 || v > max + (max - min) * 1e-9 || x[i] < xmin - (xmax - xmin) * 1e-9 || x[i] > xmax + (xmax - xmin) * 1e-9)).length, 0);
  const name = title ?? `${yLabel} versus ${xLabel}`;
  const pointAt = (clientX: number, element: SVGSVGElement) => {
    const rect = element.getBoundingClientRect();
    if (!rect.width) return;
    const position = (clientX - rect.left) / rect.width * W;
    const target = xmin + Math.max(0, Math.min(1, (position - L) / plotWidth)) * (xmax - xmin);
    setHover(closestSample(x, target)); setKeyboard(false);
  };
  return <div className="chart-wrap">
    <div className="chart-unit">{yLabel}</div>
    <svg ref={svgRef} viewBox={`0 0 ${W} ${H}`} role="img" tabIndex={0} aria-labelledby={`${id}-title`} aria-describedby={`${id}-description`}
      style={{ touchAction: 'pan-y' }}
      onPointerMove={event => pointAt(event.clientX, event.currentTarget)}
      onPointerDown={event => pointAt(event.clientX, event.currentTarget)}
      onPointerLeave={event => { if (event.pointerType !== 'touch' && !keyboard) setHover(null); }}
      onFocus={() => { setKeyboard(true); setHover(current => current !== null && indices.includes(current) ? current : indices[0]); }} onBlur={() => { setKeyboard(false); setHover(null); }}
      onKeyDown={event => {
        if (!['ArrowLeft', 'ArrowRight', 'Home', 'End', 'Escape'].includes(event.key)) return;
        event.preventDefault(); setKeyboard(true);
        if (event.key === 'Escape') { setHover(null); return; }
        const position = active === null ? 0 : indices.indexOf(active);
        const next = event.key === 'Home' ? 0 : event.key === 'End' ? indices.length - 1 : Math.max(0, Math.min(indices.length - 1, position + (event.key === 'ArrowRight' ? 1 : -1)));
        setHover(indices[next]);
      }}>
      <title id={`${id}-title`}>{name}</title>
      <desc id={`${id}-description`}>{description ?? (kind === 'bar' ? 'Separate bars represent individual pins; no values between pins are implied.' : 'Lines join sampled values. Undefined values leave gaps.')}
        {' '}Horizontal axis: {xLabel}. Vertical axis: {yLabel}. Hover or tap to inspect samples. When focused, use left and right arrow keys; Home and End go to the first and last samples.</desc>
      <defs><clipPath id={`${id}-clip`}><rect x={L} y={T} width={plotWidth} height={plotHeight}/></clipPath></defs>
      {ytickValues.map(v => <g key={v}>
        <line className="chart-grid" x1={L} x2={W - R} y1={sy(v)} y2={sy(v)}/>
        <text x={L - 9} y={sy(v) + 4} textAnchor="end">{chartValue(v)}{percent ? '%' : ''}</text>
      </g>)}
      {min < 0 && max > 0 && <line x1={L} x2={W - R} y1={sy(0)} y2={sy(0)} stroke="#b4c5c9" strokeWidth="1.2"/>}
      {xtickValues.map(v => <text key={v} x={sx(v)} y={H - B + 23} textAnchor="middle">{chartValue(v)}</text>)}
      <g clipPath={`url(#${id}-clip)`}>
        {kind === 'line' ? series.map(s => <g key={s.name}>
          <path d={linePath(x, s.values, sx, sy)} fill="none" stroke={s.color} strokeWidth="2.5" strokeLinejoin="round"/>
          {s.values.map((v, i) => finiteNumber(v) && finiteNumber(x[i]) &&
            ((i === 0 || !finiteNumber(s.values[i - 1]) || !finiteNumber(x[i - 1])) && (i === x.length - 1 || !finiteNumber(s.values[i + 1]) || !finiteNumber(x[i + 1])))
            ? <circle key={i} cx={sx(x[i])} cy={sy(v)} r="3" fill={s.color}/> : null)}
        </g>) : series.map((s, seriesIndex) => <g key={s.name}>
          {s.values.map((v, i) => finiteNumber(v) && finiteNumber(x[i]) ? <rect key={i}
            x={sx(x[i]) - groupWidth / 2 + seriesIndex * barWidth + barWidth * 0.07}
            y={Math.min(baseline, sy(v))} width={barWidth * 0.86} height={Math.abs(sy(v) - baseline)}
            fill={s.color} opacity={active === null || active === i ? 0.9 : 0.6}/> : null)}
        </g>)}
        {active !== null && <g>
          <line x1={sx(x[active])} x2={sx(x[active])} y1={T} y2={H - B} stroke="#80969d" strokeDasharray="3 3"/>
          {series.map((s, seriesIndex) => finiteNumber(s.values[active]) && <circle key={s.name}
            cx={kind === 'bar' ? sx(x[active]) - groupWidth / 2 + (seriesIndex + 0.5) * barWidth : sx(x[active])}
            cy={sy(s.values[active]!)} r="4" fill={s.color} stroke="white" strokeWidth="2"/>)}
        </g>}
      </g>
      <text x={(W + L - R) / 2} y={H - 3 - (labelLines.length - 1) * 16} textAnchor="middle" className="axis-label">
        {labelLines.map((line, index) => <tspan key={index} x={(W + L - R) / 2} dy={index === 0 ? 0 : 16}>{line}</tspan>)}
      </text>
    </svg>
    <div className="chart-legend" aria-live={keyboard ? 'polite' : 'off'} aria-atomic="true">
      {series.map(s => <span key={s.name}><i style={{ background: s.color }}/>{s.name}
        {active !== null && <b> {finiteNumber(s.values[active]) ? `${formatNumber(s.values[active]!)}${percent ? '%' : ''}` : 'N/A'}</b>}
      </span>)}
      {active !== null && <small>{xLabel}: {formatNumber(x[active])}</small>}
    </div>
    {outside > 0 && <p role="status" style={{ fontSize: 11, color: '#a45c38', margin: '8px 0 0' }}>{outside} sampled value{outside === 1 ? ' is' : 's are'} outside the displayed axis range.</p>}
    {values.every(value => value === 0) && <p className="chart-range-note">All defined samples are zero.</p>}
  </div>;
}
