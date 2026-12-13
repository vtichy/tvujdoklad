export function createNiceAxisScale(
  maxValue: number,
  tickCount: number,
): { max: number; step: number; ticks: number[] } {
  const safeMax = Number.isFinite(maxValue) && maxValue > 0 ? maxValue : 1;
  const safeTickCount = Math.max(2, Math.floor(tickCount));
  const roughStep = safeMax / (safeTickCount - 1);
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const normalized = roughStep / magnitude;

  let niceNormalizedStep = 1;
  if (normalized > 1) niceNormalizedStep = 2;
  if (normalized > 2) niceNormalizedStep = 5;
  if (normalized > 5) niceNormalizedStep = 10;

  const step = niceNormalizedStep * magnitude;
  const max = step * (safeTickCount - 1);
  const ticks = Array.from({ length: safeTickCount }, (_, index) => max - index * step);
  return { max, step, ticks };
}
