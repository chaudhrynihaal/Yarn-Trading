import Link from "next/link";
import type { Metadata } from "next";
import { db } from "@/lib/db";
import { weavingConversionDashboard } from "@/lib/weaving-dashboard";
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

export const metadata: Metadata = { title: "Weaving Dashboard" };

export default async function WeavingDashboardPage({
  searchParams,
}: PageProps<"/weaving-dashboard">) {
  const params = await searchParams;
  const range = resolveRange(rangeParamsFrom(params));

  const [{ rows, totals }, settings] = await Promise.all([
    weavingConversionDashboard({ from: range.from, to: range.to }),
    db.settings.findUnique({ where: { id: "singleton" } }),
  ]);

  return (
    <>
      <PrintHeader
        businessName={settings?.businessName ?? "ALI SAPNA FABRICS"}
        title="Weaving Dashboard"
        subtitle={range.label}
      />

      <PageHeader
        title="Weaving Dashboard"
        subtitle={`Job-work budget variance, per quality · ${range.label}`}
        actions={<PrintButton />}
      />

      <DateRangeFilter basePath="/weaving-dashboard" range={range} />

      <div className="mb-4 grid gap-3 sm:grid-cols-3">
        <Stat
          label="Remaining fabric"
          value={<Meters meters={totals.remainingFabricMeters} />}
          hint="TANA capacity not yet received back"
        />
        <Stat
          label="Sold / settled"
          value={<Meters meters={totals.soldSettledMeters} />}
          hint="Net meters across settled lots"
        />
        <Stat
          label={totals.totalVariancePaisa > 0 ? "Total variance (over)" : "Total variance (under)"}
          value={<Money paisa={Math.abs(totals.totalVariancePaisa)} />}
          hint="Weaver rate vs. yarn+overhead reference"
          tone={totals.totalVariancePaisa > 0 ? "negative" : "positive"}
        />
      </div>

      <Card>
        <CardHeader
          title="By quality"
          subtitle="One row per fabric width/quality, across every weaving unit"
        />
        {rows.length === 0 ? (
          <EmptyState
            title="Nothing to report"
            message="Set up a weaving quality and log yarn purchases / conversion lots from a weaving's Conversion page."
          />
        ) : (
          <Table>
            <thead>
              <tr>
                <Th>Weaving · Quality</Th>
                <Th numeric>Remaining fabric</Th>
                <Th numeric>Sold / settled</Th>
                <Th numeric>Avg cost / m</Th>
                <Th numeric>Achieved rate / m</Th>
                <Th numeric>Variance</Th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <Tr key={row.qualityId}>
                  <Td>
                    <Link
                      href={`/weavings/${row.weavingId}/conversion?quality=${row.qualityId}`}
                      className="font-medium text-accent hover:underline"
                    >
                      {row.weavingName} · {row.qualityName}
                    </Link>
                  </Td>
                  <Td numeric>
                    <Meters meters={row.remainingFabricMeters} />
                  </Td>
                  <Td numeric>
                    <Meters meters={row.soldSettledMeters} />
                  </Td>
                  <Td numeric className="text-ink-muted">
                    <Money paisa={row.avgCostPaisaPerMeter} />
                  </Td>
                  <Td numeric className="text-ink-muted">
                    <Money paisa={row.achievedRatePaisaPerMeter} />
                  </Td>
                  <Td numeric>
                    <Variance paisa={row.totalVariancePaisa} />
                  </Td>
                </Tr>
              ))}
            </tbody>
            <tfoot>
              <tr className="border-t-2 border-edge-strong font-semibold">
                <Td className="text-ink-muted">Total</Td>
                <Td numeric>
                  <Meters meters={totals.remainingFabricMeters} />
                </Td>
                <Td numeric>
                  <Meters meters={totals.soldSettledMeters} />
                </Td>
                <Td numeric className="text-ink-faint">
                  —
                </Td>
                <Td numeric className="text-ink-faint">
                  —
                </Td>
                <Td numeric>
                  <Variance paisa={totals.totalVariancePaisa} />
                </Td>
              </tr>
            </tfoot>
          </Table>
        )}
      </Card>

      <p className="mt-3 text-xs text-ink-faint">
        This is a budget-variance check, not sale profit: rate on a
        conversion lot is money paid to the weaver for job-work, not money
        received from a party — there is no revenue in this table. Variance
        compares the conversion rate actually paid against a reference cost
        built from yarn purchases and overhead. True profit on this fabric is
        only realized later, on the Profit &amp; Loss page, once a deal
        sells it to a party.
      </p>
    </>
  );
}

/**
 * Positive variance means the weaver was paid MORE than the yarn+overhead
 * reference cost — an unfavourable, over-budget lot, shown in red. Negative
 * variance means paid LESS — favourable, shown in green.
 */
function Variance({ paisa }: { paisa: number }) {
  if (paisa === 0) return <span className="text-ink-muted">—</span>;
  const isOver = paisa > 0;
  return (
    <span className={isOver ? "text-negative" : "text-positive"}>
      <Money paisa={Math.abs(paisa)} />
      {isOver ? <span className="ml-1 text-[11px] font-sans">over</span> : null}
    </span>
  );
}
