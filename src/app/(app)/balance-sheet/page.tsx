import Link from "next/link";
import { format } from "date-fns";
import type { Metadata } from "next";
import { cashBasisPartiesWithBalances } from "@/lib/books";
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
import { Balance } from "@/components/money-display";
import { formatMoneyLoose } from "@/lib/money";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";
import { ExportCsvButton } from "@/components/export-csv-button";

export const metadata: Metadata = { title: "Balance Sheet" };

/**
 * Every party's accumulated cash-basis position — Cash In, Cash Out, and
 * Total Balance — summarised entirely from Cashbook (src/lib/books.ts). A
 * balance sheet is a position AS AT a date, so only the range's "to" bound
 * is used; movement is cumulative from each party's opening balance.
 */
export default async function BalanceSheetPage({
  searchParams,
}: PageProps<"/balance-sheet">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));

  const parties = await cashBasisPartiesWithBalances({ to: range.to });

  const totalIn = parties.reduce((s, p) => s + p.cashInPaisa, 0);
  const totalOut = parties.reduce((s, p) => s + p.cashOutPaisa, 0);
  const totalReceivable = parties.filter((p) => p.balancePaisa > 0).reduce((s, p) => s + p.balancePaisa, 0);
  const totalPayable = parties.filter((p) => p.balancePaisa < 0).reduce((s, p) => s + Math.abs(p.balancePaisa), 0);

  const asOfLabel = range.to ? format(range.to, "d MMMM yyyy") : "today";

  return (
    <>
      <PrintHeader businessName="ALI SAPNA FABRICS" title="Balance Sheet" subtitle={`As at ${asOfLabel}`} />

      <PageHeader
        title="Balance Sheet"
        subtitle={`Party cash position, as at ${asOfLabel}`}
        actions={
          <>
            <ExportCsvButton href={`/api/export/balance-sheet?${searchQueryFrom(params)}`} />
            <PrintButton />
          </>
        }
      />

      <DateRangeFilter basePath="/balance-sheet" range={range} />

      <div className="mb-4 grid gap-3 sm:grid-cols-4">
        <Stat label="Total Cash In" value={formatMoneyLoose(totalIn)} tone="positive" />
        <Stat label="Total Cash Out" value={formatMoneyLoose(totalOut)} tone="negative" />
        <Stat label="Receivables" value={formatMoneyLoose(totalReceivable)} hint="Parties owe you" />
        <Stat label="Payables" value={formatMoneyLoose(totalPayable)} hint="You owe parties" />
      </div>

      <Card>
        <CardHeader title="By party" subtitle="Credit/Cash In, Debit/Cash Out and Total Balance, from Cashbook" />
        {parties.length === 0 ? (
          <EmptyState title="No parties yet" message="Add one from the Cashbook." />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Party Name</Th>
                <Th numeric>Cash In (Credit)</Th>
                <Th numeric>Cash Out (Debit)</Th>
                <Th numeric>Total Balance</Th>
              </tr>
            </thead>
            <tbody>
              {parties.map((p) => (
                <Tr key={p.id}>
                  <Td>
                    <Link href={`/parties/${p.id}`} className="font-medium text-accent hover:underline">
                      {p.name}
                    </Link>
                  </Td>
                  <Td numeric>{formatMoneyLoose(p.cashInPaisa)}</Td>
                  <Td numeric>{formatMoneyLoose(p.cashOutPaisa)}</Td>
                  <Td numeric>
                    <Balance paisa={p.balancePaisa} />
                  </Td>
                </Tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-edge-strong font-semibold">
                <Td className="text-ink-muted">Total</Td>
                <Td numeric>{formatMoneyLoose(totalIn)}</Td>
                <Td numeric>{formatMoneyLoose(totalOut)}</Td>
                <Td numeric>{formatMoneyLoose(totalOut - totalIn)}</Td>
              </tr>
            </tfoot>
          </Table>
        )}
      </Card>

      <p className="mt-3 text-xs text-ink-faint">
        Dr (green) means the party owes the business; Cr (red) means the
        business owes the party. Computed purely from Cashbook entries — a
        dispatch does not appear here until cash actually changes hands.
      </p>
    </>
  );
}
