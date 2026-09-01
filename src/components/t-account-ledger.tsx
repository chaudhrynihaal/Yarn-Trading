import Link from "next/link";
import { format } from "date-fns";
import type { LedgerStatement } from "@/lib/ledger";
import { formatPaisa } from "@/lib/money";
import { EmptyState } from "./ui";

/**
 * Ledger in traditional T-account form.
 *
 * Debits on the left, credits on the right, each side an independent list.
 * The difference between the two sides is entered on the SHORTER side as
 * "Balance c/d", which makes both totals equal — that equality is the whole
 * point of the format, and it is how the books have always been read on paper.
 *
 * Conventions kept from hand-written ledgers:
 *   - debit entries are prefixed "To", credit entries "By"
 *   - the opening balance appears as "Balance b/d" on its natural side
 *   - the shorter column is padded with blank rows so both totals sit on the
 *     same line
 *   - the closing balance is restated below as "Balance b/d" for the next period
 */

type Side = {
  date: Date | null;
  particulars: string;
  ref: { id: string; label: string } | null;
  amountPaisa: number;
  /** Balancing figures are shown in italics — they are not real transactions. */
  isBalancing?: boolean;
};

export function TAccountLedger({
  statement,
  accountName,
}: {
  statement: LedgerStatement;
  accountName: string;
}) {
  const debits: Side[] = [];
  const credits: Side[] = [];

  // The opening balance sits on whichever side it naturally falls.
  if (statement.openingPaisa > 0) {
    debits.push({
      date: null,
      particulars: "To Balance b/d",
      ref: null,
      amountPaisa: statement.openingPaisa,
      isBalancing: true,
    });
  } else if (statement.openingPaisa < 0) {
    credits.push({
      date: null,
      particulars: "By Balance b/d",
      ref: null,
      amountPaisa: Math.abs(statement.openingPaisa),
      isBalancing: true,
    });
  }

  for (const row of statement.rows) {
    const ref = row.dealId && row.dealNo ? { id: row.dealId, label: row.dealNo } : null;
    if (row.debitPaisa > 0) {
      debits.push({
        date: row.date,
        particulars: `To ${row.narration}`,
        ref,
        amountPaisa: row.debitPaisa,
      });
    }
    if (row.creditPaisa > 0) {
      credits.push({
        date: row.date,
        particulars: `By ${row.narration}`,
        ref,
        amountPaisa: row.creditPaisa,
      });
    }
  }

  const debitTotal = debits.reduce((s, r) => s + r.amountPaisa, 0);
  const creditTotal = credits.reduce((s, r) => s + r.amountPaisa, 0);
  const closing = debitTotal - creditTotal;

  // The balancing figure goes on the smaller side, so both columns foot to the
  // same number.
  if (closing > 0) {
    credits.push({
      date: null,
      particulars: "By Balance c/d",
      ref: null,
      amountPaisa: closing,
      isBalancing: true,
    });
  } else if (closing < 0) {
    debits.push({
      date: null,
      particulars: "To Balance c/d",
      ref: null,
      amountPaisa: Math.abs(closing),
      isBalancing: true,
    });
  }

  const grandTotal = Math.max(debitTotal, creditTotal);

  if (debits.length === 0 && credits.length === 0) {
    return (
      <EmptyState
        title="Nothing to show"
        message="No entries on this account for the selected period."
      />
    );
  }

  // Pad the shorter column so the two Total rows line up, as on paper.
  const rowCount = Math.max(debits.length, credits.length);

  return (
    <div className="overflow-x-auto">
      <div className="min-w-[42rem]">
        <p className="border-b border-edge px-3 py-2 text-center text-sm font-semibold text-ink">
          {accountName}
        </p>

        <div className="grid grid-cols-2">
          <SideTable
            heading="Dr"
            align="left"
            rows={debits}
            padTo={rowCount}
            total={grandTotal}
            className="border-r-2 border-edge-strong"
          />
          <SideTable
            heading="Cr"
            align="right"
            rows={credits}
            padTo={rowCount}
            total={grandTotal}
          />
        </div>

        <p className="border-t border-edge px-3 py-2 text-xs text-ink-muted">
          Balance b/d:{" "}
          <span
            className={
              closing > 0
                ? "tnum font-mono font-medium text-positive"
                : closing < 0
                  ? "tnum font-mono font-medium text-negative"
                  : "tnum font-mono font-medium text-ink-muted"
            }
          >
            Rs {formatPaisa(Math.abs(closing))} {closing > 0 ? "Dr" : closing < 0 ? "Cr" : ""}
          </span>
          <span className="ml-1 text-ink-faint">
            {closing > 0
              ? "— owed to you"
              : closing < 0
                ? "— you owe"
                : "— account settled"}
          </span>
        </p>
      </div>
    </div>
  );
}

function SideTable({
  heading,
  align,
  rows,
  padTo,
  total,
  className,
}: {
  heading: string;
  align: "left" | "right";
  rows: Side[];
  padTo: number;
  total: number;
  className?: string;
}) {
  const padding = Math.max(0, padTo - rows.length);

  return (
    <table className={`w-full border-collapse text-sm ${className ?? ""}`}>
      <thead>
        <tr>
          <th
            colSpan={2}
            className={`border-b border-edge bg-panel-raised px-3 py-1 text-xs font-semibold uppercase tracking-wide text-ink-muted ${
              align === "left" ? "text-left" : "text-left"
            }`}
          >
            {align === "left" ? heading : ""}
          </th>
          <th className="border-b border-edge bg-panel-raised px-3 py-1 text-right text-xs font-semibold uppercase tracking-wide text-ink-muted">
            {align === "right" ? heading : "Amount"}
          </th>
        </tr>
      </thead>

      <tbody>
        {rows.map((row, index) => (
          <tr key={`${row.particulars}-${index}`} className="hover:bg-panel-raised">
            <td className="w-20 border-b border-edge px-2 py-1 align-top whitespace-nowrap text-xs text-ink-muted">
              {row.date ? format(row.date, "d MMM yy") : "—"}
            </td>
            <td
              className={`border-b border-edge px-2 py-1 align-top ${
                row.isBalancing ? "italic text-ink-muted" : ""
              }`}
            >
              {row.particulars}
              {row.ref ? (
                <Link
                  href={`/deals/${row.ref.id}`}
                  className="ml-1.5 text-[11px] text-accent hover:underline"
                >
                  {row.ref.label}
                </Link>
              ) : null}
            </td>
            <td className="w-28 border-b border-edge px-2 py-1 text-right align-top tnum font-mono">
              {formatPaisa(row.amountPaisa)}
            </td>
          </tr>
        ))}

        {/* Blank rows so both sides' totals sit on the same line. */}
        {Array.from({ length: padding }, (_, index) => (
          <tr key={`pad-${index}`}>
            <td className="border-b border-edge px-2 py-1">&nbsp;</td>
            <td className="border-b border-edge px-2 py-1" />
            <td className="border-b border-edge px-2 py-1" />
          </tr>
        ))}
      </tbody>

      <tfoot>
        <tr className="border-t-2 border-edge-strong font-semibold">
          <td colSpan={2} className="px-2 py-1.5">
            Total
          </td>
          <td className="px-2 py-1.5 text-right tnum font-mono">
            {formatPaisa(total)}
          </td>
        </tr>
      </tfoot>
    </table>
  );
}
