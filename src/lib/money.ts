/**
 * Money handling.
 *
 * Every monetary value in the database is an integer number of PAISA
 * (1 Rupee = 100 paisa). Floats are never used for money — repeated float
 * arithmetic drifts, and a ledger that drifts is worthless.
 *
 * Conversion to and from rupees happens only at the UI edge: forms parse user
 * input with `rupeesToPaisa`, and displays render with `formatPaisa`.
 */

/** Rupees (as typed by a user) -> integer paisa. */
export function rupeesToPaisa(rupees: number | string): number {
  const n = typeof rupees === "string" ? Number(rupees.replace(/,/g, "")) : rupees;
  if (!Number.isFinite(n)) return 0;
  // Scale then round: (12.345 * 100) can land on 1234.4999… in binary float.
  return Math.round(n * 100);
}

/** Integer paisa -> rupees as a plain number (for inputs, not for display). */
export function paisaToRupees(paisa: number): number {
  return paisa / 100;
}

/**
 * Rupees -> THOUSANDTHS of a paisa, for rates too fine to round to a whole
 * paisa (e.g. Rs 0.015/m = 1.5 paisa/m). Going through `rupeesToPaisa` first
 * would round away exactly the precision this exists to keep — see
 * DEFAULT_CHECKRY_PAISA_PER_METER_X1000 in src/lib/rates.ts.
 */
export function rupeesToPaisaX1000(rupees: number | string): number {
  const n = typeof rupees === "string" ? Number(rupees.replace(/,/g, "")) : rupees;
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100_000);
}

/**
 * Format paisa for display using international grouping (1,234,567.89).
 * Returns digits only — callers add the currency prefix so that alignment and
 * colouring stay under their control.
 */
export function formatPaisa(paisa: number, opts?: { decimals?: boolean }): string {
  const decimals = opts?.decimals ?? true;
  const value = paisa / 100;
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: decimals ? 2 : 0,
    maximumFractionDigits: decimals ? 2 : 0,
  }).format(value);
}

/**
 * Format paisa with the rupee prefix, e.g. "Rs 1,234,567.89".
 *
 * The minus sits after the unit ("Rs -48,000") rather than before it, which is
 * how it is written on a cash sheet — the reader is scanning a column of "Rs"
 * and needs the sign next to the digits.
 */
export function formatMoney(paisa: number, opts?: { decimals?: boolean }): string {
  const sign = paisa < 0 ? "-" : "";
  return `Rs ${sign}${formatPaisa(Math.abs(paisa), opts)}`;
}

/**
 * Like `formatMoney`, but drops ".00" on whole rupee amounts: "Rs 48,000"
 * rather than "Rs 48,000.00", while "Rs 1,234.50" keeps its paisa.
 *
 * Used where most figures are round numbers and the trailing zeros are only
 * noise — the cashbook especially. Statements that must column-align stay on
 * `formatMoney` so the decimal points line up.
 */
export function formatMoneyLoose(paisa: number): string {
  return formatMoney(paisa, { decimals: paisa % 100 !== 0 });
}

/** Format a meter quantity, e.g. "1,234.5 m". Trailing zeros are trimmed. */
export function formatMeters(meters: number): string {
  return `${new Intl.NumberFormat("en-US", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 3,
  }).format(meters)} m`;
}

/**
 * Value of a quantity of fabric: meters x rate-per-meter, rounded to the
 * nearest paisa. This is the ONLY place meters and money are multiplied, so
 * rounding behaviour is consistent everywhere.
 */
export function meterValuePaisa(meters: number, ratePaisaPerMeter: number): number {
  return Math.round(meters * ratePaisaPerMeter);
}

/**
 * Ledger balance semantics, shared by Party and Weaving accounts.
 *   > 0  they owe us   (receivable — shown green)
 *   < 0  we owe them   (payable    — shown red)
 */
export type BalanceSide = "RECEIVABLE" | "PAYABLE" | "SETTLED";

export function balanceSide(balancePaisa: number): BalanceSide {
  if (balancePaisa > 0) return "RECEIVABLE";
  if (balancePaisa < 0) return "PAYABLE";
  return "SETTLED";
}

/** Human label for a balance, e.g. "Rs 5,000.00 Dr". */
export function formatBalance(balancePaisa: number): string {
  if (balancePaisa === 0) return "Rs 0.00";
  const suffix = balancePaisa > 0 ? "Dr" : "Cr";
  return `Rs ${formatPaisa(Math.abs(balancePaisa))} ${suffix}`;
}
