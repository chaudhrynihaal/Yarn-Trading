import Link from "next/link";
import { format } from "date-fns";
import type { LedgerStatement } from "@/lib/ledger";
import { EmptyState, Table, Td, Th, Tr } from "./ui";
import { Balance, Money } from "./money-display";

/**
 * Statement view: opening line, movements with a running balance, then totals.
 * Laid out the way a hand-kept register reads, because that is what it replaces
 * and what the printed copy has to match.
 */
export function LedgerTable({
  statement,
  emptyMessage = "No entries in this period.",
}: {
  statement: LedgerStatement;
  emptyMessage?: string;
}) {
  if (statement.rows.length === 0 && statement.openingPaisa === 0) {
    return <EmptyState title="Nothing to show" message={emptyMessage} />;
  }

  return (
    <Table>
      <thead>
        <tr>
          <Th className="w-24">Date</Th>
          <Th>Particulars</Th>
          <Th className="w-20">Ref</Th>
          <Th numeric className="w-28">
            Debit
          </Th>
          <Th numeric className="w-28">
            Credit
          </Th>
          <Th numeric className="w-32">
            Balance
          </Th>
        </tr>
      </thead>

      <tbody>
        <Tr className="bg-panel-raised">
          <Td className="text-ink-muted">—</Td>
          <Td className="font-medium italic text-ink-muted" colSpan={2}>
            {statement.openingLabel}
          </Td>
          <Td numeric className="text-ink-faint">
            —
          </Td>
          <Td numeric className="text-ink-faint">
            —
          </Td>
          <Td numeric>
            <Balance paisa={statement.openingPaisa} />
          </Td>
        </Tr>

        {statement.rows.map((row) => (
          <Tr key={row.id}>
            <Td className="whitespace-nowrap text-ink-muted">
              {format(row.date, "d MMM yy")}
            </Td>
            <Td>
              <span>{row.narration}</span>
              {row.sourceType !== "MANUAL" ? (
                <span className="ml-1.5 text-[10px] uppercase tracking-wide text-ink-faint">
                  {row.sourceType.replace(/_/g, " ").toLowerCase()}
                </span>
              ) : null}
            </Td>
            <Td>
              {row.dealId && row.dealNo ? (
                <Link
                  href={`/deals/${row.dealId}`}
                  className="text-accent hover:underline"
                >
                  {row.dealNo}
                </Link>
              ) : (
                <span className="text-ink-faint">—</span>
              )}
            </Td>
            <Td numeric>
              <Money paisa={row.debitPaisa} showZero={false} />
            </Td>
            <Td numeric>
              <Money paisa={row.creditPaisa} showZero={false} />
            </Td>
            <Td numeric>
              <Balance paisa={row.runningBalancePaisa} />
            </Td>
          </Tr>
        ))}
      </tbody>

      <tfoot>
        <tr className="border-t-2 border-edge-strong font-semibold">
          <Td colSpan={3} className="text-right text-ink-muted">
            Totals
          </Td>
          <Td numeric>
            <Money paisa={statement.totalDebitPaisa} />
          </Td>
          <Td numeric>
            <Money paisa={statement.totalCreditPaisa} />
          </Td>
          <Td numeric>
            <Balance paisa={statement.closingPaisa} />
          </Td>
        </tr>
      </tfoot>
    </Table>
  );
}
