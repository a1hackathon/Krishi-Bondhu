const timeSteps = [["y", 31536000], ["mo", 2592000], ["d", 86400], ["hr", 3600], ["min", 60], ["s", 1]] as const;

/** Elapsed time in its largest whole unit: 90 s is [1, "min"]; anything under a second counts as 1 s. */
export function shortTimeParts(elapsedMs: number): [number, (typeof timeSteps)[number][0]] {
  const s = Math.max(1, Math.floor(elapsedMs / 1000));
  const [unit, size] = timeSteps.find(([, size]) => s >= size)!;
  return [Math.floor(s / size), unit];
}
