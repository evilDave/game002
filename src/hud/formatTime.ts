/** A time as minutes, seconds and hundredths: 1:02.35. */
export function formatTime(seconds: number): string {
  const hundredths = Math.floor(Math.max(0, seconds) * 100 + 1e-6);
  const minutes = Math.floor(hundredths / 6000);
  const secs = Math.floor((hundredths % 6000) / 100);
  const fraction = hundredths % 100;
  return `${minutes}:${String(secs).padStart(2, '0')}.${String(fraction).padStart(2, '0')}`;
}

/** A split: how far behind (+1.20) or ahead (-0.84), to the nearest hundredth. */
export function formatSplit(delta: number): string {
  const hundredths = Math.round(Math.abs(delta) * 100);
  if (hundredths === 0) return '0.00';
  const sign = delta < 0 ? '-' : '+';
  const minutes = Math.floor(hundredths / 6000);
  const secs = Math.floor((hundredths % 6000) / 100);
  const fraction = String(hundredths % 100).padStart(2, '0');
  return minutes > 0
    ? `${sign}${minutes}:${String(secs).padStart(2, '0')}.${fraction}`
    : `${sign}${secs}.${fraction}`;
}
