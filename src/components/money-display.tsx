import clsx from "clsx";
import { formatMeters, formatMoney, formatPaisa } from "@/lib/money";

/**
 * Money and quantity rendering.
 *
 * Colour convention, applied consistently everywhere in the app:
 *   GREEN — owed to us (a receivable / debit balance)
 *   RED   — we owe them (a payable / credit balance)
 * Print styles flatten both to black, so the Dr/Cr suffix carries the meaning
 * on paper.
 */

export function Money({
  paisa,
  className,
  decimals = true,
  showZero = true,
}: {
  paisa: number;
  className?: string;
  decimals?: boolean;
  showZero?: boolean;
}) {
  if (paisa === 0 && !showZero) {
    return <span className={clsx("text-ink-faint", className)}>—</span>;
  }
  return (
    <span className={clsx("tnum font-mono", className)}>
      {formatMoney(paisa, { decimals })}
    </span>
  );
}

/**
 * A ledger balance with its sign meaning made explicit: colour for the screen,
 * Dr/Cr for the printed page.
 */
export function Balance({
  paisa,
  className,
  showSuffix = true,
}: {
  paisa: number;
  className?: string;
  showSuffix?: boolean;
}) {
  const tone =
    paisa > 0 ? "text-positive" : paisa < 0 ? "text-negative" : "text-ink-muted";

  return (
    <span className={clsx("tnum font-mono", tone, className)}>
      Rs {formatPaisa(Math.abs(paisa))}
      {showSuffix && paisa !== 0 ? (
        <span className="ml-1 text-[11px] font-sans">
          {paisa > 0 ? "Dr" : "Cr"}
        </span>
      ) : null}
    </span>
  );
}

/** Explains the sign convention. Placed under balance columns. */
export function BalanceLegend({ className }: { className?: string }) {
  return (
    <p className={clsx("text-xs text-ink-faint", className)}>
      <span className="text-positive">Dr</span> = owed to you ·{" "}
      <span className="text-negative">Cr</span> = you owe
    </p>
  );
}

export function Meters({
  meters,
  className,
  showZero = true,
}: {
  meters: number;
  className?: string;
  showZero?: boolean;
}) {
  if (meters === 0 && !showZero) {
    return <span className={clsx("text-ink-faint", className)}>—</span>;
  }
  return (
    <span className={clsx("tnum font-mono", className)}>
      {formatMeters(meters)}
    </span>
  );
}
