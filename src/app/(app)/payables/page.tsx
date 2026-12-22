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

export const metadata: Metadata = { title: "Payables" };

/**
 * Parties with a negative cash-basis balance — the business has paid them
 * more cash than it's received back, so the business owes them. Derived
 * entirely from Cashbook (src/lib/books.ts); each party expands to the
 * specific transactions making up their balance.
 */
export default async function PayablesPage({
  searchParams,
}: PageProps<"/payables">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));

  const { payables, totalPayablesPaisa } = await receivablesAndPayables({
    from: range.from,
    to: range.to,
  });

  return (
    <>
      <PrintHeader businessName="ALI SAPNA FABRICS" title="Payables" subtitle={range.label} />

      <PageHeader
        title="Payables"
        subtitle={`Parties the business owes · ${range.label}`}
        actions={
          <>
            <ExportCsvButton href={`/api/export/payables?${searchQueryFrom(params)}`} />
            <PrintButton />
          </>
        }
      />

      <DateRangeFilter basePath="/payables" range={range} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2">
        <Stat label="Total payable" value={formatMoneyLoose(totalPayablesPaisa)} tone="negative" />
        <Stat label="Parties" value={payables.length} />
      </div>

      {payables.length === 0 ? (
        <Card>
          <EmptyState title="Nothing outstanding" message="The business doesn't currently owe any party." />
        </Card>
      ) : (
        <div className="space-y-4">
          {payables.map((party) => (
            <Card key={party.id}>
              <CardHeader
                title={
                  <Link href={`/parties/${party.id}`} className="text-accent hover:underline">
                    {party.name}
                  </Link>
                }
                subtitle={`${party.rows.length} transaction${party.rows.length === 1 ? "" : "s"}`}
                action={
                  <span className="font-mono text-sm font-semibold text-negative">
                    {formatMoneyLoose(Math.abs(party.balancePaisa))}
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
