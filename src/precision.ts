/** Formatting only: never feed rounded display values back into the model. */
export function formatNumber(value: number | null | undefined, digits = 3): string {
  if (value == null || !Number.isFinite(value)) return '—';
  const places = digits === 0 ? 0 : Math.max(3, digits);
  if (value !== 0 && (Math.abs(value) < .001 || Math.abs(value) >= 1e9)) {
    return value.toExponential(Math.max(places, 5));
  }
  return (Object.is(value, -0) ? 0 : value).toLocaleString('en-US', {
    minimumFractionDigits: places, maximumFractionDigits: places,
  });
}

/** Pad editable dimensions without truncating any supplied digits. */
export function formatInputNumber(value: number, count = false): string {
  const raw = String(value);
  if (count || raw.includes('e') || !Number.isFinite(value)) return raw;
  const places = raw.split('.')[1]?.length ?? 0;
  return places < 3 ? value.toFixed(3) : raw;
}
