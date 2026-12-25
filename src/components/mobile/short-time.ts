const timeSteps = [["y", 31536000], ["mo", 2592000], ["d", 86400], ["hr", 3600], ["min", 60], ["s", 1]] as const;

/** Elapsed time in its largest whole unit: 90 s is [1, "min"]; anything under a second counts as 1 s. */
export function shortTimeParts(elapsedMs: number): [number, (typeof timeSteps)[number][0]] {
  const s = Math.max(1, Math.floor(elapsedMs / 1000));
  const [unit, size] = timeSteps.find(([, size]) => s >= size)!;
  return [Math.floor(s / size), unit];
}

/** Message list time: "1:39 PM" within a day, "Thu" within a week, else "13/10/2026" (Bangladesh time). */
export function messageTime(iso: string, now: number, locale: string): string {
  const at = new Date(iso);
  const age = now - at.getTime();
  const lang = locale === "bn" ? "bn-BD" : "en-GB";
  const timeZone = "Asia/Dhaka";
  if (age < 86400_000) return at.toLocaleTimeString(locale === "bn" ? "bn-BD" : "en-US", { hour: "numeric", minute: "2-digit", timeZone });
  if (age < 7 * 86400_000) return at.toLocaleDateString(lang, { weekday: "short", timeZone });
  return at.toLocaleDateString(lang, { day: "2-digit", month: "2-digit", year: "numeric", timeZone });
}
