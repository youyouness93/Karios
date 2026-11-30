// Karios pricing: a base fee per site plus a per-machine price that steps down
// progressively (each machine pays the rate of its own band, like tax brackets),
// so adding one machine never makes the bill jump.

export const BASE_FEE = 290; // USD per site per month, billed annually
export const MONTHLY_BILLING_UPLIFT = 0.15; // +15% when billed month to month
export const QUOTE_ABOVE = 200; // machines

export const BANDS = [
  { from: 1, to: 20, price: 25, label: "Machines 1 – 20" },
  { from: 21, to: 50, price: 20, label: "Machines 21 – 50" },
  { from: 51, to: 100, price: 15, label: "Machines 51 – 100" },
  { from: 101, to: Infinity, price: 10, label: "Machine 101 and up" },
] as const;

/** Monthly price for one site, billed annually (USD). */
export function monthlyPrice(machines: number): number {
  const n = Math.max(0, Math.floor(machines));
  let total = BASE_FEE;
  for (const b of BANDS) {
    if (n < b.from) break;
    total += (Math.min(n, b.to) - b.from + 1) * b.price;
  }
  return total;
}

export function monthlyPriceMonthToMonth(machines: number): number {
  return Math.round(monthlyPrice(machines) * (1 + MONTHLY_BILLING_UPLIFT));
}

export function usd(n: number, digits = 0): string {
  return n.toLocaleString("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
    minimumFractionDigits: digits,
  });
}

/** $1.15M, $230k, $9,500 */
export function compactUsd(n: number): string {
  const a = Math.abs(n);
  if (a >= 1_000_000) return `$${(n / 1_000_000).toFixed(2).replace(/\.?0+$/, "")}M`;
  if (a >= 100_000) return `$${Math.round(n / 1000)}k`;
  return usd(n);
}
