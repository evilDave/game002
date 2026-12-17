/** A time as minutes, seconds and hundredths: 1:02.35. */
export function formatTime(seconds: number): string {
  const hundredths = Math.floor(Math.max(0, seconds) * 100 + 1e-6);
  const minutes = Math.floor(hundredths / 6000);
  const secs = Math.floor((hundredths % 6000) / 100);
  const fraction = hundredths % 100;
  return `${minutes}:${String(secs).padStart(2, '0')}.${String(fraction).padStart(2, '0')}`;
}
