import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { weavingProfitLoss } from "@/lib/reports";
import { rangeParamsFrom, resolveRange } from "@/lib/range";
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
import { Meters, Money } from "@/components/money-display";
import { DateRangeFilter } from "@/components/date-range-filter";
import { PrintButton } from "@/components/print-button";
import { PrintHeader } from "@/components/print-header";

export const metadata: Metadata = { title: "Profit & Loss" };

export default async function ProfitLossPage({
  searchParams,
}: PageProps<"/profit-loss">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));

  const [{ rows, totals }, settings] = await Promise.all([
    weavingProfitLoss({ from: range.from, to: range.to }),
    db.settings.findUnique({ where: { id: "singleton" } }),
  ]);

  return (
    <>
      <PrintHeader
        businessName={settings?.businessName ?? "ALI SAPNA FABRICS"}
        title="Profit & Loss by Weaving"
        subtitle={range.label}
      />

      <PageHeader
        title="Profit & Loss"
        subtitle={`Per weaving · ${range.label}`}
        actions={<PrintButton />}
      />

      <DateRangeFilter basePath="/profit-loss" range={range} />

      <div className="mb-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Stat
          label="Revenue"
          value={<Money paisa={totals.revenuePaisa} />}
          hint="Billed on Pakki Parchi"
        />
        <Stat
          label="Weaving cost"
          value={<Money paisa={totals.weavingCostPaisa} />}
          hint="Payable to looms"
        />
        <Stat
          label={totals.profitPaisa < 0 ? "Loss" : "Profit"}
          value={<Money paisa={Math.abs(totals.profitPaisa)} />}
          tone={totals.profitPaisa >= 0 ? "positive" : "negative"}
          hint={`${totals.marginPercent}% margin`}
        />
        <Stat
          label="Lots billed"
          value={totals.lotCount}
          hint={`${totals.dealCount} deals · ${totals.netMeters.toLocaleString("en-US")} m sold`}
        />
      </div>

      <Card>
        <CardHeader
          title="By weaving"
          subtitle="Closed deals only — a deal is counted once its Pakki Parchi is issued"
        />
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing to report"
            message="Profit appears here once a deal is fully paid and its Pakki Parchi has been issued."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Weaving</Th>
                <Th numeric>Lots</Th>
                <Th numeric>Deals</Th>
                <Th numeric>Net meters</Th>
                <Th numeric>Avg rate / m</Th>
                <Th numeric>Revenue</Th>
                <Th numeric>Weaving cost</Th>
                <Th numeric>Profit / Loss</Th>
                <Th numeric>Margin</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr key={row.weavingId}>
                  <Td>
                    <Link
                      href={`/weavings/${row.weavingId}`}
                      className="font-medium text-accent hover:underline"
                    >
                      {row.weavingName}
                    </Link>
                  </Td>
                  <Td numeric className="text-ink-muted">
                    {row.lotCount}
                  </Td>
                  <Td numeric className="text-ink-muted">
                    {row.dealCount}
                  </Td>
                  <Td numeric>
                    <Meters meters={row.netMeters} />
                  </Td>
                  <Td numeric>
                    <Money paisa={row.avgRatePaisa} />
                  </Td>
                  <Td numeric>
                    <Money paisa={row.revenuePaisa} />
                  </Td>
                  <Td numeric className="text-ink-muted">
                    <Money paisa={row.weavingCostPaisa} />
                  </Td>
                  <Td numeric>
                    <ProfitOrLoss paisa={row.profitPaisa} />
                  </Td>
                  <Td numeric className="text-ink-muted">
                    {row.marginPercent}%
                  </Td>
                </Tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-edge-strong font-semibold">
                <Td className="text-ink-muted">Total</Td>
                <Td numeric>{totals.lotCount}</Td>
                <Td numeric>{totals.dealCount}</Td>
                <Td numeric>
                  <Meters meters={totals.netMeters} />
                </Td>
                <Td numeric>
                  <Money paisa={totals.avgRatePaisa} />
                </Td>
                <Td numeric>
                  <Money paisa={totals.revenuePaisa} />
                </Td>
                <Td numeric>
                  <Money paisa={totals.weavingCostPaisa} />
                </Td>
                <Td numeric>
                  <ProfitOrLoss paisa={totals.profitPaisa} />
                </Td>
                <Td numeric>{totals.marginPercent}%</Td>
              </tr>
            </tfoot>
          </Table>
        )}
      </Card>

      <p className="mt-3 text-xs text-ink-faint">
        Revenue is the full Pakki Parchi value; cost is net meters at the
        weaving&rsquo;s current rate per meter. Commission and checkry are
        deal-level business expenses recorded for the record and are not
        included here. Because the weaving&rsquo;s <em>current</em> rate is
        used, changing that rate also changes historic figures on this page.
      </p>
    </>
  );
}

/**
 * Colour carries the meaning on screen, but print flattens everything to black,
 * so a loss is also labelled in words.
 */
function ProfitOrLoss({ paisa }: { paisa: number }) {
  if (paisa === 0) return <span className="text-ink-muted">—</span>;
  const isLoss = paisa < 0;
  return (
    <span className={isLoss ? "text-negative" : "text-positive"}>
      <Money paisa={Math.abs(paisa)} />
      {isLoss ? <span className="ml-1 text-[11px] font-sans">Loss</span> : null}
    </span>
  );
}
