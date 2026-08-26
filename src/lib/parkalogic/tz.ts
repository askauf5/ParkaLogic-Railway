// Minimal timezone-offset helper (no external tz library needed for the demo).
// Returns the UTC offset in minutes for the given IANA timezone at the given instant.
export function utcOffsetMinutes(date: Date, timeZone: string): number {
  const dtf = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  const parts = dtf.formatToParts(date).reduce((acc: Record<string, string>, p) => {
    if (p.type !== "literal") acc[p.type] = p.value;
    return acc;
  }, {});
  const asUTC = Date.UTC(
    Number(parts.year),
    Number(parts.month) - 1,
    Number(parts.day),
    Number(parts.hour),
    Number(parts.minute),
    Number(parts.second)
  );
  return Math.round((asUTC - date.getTime()) / 60000);
}

export function toLocal(dateUtc: Date, timeZone: string): Date {
  const offset = utcOffsetMinutes(dateUtc, timeZone);
  return new Date(dateUtc.getTime() + offset * 60000);
}
