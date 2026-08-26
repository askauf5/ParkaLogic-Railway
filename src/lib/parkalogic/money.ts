// Safe decimal arithmetic helpers for money. All dollar amounts are stored
// in the DB as numeric strings with two decimal places (per spec section 2.3).
// We use integer cents internally to avoid floating point rounding errors,
// mirroring the "safe decimal addition" business rule.

export function toCents(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return 0;
  const n = typeof value === "string" ? parseFloat(value) : value;
  if (Number.isNaN(n)) return 0;
  return Math.round(n * 100);
}

export function centsToStr(cents: number): string {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  const dollars = Math.floor(abs / 100);
  const rem = abs % 100;
  return `${sign}${dollars}.${rem.toString().padStart(2, "0")}`;
}

export function addMoney(...values: Array<string | number | null | undefined>): string {
  const total = values.reduce((sum: number, v) => sum + toCents(v), 0);
  return centsToStr(total);
}

export function subMoney(a: string | number | null | undefined, b: string | number | null | undefined): string {
  return centsToStr(toCents(a) - toCents(b));
}

export function divMoney(numerator: string | number | null | undefined, denominator: number): string {
  if (!denominator) return "0.00";
  return centsToStr(toCents(numerator) / denominator);
}

export function moneyToNumber(value: string | number | null | undefined): number {
  return toCents(value) / 100;
}

export function fmtUsd(value: string | number | null | undefined): string {
  const n = moneyToNumber(value);
  return n.toLocaleString("en-US", { style: "currency", currency: "USD" });
}

export function nullableFmtUsd(value: string | number | null | undefined): string {
  if (value === null || value === undefined) return "—";
  return fmtUsd(value);
}
