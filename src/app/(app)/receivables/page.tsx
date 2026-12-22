import Link from "next/link";
import { format } from "date-fns";
import type { Metadata } from "next";
import { receivablesAndPayables } from "@/lib/books";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
import { searchQueryFrom } from "@/lib/query-string";
import {
  Card,
  CardHeader,
  EmptyState,
  PageHeader,
  Stat,
  Table,
  Td,
  Th,
  Tr,
} from "@/components/ui";
import { formatMoneyLoose } from "@/lib/money";
import { CASHBOOK_STATUS_LABELS, type CashbookStatus } from "@/lib/enums";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";
import { ExportCsvButton } from "@/components/export-csv-button";

export const metadata: Metadata = { title: "Receivables" };

/**
 * Parties with a positive cash-basis balance — they've received more cash
 * than they've paid back, so they owe the business. Derived entirely from
 * Cashbook (src/lib/books.ts); each party expands to the specific
 * transactions making up their balance.
 */
export default async function ReceivablesPage({
  searchParams,
}: PageProps<"/receivables">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));

  const { receivables, totalReceivablesPaisa } = await receivablesAndPayables({
    from: range.from,
    to: range.to,
  });

  return (
    <>
      <PrintHeader businessName="ALI SAPNA FABRICS" title="Receivables" subtitle={range.label} />

      <PageHeader
        title="Receivables"
        subtitle={`Parties who owe the business · ${range.label}`}
        actions={
          <>
            <ExportCsvButton href={`/api/export/receivables?${searchQueryFrom(params)}`} />
            <PrintButton />
          </>
        }
      />

      <DateRangeFilter basePath="/receivables" range={range} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Stat label="Total receivable" value={formatMoneyLoose(totalReceivablesPaisa)} tone="positive" />
        <Stat label="Parties" value={receivables.length} />
      </div>

      {receivables.length === 0 ? (
        <Card>
          <EmptyState title="Nothing outstanding" message="No party currently owes the business." />
        </Card>
      ) : (
        <div className="space-y-4">
          {receivables.map((party) => (
            <Card key={party.id}>
              <CardHeader
                title={
                  <Link href={`/parties/${party.id}`} className="text-accent hover:underline">
                    {party.name}
                  </Link>
                }
                subtitle={`${party.rows.length} transaction${party.rows.length === 1 ? "" : "s"}`}
                action={
                  <span className="font-mono text-sm font-semibold text-positive">
                    {formatMoneyLoose(party.balancePaisa)}
                  </span>
                }
              />
              <Table>
                <thead>
                  <tr>
                    <Th>Date</Th>
                    <Th>Notes</Th>
                    <Th numeric>Cash In</Th>
                    <Th numeric>Cash Out</Th>
                    <Th>Due Date</Th>
                    <Th>Status</Th>
                  </tr>
                </thead>
                <tbody>
                  {party.rows.map((row) => (
                    <Tr key={row.id}>
                      <Td className="whitespace-nowrap tnum font-mono text-ink-muted">
                        {format(row.date, "yyyy-MM-dd")}
                      </Td>
                      <Td>{row.narration || "—"}</Td>
                      <Td numeric>{row.cashInPaisa > 0 ? formatMoneyLoose(row.cashInPaisa) : ""}</Td>
                      <Td numeric>{row.cashOutPaisa > 0 ? formatMoneyLoose(row.cashOutPaisa) : ""}</Td>
                      <Td className="whitespace-nowrap text-ink-muted">
                        {row.dueDate ? format(row.dueDate, "yyyy-MM-dd") : "—"}
                      </Td>
                      <Td className="text-ink-muted">
                        {row.status
                          ? (CASHBOOK_STATUS_LABELS[row.status as CashbookStatus] ?? row.status)
                          : "—"}
                      </Td>
                    </Tr>
                  ))}
                </tbody>
              </Table>
            </Card>
          ))}
        </div>
      )}
    </>
  );
}
